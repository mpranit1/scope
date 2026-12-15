import { Sparkles, AlertTriangle, CheckCircle2, Copy, ShieldAlert } from 'lucide-react';
import StatusBadge from './StatusBadge';

export default function AIAnalysisPanel({ analysis, loading, onApplySuggestion = null }) {
  if (loading) {
    return (
      <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 text-sm text-indigo-800">
        Running requirement quality and scope creep check...
      </div>
    );
  }

  if (!analysis) return null;

  const isFallback = analysis.analysisMode === 'rule-based-fallback';

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-indigo-600" />
          <span className="text-sm font-semibold text-slate-900">Requirement Quality & Scope Risk Analysis</span>
        </div>
        <span
          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
            isFallback
              ? 'bg-amber-50 text-amber-800 border-amber-200'
              : 'bg-indigo-50 text-indigo-800 border-indigo-200'
          }`}
        >
          {analysis.providerLabel}
        </span>
      </div>

      <p className="text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-2">
        {analysis.advisoryNotice}
      </p>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-xs text-slate-500 font-medium">Clarity Score</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-lg font-bold text-slate-900">{analysis.clarity?.score}%</span>
            <StatusBadge value={analysis.clarity?.status === 'Clear' ? 'Approved' : 'Under Review'} />
          </div>
          <ul className="mt-2 space-y-1 text-xs text-slate-600 list-disc pl-4">
            {(analysis.clarity?.issues || []).map((issue, idx) => (
              <li key={idx}>{issue}</li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-xs text-slate-500 font-medium">Completeness Score</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-lg font-bold text-slate-900">{analysis.completeness?.score}%</span>
            <StatusBadge value={analysis.completeness?.status === 'Complete' ? 'Approved' : 'Pending Approval'} />
          </div>
          <ul className="mt-2 space-y-1 text-xs text-slate-600 list-disc pl-4">
            {(analysis.completeness?.missingDetails || []).map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-xs text-slate-500 font-medium">Scope Creep Risk</div>
          <div className="mt-1 flex items-center justify-between">
            <span className="text-sm font-semibold text-slate-900 flex items-center gap-1">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              Risk Level
            </span>
            <StatusBadge value={analysis.scopeCreepRisk?.level} />
          </div>
          <ul className="mt-2 space-y-1 text-xs text-slate-600 list-disc pl-4">
            {(analysis.scopeCreepRisk?.factors || []).map((f, idx) => (
              <li key={idx}>{f}</li>
            ))}
          </ul>
        </div>
      </div>

      {analysis.duplicateDetection?.hasPotentialDuplicates && (
        <div className="bg-amber-50 border border-amber-200 rounded-lg p-3">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900 mb-1">
            <AlertTriangle className="w-4 h-4" /> Potential Duplicate Requirements Detected
          </div>
          <div className="space-y-1">
            {analysis.duplicateDetection.matches.map((m) => (
              <div key={m.requirementId} className="text-xs text-amber-800 flex items-center justify-between">
                <span>
                  <strong>{m.requirementCode}</strong>: {m.title}
                </span>
                <span className="font-semibold">{m.similarityPct}% match</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {analysis.semanticSimilarity?.relatedRequirements?.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-3">
          <div className="text-xs font-semibold text-slate-700 mb-1.5">Semantically Related Requirements</div>
          <div className="flex flex-wrap gap-2">
            {analysis.semanticSimilarity.relatedRequirements.map((r) => (
              <span key={r.requirementId} className="text-xs bg-slate-100 text-slate-700 px-2.5 py-1 rounded-md">
                {r.requirementCode}: {r.title} ({r.similarityPct}%)
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-lg p-3 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Suggested Testable Improvement
          </span>
          {onApplySuggestion && (
            <button
              type="button"
              onClick={() => onApplySuggestion(analysis.requirementImprovement)}
              className="text-xs font-medium text-indigo-600 hover:text-indigo-800 inline-flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" /> Apply Suggestion
            </button>
          )}
        </div>
        <p className="text-xs text-slate-700">{analysis.requirementImprovement?.suggestedDescription}</p>
        <div className="text-xs text-slate-500">
          Affected Modules:{' '}
          <span className="font-medium text-slate-700">
            {(analysis.changeImpactSuggestions?.potentiallyAffectedModules || []).join(', ')}
          </span>
        </div>
      </div>
    </div>
  );
}
