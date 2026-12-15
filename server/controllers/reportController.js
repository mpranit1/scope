const { Project } = require('../models/Project');
const { Requirement } = require('../models/Requirement');
const { ScopeBaseline } = require('../models/ScopeBaseline');
const { ChangeRequest } = require('../models/ChangeRequest');
const { RequirementVersion } = require('../models/RequirementVersion');
const { Task } = require('../models/Task');
const { ApiError, asyncHandler } = require('../utils/apiError');
const { calculateProjectScopeMetrics } = require('../services/scopeCalculationService');
const { toCsv } = require('../utils/csvExport');
const { streamReportPdf } = require('../utils/pdfExport');

const REPORT_LABELS = {
  summary: 'Project Summary Report',
  scope: 'Original vs Current Scope Report',
  changes: 'Change Request Report',
  'scope-creep': 'Scope Creep Analysis Report',
  'budget-impact': 'Budget Impact Report',
  'requirement-history': 'Requirement Change History Report',
  progress: 'Project Progress Report'
};

const buildReportPayload = async (projectId, reportType) => {
  const project = await Project.findById(projectId)
    .populate('managerId', 'name email')
    .populate('clientId', 'name email')
    .lean();

  if (!project) throw new ApiError(404, 'Project not found.');

  const [metrics, baseline, requirements, changeRequests, versions, tasks] = await Promise.all([
    calculateProjectScopeMetrics(project._id),
    ScopeBaseline.findOne({ projectId: project._id }).sort({ baselineVersion: 1 }).populate('approvedBy', 'name').lean(),
    Requirement.find({ projectId: project._id }).populate('assignedDeveloper', 'name').sort({ requirementCode: 1 }).lean(),
    ChangeRequest.find({ projectId: project._id })
      .populate('requestedBy', 'name role')
      .populate('reviewedBy', 'name')
      .populate('requirementId', 'requirementCode title')
      .sort({ createdAt: -1 })
      .lean(),
    RequirementVersion.find({ projectId: project._id })
      .populate('requirementId', 'requirementCode title')
      .populate('modifiedBy', 'name role')
      .populate('changeRequestId', 'changeCode')
      .sort({ modifiedAt: -1 })
      .lean(),
    Task.find({ projectId: project._id }).populate('assignedTo', 'name').sort({ createdAt: -1 }).lean()
  ]);

  const projectMeta = {
    Project: `${project.name} (${project.code})`,
    Status: project.status,
    Manager: project.managerId?.name || 'N/A',
    Client: project.clientId?.name || 'N/A',
    'Original Budget': `$${Number(project.originalBudget || 0).toLocaleString()}`,
    'Current Budget': `$${Number(project.currentBudget || 0).toLocaleString()}`,
    'Original Deadline': project.originalDeadline ? new Date(project.originalDeadline).toISOString().slice(0, 10) : 'N/A',
    'Current Deadline': project.deadline ? new Date(project.deadline).toISOString().slice(0, 10) : 'N/A'
  };

  let columns = [];
  let rows = [];
  let pdfSections = [];

  switch (reportType) {
    case 'summary': {
      columns = [
        { label: 'Metric', key: 'metric' },
        { label: 'Value', key: 'value' }
      ];
      rows = [
        { metric: 'Project Status', value: project.status },
        { metric: 'Baseline Locked', value: metrics.hasBaseline ? `Yes (v${metrics.baselineVersion})` : 'No' },
        { metric: 'Baseline Effort (hrs)', value: metrics.baselineEffort },
        { metric: 'Current Approved Effort (hrs)', value: metrics.currentApprovedEffort },
        { metric: 'Scope Growth %', value: metrics.scopeGrowthDisplay },
        { metric: 'Original Budget', value: `$${metrics.originalBudget}` },
        { metric: 'Current Budget', value: `$${metrics.currentBudget}` },
        { metric: 'Total Requirements', value: requirements.length },
        { metric: 'Total Change Requests', value: changeRequests.length },
        { metric: 'Approved Change Requests', value: metrics.changeRequestsSummary.approved },
        { metric: 'Rejected Change Requests', value: metrics.changeRequestsSummary.rejected },
        { metric: 'Pending Change Requests', value: metrics.changeRequestsSummary.pending },
        { metric: 'Tasks Completed / Total', value: `${tasks.filter((t) => t.status === 'Completed').length} / ${tasks.length}` }
      ];
      pdfSections = [
        {
          heading: 'Executive Summary',
          keyValues: rows.map((r) => [r.metric, r.value])
        },
        {
          heading: 'Recent Change Requests',
          rows: changeRequests.slice(0, 10).map((c) => ({
            title: `${c.changeCode}: ${c.title} [${c.status}]`,
            subtitle: `Type: ${c.changeType} | Additional Effort: ${c.additionalEffort} hrs | Cost: $${c.estimatedCost}`
          }))
        }
      ];
      break;
    }

    case 'scope': {
      const baselineMap = new Map(
        (baseline?.approvedRequirementsSnapshot || []).map((b) => [String(b.requirementId), b])
      );
      columns = [
        { label: 'Code', key: 'code' },
        { label: 'Title', key: 'title' },
        { label: 'Category', key: 'category' },
        { label: 'Current Status', key: 'status' },
        { label: 'Baseline Effort (hrs)', key: 'baselineEffort' },
        { label: 'Current Effort (hrs)', key: 'currentEffort' },
        { label: 'Delta (hrs)', key: 'delta' }
      ];
      rows = requirements.map((r) => {
        const b = baselineMap.get(String(r._id));
        const bEff = b ? Number(b.estimatedEffort) : 0;
        const cEff = ['Approved', 'Modified'].includes(r.status) ? Number(r.estimatedEffort) : 0;
        return {
          code: r.requirementCode,
          title: r.title,
          category: r.category,
          status: r.status,
          baselineEffort: b ? bEff : 'Not in baseline',
          currentEffort: cEff,
          delta: cEff - bEff
        };
      });
      pdfSections = [
        {
          heading: 'Baseline vs Current Approved Scope',
          keyValues: [
            ['Baseline Effort', `${metrics.baselineEffort} hrs (${metrics.baselineRequirementCount} items)`],
            ['Current Approved Effort', `${metrics.currentApprovedEffort} hrs (${metrics.currentApprovedRequirementCount} items)`],
            ['Scope Growth Percentage', metrics.scopeGrowthDisplay]
          ],
          rows: rows.map((r) => ({
            title: `${r.code} - ${r.title} (${r.status})`,
            subtitle: `Baseline: ${r.baselineEffort} hrs | Current Approved: ${r.currentEffort} hrs | Delta: ${r.delta >= 0 ? '+' : ''}${r.delta} hrs`
          }))
        }
      ];
      break;
    }

    case 'changes': {
      columns = [
        { label: 'Change ID', key: 'changeCode' },
        { label: 'Title', key: 'title' },
        { label: 'Change Type', key: 'changeType' },
        { label: 'Requester', key: 'requester' },
        { label: 'Status', key: 'status' },
        { label: 'Impact Level', key: 'impactLevel' },
        { label: 'Additional Effort (hrs)', key: 'additionalEffort' },
        { label: 'Estimated Cost ($)', key: 'estimatedCost' },
        { label: 'Created Date', key: 'createdAt' }
      ];
      rows = changeRequests.map((c) => ({
        changeCode: c.changeCode,
        title: c.title,
        changeType: c.changeType,
        requester: c.requestedBy?.name || 'N/A',
        status: c.status,
        impactLevel: c.impactLevel,
        additionalEffort: c.additionalEffort,
        estimatedCost: c.estimatedCost,
        createdAt: new Date(c.createdAt).toISOString().slice(0, 10)
      }));
      pdfSections = [
        {
          heading: 'Change Request Register',
          rows: rows.map((r) => ({
            title: `${r.changeCode}: ${r.title} [${r.status}]`,
            subtitle: `${r.changeType} | Impact: ${r.impactLevel} | Effort: ${r.additionalEffort} hrs | Cost: $${r.estimatedCost} | By: ${r.requester}`
          }))
        }
      ];
      break;
    }

    case 'scope-creep': {
      columns = [
        { label: 'Change ID', key: 'changeCode' },
        { label: 'Detected Type', key: 'changeType' },
        { label: 'Title', key: 'title' },
        { label: 'Approval Status', key: 'status' },
        { label: 'Impact Level', key: 'impactLevel' },
        { label: 'Effort Delta (hrs)', key: 'additionalEffort' },
        { label: 'Contributes to Approved Scope', key: 'contributes' }
      ];
      rows = changeRequests.map((c) => ({
        changeCode: c.changeCode,
        changeType: c.changeType,
        title: c.title,
        status: c.status,
        impactLevel: c.impactLevel,
        additionalEffort: c.additionalEffort,
        contributes: ['Approved', 'Implemented'].includes(c.status) ? 'Yes' : 'No'
      }));
      pdfSections = [
        {
          heading: 'Scope Creep Indicators',
          keyValues: [
            ['Baseline Scope Effort', `${metrics.baselineEffort} hrs`],
            ['Current Approved Scope Effort', `${metrics.currentApprovedEffort} hrs`],
            ['Scope Growth Percentage', metrics.scopeGrowthDisplay],
            ['High Creep Threshold', `${metrics.highCreepThresholdPct}%`],
            ['High Creep Flag', metrics.isHighScopeCreep ? 'ALERT - Exceeds Threshold' : 'Within Threshold'],
            ['Pending Unapproved Effort', `${metrics.pendingAdditionalEffort} hrs (excluded from approved scope)`]
          ],
          rows: rows.map((r) => ({
            title: `${r.changeCode} (${r.changeType}) - ${r.title}`,
            subtitle: `Status: ${r.status} | Contributes to Approved Scope: ${r.contributes} | Effort Delta: ${r.additionalEffort} hrs`
          }))
        }
      ];
      break;
    }

    case 'budget-impact': {
      const approvedCRs = changeRequests.filter((c) => ['Approved', 'Implemented'].includes(c.status));
      columns = [
        { label: 'Change ID', key: 'changeCode' },
        { label: 'Title', key: 'title' },
        { label: 'Status', key: 'status' },
        { label: 'Hourly Rate ($)', key: 'hourlyRate' },
        { label: 'Additional Effort (hrs)', key: 'additionalEffort' },
        { label: 'Cost Impact ($)', key: 'estimatedCost' }
      ];
      rows = approvedCRs.map((c) => ({
        changeCode: c.changeCode,
        title: c.title,
        status: c.status,
        hourlyRate: project.hourlyRate || 85,
        additionalEffort: c.additionalEffort,
        estimatedCost: c.estimatedCost
      }));
      pdfSections = [
        {
          heading: 'Budget Impact Summary',
          keyValues: [
            ['Original Budget', `$${metrics.originalBudget.toLocaleString()}`],
            ['Approved Additional Cost', `$${metrics.approvedAdditionalCost.toLocaleString()}`],
            ['Current Revised Budget', `$${metrics.currentBudget.toLocaleString()}`],
            ['Budget Variance', `${metrics.originalBudget > 0 ? (((metrics.currentBudget - metrics.originalBudget) / metrics.originalBudget) * 100).toFixed(1) : 0}%`]
          ],
          rows: rows.map((r) => ({
            title: `${r.changeCode}: ${r.title}`,
            subtitle: `Effort: ${r.additionalEffort} hrs @ $${r.hourlyRate}/hr = $${r.estimatedCost}`
          }))
        }
      ];
      break;
    }

    case 'requirement-history': {
      columns = [
        { label: 'Requirement Code', key: 'requirementCode' },
        { label: 'Version', key: 'versionNumber' },
        { label: 'Summary', key: 'changeSummary' },
        { label: 'Linked CR', key: 'changeCode' },
        { label: 'Modified By', key: 'modifiedBy' },
        { label: 'Modified At', key: 'modifiedAt' }
      ];
      rows = versions.map((v) => ({
        requirementCode: v.requirementId?.requirementCode || 'N/A',
        versionNumber: `v${v.versionNumber}`,
        changeSummary: v.changeSummary,
        changeCode: v.changeRequestId?.changeCode || 'Direct Edit',
        modifiedBy: v.modifiedBy?.name || 'System',
        modifiedAt: new Date(v.modifiedAt).toISOString().slice(0, 10)
      }));
      pdfSections = [
        {
          heading: 'Requirement Version History',
          rows: rows.map((r) => ({
            title: `${r.requirementCode} (${r.versionNumber}) - ${r.changeSummary}`,
            subtitle: `Linked CR: ${r.changeCode} | Modified By: ${r.modifiedBy} on ${r.modifiedAt}`
          }))
        }
      ];
      break;
    }

    case 'progress': {
      columns = [
        { label: 'Task', key: 'title' },
        { label: 'Status', key: 'status' },
        { label: 'Priority', key: 'priority' },
        { label: 'Assigned To', key: 'assignedTo' },
        { label: 'Est. Hours', key: 'estimatedEffort' },
        { label: 'Actual Hours', key: 'actualEffort' },
        { label: 'Due Date', key: 'dueDate' }
      ];
      rows = tasks.map((t) => ({
        title: t.title,
        status: t.status,
        priority: t.priority,
        assignedTo: t.assignedTo?.name || 'Unassigned',
        estimatedEffort: t.estimatedEffort,
        actualEffort: t.actualEffort,
        dueDate: t.dueDate ? new Date(t.dueDate).toISOString().slice(0, 10) : 'N/A'
      }));
      const completed = tasks.filter((t) => t.status === 'Completed').length;
      const blocked = tasks.filter((t) => t.status === 'Blocked').length;
      pdfSections = [
        {
          heading: 'Delivery Progress Summary',
          keyValues: [
            ['Total Tasks', tasks.length],
            ['Completed Tasks', completed],
            ['Blocked Tasks', blocked],
            ['Completion Rate', `${tasks.length > 0 ? Math.round((completed / tasks.length) * 100) : 0}%`]
          ],
          rows: rows.map((r) => ({
            title: `${r.title} [${r.status}]`,
            subtitle: `Priority: ${r.priority} | Assignee: ${r.assignedTo} | Est: ${r.estimatedEffort}h / Actual: ${r.actualEffort}h`
          }))
        }
      ];
      break;
    }

    default:
      throw new ApiError(400, `Unsupported report type: ${reportType}`);
  }

  return {
    reportType,
    reportTitle: REPORT_LABELS[reportType],
    projectMeta,
    metrics,
    columns,
    rows,
    pdfSections
  };
};

const serveReport = (forcedType = null) =>
  asyncHandler(async (req, res) => {
    const reportType = forcedType || req.params.reportType;
    const format = (req.query.format || 'json').toLowerCase();
    const payload = await buildReportPayload(req.project._id, reportType);

    if (format === 'csv') {
      const csv = toCsv(payload.columns, payload.rows);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="scopeguard-${req.project.code || 'project'}-${reportType}.csv"`
      );
      return res.send(csv);
    }

    if (format === 'pdf') {
      return streamReportPdf(res, `${payload.reportTitle} - ${req.project.name}`, payload.projectMeta, payload.pdfSections);
    }

    return res.json({
      success: true,
      data: {
        reportType: payload.reportType,
        reportTitle: payload.reportTitle,
        projectMeta: payload.projectMeta,
        metrics: payload.metrics,
        columns: payload.columns,
        rows: payload.rows
      }
    });
  });

exports.getSummaryReport = serveReport('summary');
exports.getScopeReport = serveReport('scope');
exports.getChangesReport = serveReport('changes');
exports.getReportByType = serveReport(null);
