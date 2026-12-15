const { Requirement } = require('../models/Requirement');
const { calculateProjectScopeMetrics } = require('./scopeCalculationService');

const VAGUE_TERMS = [
  'fast',
  'quickly',
  'user-friendly',
  'easy to use',
  'intuitive',
  'seamless',
  'robust',
  'scalable',
  'flexible',
  'etc',
  'tbd',
  'asap',
  'good',
  'nice',
  'optimize',
  'appropriate',
  'several',
  'many',
  'some',
  'improve',
  'better',
  'modern'
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'into', 'will', 'must', 'should',
  'have', 'has', 'are', 'was', 'were', 'can', 'could', 'would', 'user', 'users', 'system',
  'shall', 'able', 'allow', 'when', 'where', 'what', 'which', 'their', 'about', 'only'
]);

const tokenize = (text = '') =>
  String(text)
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP_WORDS.has(w));

const jaccardSimilarity = (tokensA, tokensB) => {
  if (tokensA.length === 0 || tokensB.length === 0) return 0;
  const setA = new Set(tokensA);
  const setB = new Set(tokensB);
  let intersection = 0;
  for (const t of setA) {
    if (setB.has(t)) intersection += 1;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
};

/**
 * Deterministic rule-based requirement & scope creep analyzer (fallback when external AI API is absent).
 */
const runRuleBasedAnalysis = async ({
  projectId,
  title = '',
  description = '',
  category = 'Functional',
  acceptanceCriteria = [],
  estimatedEffort = 0,
  changeType = null,
  excludeRequirementId = null
}) => {
  const combinedText = `${title} ${description}`.toLowerCase();
  const foundVague = VAGUE_TERMS.filter((term) => new RegExp(`\\b${term}\\b`, 'i').test(combinedText));

  // 1. Clarity analysis
  let clarityScore = 92;
  const clarityIssues = [];
  if (foundVague.length > 0) {
    clarityScore -= Math.min(40, foundVague.length * 10);
    clarityIssues.push(
      `Contains vague or non-measurable phrasing: ${foundVague.map((t) => `"${t}"`).join(', ')}. Replace with quantifiable metrics (e.g., "< 300ms p95 latency").`
    );
  }
  if (description.trim().length < 40) {
    clarityScore -= 25;
    clarityIssues.push('Description is too brief (< 40 chars) and lacks behavioral detail.');
  }
  if (!/\b(must|shall|should|when|if|given)\b/i.test(description)) {
    clarityScore -= 10;
    clarityIssues.push('Missing clear conditional or requirement verbs (e.g., "must", "when", "shall").');
  }
  clarityScore = Math.max(15, clarityScore);

  // 2. Completeness analysis
  const missingDetails = [];
  let completenessScore = 100;
  const validCriteria = (Array.isArray(acceptanceCriteria) ? acceptanceCriteria : []).filter(
    (c) => String(c || '').trim().length > 3
  );
  if (validCriteria.length === 0) {
    completenessScore -= 35;
    missingDetails.push('No testable acceptance criteria provided.');
  } else if (validCriteria.length < 2) {
    completenessScore -= 15;
    missingDetails.push('Only 1 acceptance criterion defined; add edge-case or negative-path criteria.');
  }
  if (!estimatedEffort || Number(estimatedEffort) <= 0) {
    completenessScore -= 20;
    missingDetails.push('Estimated development effort (hours) is missing or zero.');
  }
  if (!/\b(admin|manager|developer|client|customer|student|patient|doctor|user|role)\b/i.test(combinedText)) {
    completenessScore -= 15;
    missingDetails.push('Target actor/persona is not explicitly identified.');
  }
  if (!/\b(error|fail|invalid|limit|permission|auth|timeout|max|min)\b/i.test(combinedText)) {
    completenessScore -= 10;
    missingDetails.push('Error handling, validation, or boundary constraints are not specified.');
  }
  completenessScore = Math.max(10, completenessScore);

  // 3. Duplicate detection & 4. Semantic similarity
  const existingReqs = projectId
    ? await Requirement.find({
        projectId,
        ...(excludeRequirementId ? { _id: { $ne: excludeRequirementId } } : {})
      }).lean()
    : [];

  const targetTokens = tokenize(`${title} ${description}`);
  const similarities = existingReqs
    .map((req) => {
      const reqTokens = tokenize(`${req.title} ${req.description}`);
      const score = jaccardSimilarity(targetTokens, reqTokens);
      return {
        requirementId: req._id,
        requirementCode: req.requirementCode,
        title: req.title,
        category: req.category,
        similarityPct: Math.round(score * 100)
      };
    })
    .filter((item) => item.similarityPct >= 15)
    .sort((a, b) => b.similarityPct - a.similarityPct);

  const potentialDuplicates = similarities.filter((s) => s.similarityPct >= 45).slice(0, 3);
  const relatedRequirements = similarities.filter((s) => s.similarityPct < 45).slice(0, 4);

  // 5. Change impact suggestions
  const affectedModules = new Set([category]);
  if (/\b(auth|login|role|permission|jwt|password|sso)\b/i.test(combinedText)) {
    affectedModules.add('Authentication & RBAC');
  }
  if (/\b(payment|checkout|invoice|billing|stripe|budget|price)\b/i.test(combinedText)) {
    affectedModules.add('Billing & Financial Logic');
  }
  if (/\b(api|webhook|sync|export|pdf|csv|database|migration)\b/i.test(combinedText)) {
    affectedModules.add('Backend API & Persistence');
  }
  if (/\b(ui|page|dashboard|chart|form|mobile|modal|screen)\b/i.test(combinedText)) {
    affectedModules.add('Frontend UI/UX');
  }
  if (/\b(email|notification|alert|socket|sms)\b/i.test(combinedText)) {
    affectedModules.add('Notification Pipeline');
  }

  // 6. Requirement improvement suggestion
  const cleanTitle = title.trim() || 'Proposed Capability';
  const improvedDescription =
    `The system shall implement "${cleanTitle}" (${category}) with explicit role-based validation, deterministic input checks, and auditable state changes. ` +
    (foundVague.length > 0
      ? `Replace qualitative terms (${foundVague.join(', ')}) with measurable SLAs and error states.`
      : 'Ensure failure states and permission boundaries are verified in automated tests.');

  const suggestedAcceptanceCriteria =
    validCriteria.length > 0
      ? validCriteria
      : [
          `Given an authorized user, when "${cleanTitle}" is triggered with valid inputs, the action succeeds and records an audit entry.`,
          'Given invalid or unauthorized input, the system rejects the request with a clear validation error without mutating approved state.'
        ];

  // 7. Scope creep risk analysis
  const projectMetrics = projectId ? await calculateProjectScopeMetrics(projectId) : null;
  let scopeCreepRisk = 'Low';
  const riskFactors = [];
  const effortNum = Number(estimatedEffort || 0);

  if (changeType === 'New Feature Addition') {
    riskFactors.push('Introduces net-new functionality outside the original scope baseline.');
  } else if (changeType === 'Requirement Expansion') {
    riskFactors.push('Expands an existing approved requirement.');
  }

  if (effortNum >= 40) {
    scopeCreepRisk = 'High';
    riskFactors.push(`Large estimated effort (${effortNum} hours) significantly impacts sprint capacity.`);
  } else if (effortNum >= 16) {
    scopeCreepRisk = 'Medium';
    riskFactors.push(`Moderate effort addition (${effortNum} hours) requires schedule trade-off review.`);
  }

  if (projectMetrics?.hasBaseline && projectMetrics.baselineEffort > 0 && effortNum > 0) {
    const addedPct = Number(((effortNum / projectMetrics.baselineEffort) * 100).toFixed(1));
    riskFactors.push(`Represents +${addedPct}% of the original baseline scope effort (${projectMetrics.baselineEffort} hrs).`);
    if (addedPct >= 15 || projectMetrics.isHighScopeCreep) {
      scopeCreepRisk = 'High';
    }
  }

  if (potentialDuplicates.length > 0) {
    riskFactors.push(
      `Overlaps with existing requirement(s): ${potentialDuplicates.map((d) => d.requirementCode).join(', ')}. Verify to avoid redundant build effort.`
    );
  }

  return {
    analysisMode: 'rule-based-fallback',
    providerLabel: 'Rule-Based Fallback Analyzer (External AI API not configured)',
    advisoryNotice:
      'Advisory only: automated analysis never approves or rejects requirements or change requests.',
    clarity: {
      score: clarityScore,
      status: clarityScore >= 75 ? 'Clear' : clarityScore >= 50 ? 'Needs Clarification' : 'Ambiguous',
      vagueTermsFound: foundVague,
      issues: clarityIssues.length > 0 ? clarityIssues : ['No major clarity issues detected.']
    },
    completeness: {
      score: completenessScore,
      status: completenessScore >= 80 ? 'Complete' : completenessScore >= 55 ? 'Partial' : 'Incomplete',
      missingDetails: missingDetails.length > 0 ? missingDetails : ['Core requirement attributes are present.']
    },
    duplicateDetection: {
      hasPotentialDuplicates: potentialDuplicates.length > 0,
      matches: potentialDuplicates
    },
    semanticSimilarity: {
      relatedRequirements
    },
    changeImpactSuggestions: {
      potentiallyAffectedModules: [...affectedModules]
    },
    requirementImprovement: {
      suggestedDescription: improvedDescription,
      suggestedAcceptanceCriteria
    },
    scopeCreepRisk: {
      level: scopeCreepRisk,
      factors: riskFactors.length > 0 ? riskFactors : ['Minimal scope expansion risk detected.']
    }
  };
};

/**
 * Main entry point: calls External AI API if configured in env, otherwise falls back cleanly.
 */
const analyzeRequirementWithFallback = async (params) => {
  const provider = (process.env.AI_PROVIDER || 'none').toLowerCase();
  const hasOpenAI = provider === 'openai' && Boolean(process.env.OPENAI_API_KEY);
  const hasGemini = provider === 'gemini' && Boolean(process.env.GEMINI_API_KEY);

  // Always compute deterministic structural context (duplicates & project metrics)
  const baselineResult = await runRuleBasedAnalysis(params);

  if (!hasOpenAI && !hasGemini) {
    return baselineResult;
  }

  try {
    const prompt = [
      'You are an advisory software requirement quality analyst for ScopeGuard.',
      'Return ONLY compact JSON with keys: clarityIssues (string[]), missingDetails (string[]), suggestedDescription (string), suggestedAcceptanceCriteria (string[]), affectedModules (string[]), scopeCreepRiskLevel ("Low"|"Medium"|"High"), scopeCreepNotes (string).',
      `Title: ${params.title}`,
      `Category: ${params.category || 'Functional'}`,
      `Estimated Effort: ${params.estimatedEffort || 0} hours`,
      `Description: ${params.description}`,
      `Acceptance Criteria: ${(params.acceptanceCriteria || []).join(' | ') || 'None'}`
    ].join('\n');

    let aiJson = null;

    if (hasOpenAI) {
      const response = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${process.env.OPENAI_API_KEY}`
        },
        body: JSON.stringify({
          model: process.env.AI_MODEL || 'gpt-4o-mini',
          response_format: { type: 'json_object' },
          messages: [{ role: 'user', content: prompt }],
          temperature: 0.2
        })
      });
      if (response.ok) {
        const data = await response.json();
        aiJson = JSON.parse(data.choices?.[0]?.message?.content || '{}');
      }
    } else if (hasGemini) {
      const model = process.env.AI_MODEL || 'gemini-2.0-flash';
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${process.env.GEMINI_API_KEY}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json' }
          })
        }
      );
      if (response.ok) {
        const data = await response.json();
        const text = data.candidates?.[0]?.content?.parts?.[0]?.text || '{}';
        aiJson = JSON.parse(text);
      }
    }

    if (!aiJson) {
      return {
        ...baselineResult,
        providerLabel: 'Rule-Based Fallback Analyzer (External AI API call failed or returned empty)'
      };
    }

    return {
      ...baselineResult,
      analysisMode: 'ai-external',
      providerLabel: `External AI (${hasOpenAI ? 'OpenAI' : 'Gemini'}) + Local Duplicate Check`,
      clarity: {
        ...baselineResult.clarity,
        issues: Array.isArray(aiJson.clarityIssues) && aiJson.clarityIssues.length > 0
          ? aiJson.clarityIssues
          : baselineResult.clarity.issues
      },
      completeness: {
        ...baselineResult.completeness,
        missingDetails: Array.isArray(aiJson.missingDetails) && aiJson.missingDetails.length > 0
          ? aiJson.missingDetails
          : baselineResult.completeness.missingDetails
      },
      changeImpactSuggestions: {
        potentiallyAffectedModules:
          Array.isArray(aiJson.affectedModules) && aiJson.affectedModules.length > 0
            ? aiJson.affectedModules
            : baselineResult.changeImpactSuggestions.potentiallyAffectedModules
      },
      requirementImprovement: {
        suggestedDescription: aiJson.suggestedDescription || baselineResult.requirementImprovement.suggestedDescription,
        suggestedAcceptanceCriteria:
          Array.isArray(aiJson.suggestedAcceptanceCriteria) && aiJson.suggestedAcceptanceCriteria.length > 0
            ? aiJson.suggestedAcceptanceCriteria
            : baselineResult.requirementImprovement.suggestedAcceptanceCriteria
      },
      scopeCreepRisk: {
        level: ['Low', 'Medium', 'High'].includes(aiJson.scopeCreepRiskLevel)
          ? aiJson.scopeCreepRiskLevel
          : baselineResult.scopeCreepRisk.level,
        factors: aiJson.scopeCreepNotes
          ? [aiJson.scopeCreepNotes, ...baselineResult.scopeCreepRisk.factors]
          : baselineResult.scopeCreepRisk.factors
      }
    };
  } catch (err) {
    return {
      ...baselineResult,
      providerLabel: 'Rule-Based Fallback Analyzer (External AI unavailable)'
    };
  }
};

module.exports = {
  runRuleBasedAnalysis,
  analyzeRequirementWithFallback
};
