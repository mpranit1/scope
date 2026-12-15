import { useEffect, useState, useCallback } from 'react';
import { History, Lock } from 'lucide-react';
import api from '../services/api';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import { formatDateTime, getErrorMessage } from '../utils/formatters';

export default function AuditHistoryPage() {
  const [logs, setLogs] = useState([]);
  const [projects, setProjects] = useState([]);
  const [projectFilter, setProjectFilter] = useState('');
  const [entityFilter, setEntityFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = { limit: 50 };
      if (projectFilter) params.projectId = projectFilter;
      if (entityFilter) params.entityType = entityFilter;

      const [logRes, projRes] = await Promise.all([
        api.get('/audit-logs', { params }),
        api.get('/projects')
      ]);
      setLogs(logRes.data.data || []);
      setProjects(projRes.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [projectFilter, entityFilter]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Immutable Audit History</h1>
          <p className="text-sm text-slate-500">
            Append-only governance timeline capturing baseline locks, requirement versions, CR approvals, and admin actions
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-slate-200 text-xs font-medium text-slate-700">
          <Lock className="w-3.5 h-3.5 text-slate-600" /> Append-Only Log
        </span>
      </div>

      <div className="sg-card p-4 flex flex-wrap gap-3">
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="sg-input sm:w-64">
          <option value="">All Accessible Projects</option>
          {projects.map((p) => (
            <option key={p._id} value={p._id}>{p.name}</option>
          ))}
        </select>
        <select value={entityFilter} onChange={(e) => setEntityFilter(e.target.value)} className="sg-input sm:w-56">
          <option value="">All Entity Types</option>
          {['Project', 'ScopeBaseline', 'Requirement', 'ChangeRequest', 'Task', 'User', 'SystemSetting'].map((et) => (
            <option key={et} value={et}>{et}</option>
          ))}
        </select>
      </div>

      {error && <div className="sg-card p-4 bg-red-50 border-red-200 text-xs text-red-700">{error}</div>}

      {loading ? (
        <LoadingState label="Loading audit timeline..." />
      ) : logs.length === 0 ? (
        <EmptyState
          icon={History}
          title="No audit events matched"
          description="Try clearing filters to view governance history."
        />
      ) : (
        <div className="space-y-3">
          {logs.map((log) => (
            <div key={log._id} className="sg-card p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-navy-900 text-white text-[11px] font-bold">
                    {log.action}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-[11px] font-medium">
                    {log.entityType}
                  </span>
                  {log.projectId && (
                    <span className="text-xs font-semibold text-indigo-600">
                      {log.projectId.name}
                    </span>
                  )}
                </div>
                <span className="text-xs text-slate-500">
                  {log.userId?.name || 'System'} ({log.userId?.role || '—'}) • {formatDateTime(log.timestamp)}
                </span>
              </div>

              <p className="text-sm text-slate-800 mt-2">{log.details}</p>

              {(log.previousValue || log.newValue) && (
                <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                  {log.previousValue && (
                    <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                      <div className="font-semibold text-slate-500 mb-1">Previous Value</div>
                      <pre className="whitespace-pre-wrap font-mono text-slate-700 overflow-x-auto">
                        {JSON.stringify(log.previousValue, null, 2)}
                      </pre>
                    </div>
                  )}
                  {log.newValue && (
                    <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                      <div className="font-semibold text-emerald-700 mb-1">Updated Value</div>
                      <pre className="whitespace-pre-wrap font-mono text-slate-800 overflow-x-auto">
                        {JSON.stringify(log.newValue, null, 2)}
                      </pre>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
