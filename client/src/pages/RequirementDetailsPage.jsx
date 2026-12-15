import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, History, Sparkles, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingState from '../components/LoadingState';
import StatusBadge from '../components/StatusBadge';
import AIAnalysisPanel from '../components/AIAnalysisPanel';
import { formatDateTime, getErrorMessage } from '../utils/formatters';

export default function RequirementDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [reqItem, setReqItem] = useState(null);
  const [versions, setVersions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [saving, setSaving] = useState(false);

  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);

  const loadRequirement = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [reqRes, verRes] = await Promise.all([
        api.get(`/requirements/${id}`),
        api.get(`/requirements/${id}/versions`)
      ]);
      const r = reqRes.data.data;
      setReqItem(r);
      setVersions(verRes.data.data || []);
      setEditForm({
        title: r.title,
        description: r.description,
        category: r.category,
        priority: r.priority,
        estimatedEffort: r.estimatedEffort,
        acceptanceCriteriaText: (r.acceptanceCriteria || []).join('\n'),
        changeSummary: ''
      });
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadRequirement();
  }, [loadRequirement]);

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      await api.put(`/requirements/${id}`, {
        title: editForm.title,
        description: editForm.description,
        category: editForm.category,
        priority: editForm.priority,
        estimatedEffort: Number(editForm.estimatedEffort),
        acceptanceCriteria: editForm.acceptanceCriteriaText.split('\n').map((s) => s.trim()).filter(Boolean),
        changeSummary: editForm.changeSummary || 'Updated requirement details'
      });
      setEditing(false);
      loadRequirement();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleAnalyze = async () => {
    if (!reqItem) return;
    setAiLoading(true);
    try {
      const { data } = await api.post('/ai/analyze-requirement', {
        projectId: reqItem.projectId?._id,
        excludeRequirementId: reqItem._id,
        title: reqItem.title,
        description: reqItem.description,
        category: reqItem.category,
        acceptanceCriteria: reqItem.acceptanceCriteria,
        estimatedEffort: reqItem.estimatedEffort
      });
      setAiAnalysis(data.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setAiLoading(false);
    }
  };

  if (loading) return <LoadingState label="Loading requirement details..." />;
  if (!reqItem) {
    return <div className="sg-card p-6 bg-red-50 border-red-200 text-sm text-red-700">{error || 'Not found'}</div>;
  }

  const canEdit = user?.role === 'Admin' || user?.role === 'Project Manager';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/requirements" className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Requirements
        </Link>
        <div className="flex gap-2">
          <button type="button" onClick={handleAnalyze} className="sg-btn-secondary">
            <Sparkles className="w-4 h-4 text-indigo-600" /> Analyze Quality
          </button>
          {canEdit && (
            <button type="button" onClick={() => setEditing((v) => !v)} className="sg-btn-primary">
              {editing ? 'Cancel Edit' : 'Edit Metadata'}
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="sg-card p-4 bg-red-50 border-red-200 text-xs text-red-700">{error}</div>
      )}

      <div className="sg-card p-6">
        <div className="flex flex-wrap items-center gap-2 mb-2">
          <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-bold">
            {reqItem.requirementCode}
          </span>
          <StatusBadge value={reqItem.status} />
          <StatusBadge value={reqItem.priority} />
          <span className="text-xs text-slate-500">Version {reqItem.version}</span>
          {reqItem.isBaselineItem && (
            <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-700 text-xs font-medium">
              Original Baseline Item
            </span>
          )}
        </div>

        {!editing ? (
          <>
            <h1 className="text-xl font-bold text-slate-900">{reqItem.title}</h1>
            <p className="text-xs text-slate-500 mt-1">
              Project:{' '}
              <Link to={`/projects/${reqItem.projectId?._id}`} className="text-indigo-600 font-medium hover:underline">
                {reqItem.projectId?.name}
              </Link>{' '}
              • Category: {reqItem.category} • Estimated Effort: <strong>{reqItem.estimatedEffort} hrs</strong>
            </p>
            <p className="text-sm text-slate-700 mt-4 whitespace-pre-line leading-relaxed">
              {reqItem.description}
            </p>

            <div className="mt-5 pt-4 border-t border-slate-200">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-2">
                Acceptance Criteria
              </h3>
              {(reqItem.acceptanceCriteria || []).length === 0 ? (
                <p className="text-xs text-slate-500">No acceptance criteria specified.</p>
              ) : (
                <ul className="space-y-1.5">
                  {reqItem.acceptanceCriteria.map((ac, i) => (
                    <li key={i} className="text-xs text-slate-700 flex items-start gap-2">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                      <span>{ac}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </>
        ) : (
          <form onSubmit={handleSaveEdit} className="space-y-4 mt-4">
            <div>
              <label className="sg-label">Title</label>
              <input
                type="text"
                required
                value={editForm.title}
                onChange={(e) => setEditForm({ ...editForm, title: e.target.value })}
                className="sg-input"
              />
            </div>
            <div>
              <label className="sg-label">Description</label>
              <textarea
                rows={4}
                required
                value={editForm.description}
                onChange={(e) => setEditForm({ ...editForm, description: e.target.value })}
                className="sg-input"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="sg-label">Category</label>
                <select
                  value={editForm.category}
                  onChange={(e) => setEditForm({ ...editForm, category: e.target.value })}
                  className="sg-input"
                >
                  {['Functional', 'Non-functional', 'Technical', 'Business', 'UI/UX'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="sg-label">Priority</label>
                <select
                  value={editForm.priority}
                  onChange={(e) => setEditForm({ ...editForm, priority: e.target.value })}
                  className="sg-input"
                >
                  {['Low', 'Medium', 'High', 'Critical'].map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="sg-label">Effort (hrs)</label>
                <input
                  type="number"
                  min={0}
                  value={editForm.estimatedEffort}
                  onChange={(e) => setEditForm({ ...editForm, estimatedEffort: e.target.value })}
                  className="sg-input"
                />
                {reqItem.projectId?.baselineId && (
                  <p className="text-[11px] text-amber-700 mt-1">
                    Baseline locked: changing effort requires a Change Request.
                  </p>
                )}
              </div>
            </div>
            <div>
              <label className="sg-label">Acceptance Criteria (one per line)</label>
              <textarea
                rows={3}
                value={editForm.acceptanceCriteriaText}
                onChange={(e) => setEditForm({ ...editForm, acceptanceCriteriaText: e.target.value })}
                className="sg-input"
              />
            </div>
            <div>
              <label className="sg-label">Change Summary (for Version History)</label>
              <input
                type="text"
                value={editForm.changeSummary}
                onChange={(e) => setEditForm({ ...editForm, changeSummary: e.target.value })}
                placeholder="Clarified acceptance criteria..."
                className="sg-input"
              />
            </div>
            <button type="submit" disabled={saving} className="sg-btn-primary">
              {saving ? 'Saving Version...' : 'Save New Version'}
            </button>
          </form>
        )}
      </div>

      <AIAnalysisPanel analysis={aiAnalysis} loading={aiLoading} />

      {/* Version History */}
      <div className="sg-card p-6">
        <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-4">
          <History className="w-4 h-4 text-indigo-600" /> Requirement Version History ({versions.length})
        </h2>
        <div className="space-y-4">
          {versions.map((v) => (
            <div key={v._id} className="rounded-lg border border-slate-200 p-4 bg-slate-50">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-navy-900 text-white font-bold">
                    v{v.versionNumber}
                  </span>
                  <span className="font-semibold text-slate-900">{v.changeSummary}</span>
                  {v.changeRequestId && (
                    <Link
                      to={`/change-requests/${v.changeRequestId._id}`}
                      className="text-indigo-600 font-medium hover:underline"
                    >
                      ({v.changeRequestId.changeCode})
                    </Link>
                  )}
                </div>
                <span className="text-slate-500">
                  {v.modifiedBy?.name} • {formatDateTime(v.modifiedAt)}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-1 md:grid-cols-2 gap-3 text-[11px]">
                <div className="bg-white border border-slate-200 rounded p-2.5">
                  <div className="font-semibold text-slate-500 mb-1">Previous Snapshot</div>
                  <pre className="whitespace-pre-wrap text-slate-700 font-mono overflow-x-auto">
                    {v.previousData ? JSON.stringify(v.previousData, null, 2) : 'Initial creation'}
                  </pre>
                </div>
                <div className="bg-white border border-slate-200 rounded p-2.5">
                  <div className="font-semibold text-emerald-700 mb-1">Updated Snapshot</div>
                  <pre className="whitespace-pre-wrap text-slate-800 font-mono overflow-x-auto">
                    {JSON.stringify(v.updatedData, null, 2)}
                  </pre>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
