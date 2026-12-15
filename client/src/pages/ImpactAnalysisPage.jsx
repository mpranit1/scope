import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, Calculator, AlertTriangle } from 'lucide-react';
import api from '../services/api';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import StatusBadge from '../components/StatusBadge';
import { formatCurrency, formatDate } from '../utils/formatters';

export default function ImpactAnalysisPage() {
  const [projects, setProjects] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [summary, setSummary] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshingId, setRefreshingId] = useState(null);

  useEffect(() => {
    api
      .get('/projects')
      .then((res) => {
        const list = res.data.data || [];
        setProjects(list);
        if (list.length > 0) setSelectedId(list[0]._id);
      })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    api.get(`/projects/${selectedId}/impact-summary`).then((res) => setSummary(res.data.data));
  }, [selectedId]);

  const handleRecalculate = async (crId) => {
    setRefreshingId(crId);
    try {
      await api.post(`/change-requests/${crId}/analyze`);
      const res = await api.get(`/projects/${selectedId}/impact-summary`);
      setSummary(res.data.data);
    } finally {
      setRefreshingId(null);
    }
  };

  if (loading) return <LoadingState label="Loading impact analysis engine..." />;
  if (projects.length === 0) {
    return (
      <EmptyState
        icon={Activity}
        title="No projects available"
        description="Join or create a project to evaluate change request impacts."
      />
    );
  }

  const crs = summary?.changeRequests || [];
  const pendingCrs = crs.filter((c) => ['Submitted', 'Under Review', 'Impact Analysis'].includes(c.status));
  const potentialExtraCost = pendingCrs.reduce((s, c) => s + Number(c.estimatedCost || 0), 0);
  const potentialExtraHours = pendingCrs.reduce((s, c) => s + Number(c.additionalEffort || 0), 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Impact Analysis Engine</h1>
          <p className="text-sm text-slate-500">
            Evaluate time, cost, and team capacity effects before approving pending scope changes
          </p>
        </div>
        <select
          value={selectedId}
          onChange={(e) => setSelectedId(e.target.value)}
          className="sg-input w-full sm:w-72"
        >
          {projects.map((p) => (
            <option key={p._id} value={p._id}>{p.code} — {p.name}</option>
          ))}
        </select>
      </div>

      {summary && (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="sg-card p-5">
              <div className="text-xs text-slate-500">Approved Current Budget</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {formatCurrency(summary.project.currentBudget)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Original: {formatCurrency(summary.project.originalBudget)}
              </div>
            </div>
            <div className="sg-card p-5">
              <div className="text-xs text-slate-500">If All Pending CRs Approved</div>
              <div className="text-2xl font-bold text-amber-600 mt-1">
                {formatCurrency(summary.project.currentBudget + potentialExtraCost)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                +{formatCurrency(potentialExtraCost)} pending ({potentialExtraHours} hrs)
              </div>
            </div>
            <div className="sg-card p-5">
              <div className="text-xs text-slate-500">Hourly Development Rate</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                ${summary.project.hourlyRate}/hr
              </div>
              <div className="text-xs text-slate-500 mt-1">Used for cost projections</div>
            </div>
            <div className="sg-card p-5">
              <div className="text-xs text-slate-500">Target Deadline</div>
              <div className="text-2xl font-bold text-slate-900 mt-1">
                {formatDate(summary.project.deadline)}
              </div>
              <div className="text-xs text-slate-500 mt-1">
                Original: {formatDate(summary.project.originalDeadline)}
              </div>
            </div>
          </div>

          <div className="space-y-4">
            {crs.map((cr) => {
              const ia = cr.impactAnalysis;
              return (
                <div key={cr._id} className="sg-card p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/change-requests/${cr._id}`} className="text-sm font-bold text-indigo-600 hover:underline">
                        {cr.changeCode}: {cr.title}
                      </Link>
                      <StatusBadge value={cr.status} />
                      <StatusBadge value={cr.impactLevel} />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRecalculate(cr._id)}
                      disabled={refreshingId === cr._id}
                      className="sg-btn-secondary py-1.5 px-3 text-xs"
                    >
                      <Calculator className="w-3.5 h-3.5" />
                      {refreshingId === cr._id ? 'Recalculating...' : 'Re-run Impact Engine'}
                    </button>
                  </div>

                  <p className="text-xs text-slate-600">{ia?.explanation}</p>

                  {ia?.warnings?.length > 0 && (
                    <div className="rounded-lg bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                      <span>{ia.warnings[0]}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-50 rounded-lg p-3 border border-slate-200">
                    <div>
                      <span className="text-slate-500 block">Effort Delta</span>
                      <strong>{cr.additionalEffort >= 0 ? `+${cr.additionalEffort}` : cr.additionalEffort} hrs</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Cost Impact</span>
                      <strong>{formatCurrency(cr.estimatedCost)}</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Est. Schedule Delay</span>
                      <strong>{ia?.time?.estimatedDelayDays ?? 0} cal. days</strong>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Active Devs / Backlog</span>
                      <strong>{ia?.resources?.activeDeveloperCount ?? 0} devs ({ia?.resources?.existingOpenTaskHours ?? 0}h open)</strong>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
