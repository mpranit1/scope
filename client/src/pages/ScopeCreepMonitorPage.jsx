import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Radar, Lock, AlertTriangle, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import StatusBadge from '../components/StatusBadge';
import { formatCurrency } from '../utils/formatters';

export default function ScopeCreepMonitorPage() {
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [changeRequests, setChangeRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([api.get('/projects'), api.get('/change-requests')])
      .then(([projRes, crRes]) => {
        const list = projRes.data.data || [];
        setProjects(list);
        if (list.length > 0) setSelectedProjectId(list[0]._id);
        setChangeRequests(crRes.data.data || []);
      })
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Analyzing scope creep indicators..." />;
  if (projects.length === 0) {
    return (
      <EmptyState
        icon={Radar}
        title="No projects available"
        description="Create or join a project to monitor scope baselines and creep detection."
      />
    );
  }

  const activeProject = projects.find((p) => p._id === selectedProjectId) || projects[0];
  const m = activeProject.scopeMetrics;
  const projectCRs = changeRequests.filter((c) => String(c.projectId?._id || c.projectId) === activeProject._id);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Scope Creep Monitor</h1>
          <p className="text-sm text-slate-500">
            Compare immutable original baseline against current approved scope (pending & rejected requests excluded)
          </p>
        </div>
        <select
          value={selectedProjectId}
          onChange={(e) => setSelectedProjectId(e.target.value)}
          className="sg-input w-full sm:w-72"
        >
          {projects.map((p) => (
            <option key={p._id} value={p._id}>
              {p.code} — {p.name}
            </option>
          ))}
        </select>
      </div>

      {/* Business Rule Transparency Banner */}
      <div className="rounded-xl border border-indigo-200 bg-indigo-50/70 px-4 py-3 text-xs text-indigo-900 flex flex-wrap items-center justify-between gap-2">
        <span>
          <strong>Formula:</strong> Scope Growth % = ((Current Approved Scope Effort − Baseline Scope Effort) / Baseline Scope Effort) × 100
        </span>
        <span className="font-medium">
          Pending ({m?.pendingAdditionalEffort || 0}h) & Rejected CRs never inflate Approved Scope
        </span>
      </div>

      {m?.isHighScopeCreep && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 flex items-center gap-2.5 text-xs text-red-800">
          <AlertTriangle className="w-4 h-4 text-red-600 shrink-0" />
          <span>
            <strong>High Scope Creep Alert:</strong> {activeProject.name} reached{' '}
            <strong>{m.scopeGrowthDisplay}</strong> growth, exceeding the {m.highCreepThresholdPct}% threshold.
          </span>
        </div>
      )}

      {/* Comparison Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="sg-card p-5">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-navy-900" /> Original Baseline Effort
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {m?.hasBaseline ? `${m.baselineEffort} hrs` : 'Not Locked'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.baselineRequirementCount || 0} baseline items • {formatCurrency(m?.baselineBudget)}
          </div>
        </div>

        <div className="sg-card p-5">
          <div className="text-xs text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-indigo-600" /> Current Approved Scope
          </div>
          <div className="text-2xl font-bold text-indigo-700 mt-1">{m?.currentApprovedEffort || 0} hrs</div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.currentApprovedRequirementCount || 0} active approved • {m?.removedRequirementCount || 0} removed
          </div>
        </div>

        <div className="sg-card p-5">
          <div className="text-xs text-slate-500">Scope Growth Percentage</div>
          <div
            className={`text-2xl font-bold mt-1 ${
              m?.isHighScopeCreep
                ? 'text-red-600'
                : (m?.scopeGrowthPercentage || 0) > 0
                ? 'text-amber-600'
                : 'text-emerald-600'
            }`}
          >
            {m?.scopeGrowthDisplay || 'N/A'}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Delta: {m?.effortDeltaFromBaseline >= 0 ? `+${m?.effortDeltaFromBaseline}` : m?.effortDeltaFromBaseline} hrs
          </div>
        </div>

        <div className="sg-card p-5">
          <div className="text-xs text-slate-500">Unapproved Proposed Scope</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">+{m?.pendingAdditionalEffort || 0} hrs</div>
          <div className="text-xs text-slate-500 mt-1">
            {m?.changeRequestsSummary?.pending || 0} pending CR(s) awaiting decision
          </div>
        </div>
      </div>

      {/* Detected Changes Table */}
      <div className="sg-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              Detected Scope Changes — {activeProject.name}
            </h2>
            <p className="text-xs text-slate-500">
              Additions, expansions, modifications, removals, deadline extensions, and budget expansions
            </p>
          </div>
          <Link to={`/projects/${activeProject._id}`} className="text-xs font-medium text-indigo-600">
            Open Project Workspace →
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3">Change ID</th>
                <th className="px-4 py-3">Change Type</th>
                <th className="px-4 py-3">Title & Target Req</th>
                <th className="px-4 py-3">Requester</th>
                <th className="px-4 py-3">Effort Delta</th>
                <th className="px-4 py-3">Impact</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">In Approved Scope?</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {projectCRs.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-4 py-8 text-center text-slate-500">
                    No scope changes detected for this project yet.
                  </td>
                </tr>
              ) : (
                projectCRs.map((cr) => {
                  const included = cr.status === 'Approved' || cr.status === 'Implemented';
                  return (
                    <tr key={cr._id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 font-bold text-indigo-600">
                        <Link to={`/change-requests/${cr._id}`}>{cr.changeCode}</Link>
                      </td>
                      <td className="px-4 py-3 font-medium text-slate-800">{cr.changeType}</td>
                      <td className="px-4 py-3">
                        <Link to={`/change-requests/${cr._id}`} className="font-medium text-slate-900 hover:underline">
                          {cr.title}
                        </Link>
                        {cr.requirementId && (
                          <div className="text-[11px] text-slate-500">
                            Target: {cr.requirementId.requirementCode}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-slate-600">{cr.requestedBy?.name}</td>
                      <td className="px-4 py-3 font-semibold">
                        {cr.additionalEffort >= 0 ? `+${cr.additionalEffort}` : cr.additionalEffort} hrs
                      </td>
                      <td className="px-4 py-3"><StatusBadge value={cr.impactLevel} /></td>
                      <td className="px-4 py-3"><StatusBadge value={cr.status} /></td>
                      <td className="px-4 py-3">
                        <span
                          className={`font-semibold ${
                            included ? 'text-emerald-700' : 'text-slate-500'
                          }`}
                        >
                          {included ? 'Yes (Applied)' : 'No (Excluded)'}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
