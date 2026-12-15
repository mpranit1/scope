import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Lock,
  ShieldAlert,
  Calendar,
  DollarSign,
  Users,
  FileText,
  GitPullRequest,
  CheckSquare,
  MessageSquare,
  Send
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingState from '../components/LoadingState';
import StatusBadge from '../components/StatusBadge';
import ConfirmDialog from '../components/ConfirmDialog';
import { formatCurrency, formatDate, formatDateTime, getErrorMessage } from '../utils/formatters';

export default function ProjectDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const [project, setProject] = useState(null);
  const [requirements, setRequirements] = useState([]);
  const [changeRequests, setChangeRequests] = useState([]);
  const [comments, setComments] = useState([]);
  const [commentMsg, setCommentMsg] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [lockConfirmOpen, setLockConfirmOpen] = useState(false);
  const [locking, setLocking] = useState(false);
  const [actionMsg, setActionMsg] = useState('');

  const loadWorkspace = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [projRes, reqRes, crRes, commRes] = await Promise.all([
        api.get(`/projects/${id}`),
        api.get(`/projects/${id}/requirements`),
        api.get('/change-requests', { params: { projectId: id } }),
        api.get(`/projects/${id}/comments`, { params: { scope: 'project' } })
      ]);
      setProject(projRes.data.data);
      setRequirements(reqRes.data.data || []);
      setChangeRequests(crRes.data.data || []);
      setComments(commRes.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const handleLockBaseline = async () => {
    setLocking(true);
    setActionMsg('');
    try {
      await api.post(`/projects/${id}/baseline`, {
        notes: `Baseline v1 approved by ${user.name}`
      });
      setLockConfirmOpen(false);
      setActionMsg('Immutable Scope Baseline v1 locked successfully.');
      loadWorkspace();
    } catch (err) {
      setError(getErrorMessage(err));
      setLockConfirmOpen(false);
    } finally {
      setLocking(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentMsg.trim()) return;
    try {
      const { data } = await api.post(`/projects/${id}/comments`, { message: commentMsg.trim() });
      setComments((prev) => [...prev, data.data]);
      setCommentMsg('');
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  if (loading) return <LoadingState label="Loading project workspace..." />;
  if (error && !project) {
    return <div className="sg-card p-6 bg-red-50 border-red-200 text-sm text-red-700">{error}</div>;
  }

  const m = project.scopeMetrics;
  const isManagerOrAdmin =
    user?.role === 'Admin' ||
    (user?.role === 'Project Manager' && String(project.managerId?._id) === String(user?._id));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="sg-card p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-bold">
                {project.code}
              </span>
              <StatusBadge value={project.status} />
              <StatusBadge value={project.priority} />
            </div>
            <h1 className="text-2xl font-bold text-slate-900 mt-2">{project.name}</h1>
            <p className="text-sm text-slate-600 mt-1 max-w-3xl">{project.description}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            {isManagerOrAdmin && !m?.hasBaseline && (
              <button
                type="button"
                onClick={() => setLockConfirmOpen(true)}
                className="sg-btn-primary"
              >
                <Lock className="w-4 h-4" /> Approve & Lock Baseline
              </button>
            )}
            <Link to={`/change-requests?projectId=${project._id}`} className="sg-btn-secondary">
              <GitPullRequest className="w-4 h-4" /> Change Requests
            </Link>
            <Link to={`/requirements?projectId=${project._id}`} className="sg-btn-secondary">
              <FileText className="w-4 h-4" /> Manage Requirements
            </Link>
          </div>
        </div>

        {actionMsg && (
          <div className="mt-4 rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-medium text-emerald-800">
            {actionMsg}
          </div>
        )}
        {error && (
          <div className="mt-4 rounded-lg bg-red-50 border border-red-200 px-4 py-2.5 text-xs font-medium text-red-700">
            {error}
          </div>
        )}

        {m?.isHighScopeCreep && (
          <div className="mt-4 rounded-lg bg-red-50 border border-red-200 px-4 py-3 flex items-center gap-2.5 text-xs text-red-800">
            <ShieldAlert className="w-4 h-4 text-red-600 shrink-0" />
            <span>
              <strong>High Scope Creep Alert:</strong> Current approved scope grew{' '}
              <strong>{m.scopeGrowthDisplay}</strong> above baseline (threshold: {m.highCreepThresholdPct}%).
            </span>
          </div>
        )}

        {/* Key Workspace Metrics */}
        <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-indigo-600" /> Scope Baseline vs Current
            </div>
            <div className="text-lg font-bold text-slate-900 mt-1">
              {m?.hasBaseline ? `${m.baselineEffort}h → ${m.currentApprovedEffort}h` : 'Not Locked'}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Growth: {m?.scopeGrowthDisplay}</div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <DollarSign className="w-3.5 h-3.5 text-emerald-600" /> Budget (Orig → Current)
            </div>
            <div className="text-lg font-bold text-slate-900 mt-1">
              {formatCurrency(project.originalBudget)} → {formatCurrency(project.currentBudget)}
            </div>
            <div className="text-xs text-slate-500 mt-0.5">Rate: ${project.hourlyRate}/hr</div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-amber-600" /> Schedule & Deadline
            </div>
            <div className="text-lg font-bold text-slate-900 mt-1">{formatDate(project.deadline)}</div>
            <div className="text-xs text-slate-500 mt-0.5">
              Orig: {formatDate(project.originalDeadline)} ({m?.deadlineDeviationDays || 0}d variance)
            </div>
          </div>

          <div className="rounded-lg bg-slate-50 border border-slate-200 p-4">
            <div className="text-xs text-slate-500 flex items-center gap-1.5">
              <CheckSquare className="w-3.5 h-3.5 text-sky-600" /> Task Completion
            </div>
            <div className="text-lg font-bold text-slate-900 mt-1">
              {project.taskProgress?.percentage || 0}%
            </div>
            <div className="text-xs text-slate-500 mt-0.5">
              {project.taskProgress?.completed || 0} / {project.taskProgress?.total || 0} tasks done
            </div>
          </div>
        </div>
      </div>

      {/* Immutable Baseline Snapshot & Team */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="sg-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Requirements ({requirements.length})
            </h2>
            <Link to={`/requirements?projectId=${project._id}`} className="text-xs font-medium text-indigo-600">
              Open Requirement Registry →
            </Link>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Code</th>
                  <th className="py-2 pr-3">Title</th>
                  <th className="py-2 pr-3">Category</th>
                  <th className="py-2 pr-3">Effort</th>
                  <th className="py-2 pr-3">Status</th>
                  <th className="py-2">Baseline</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requirements.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50">
                    <td className="py-2.5 pr-3 font-semibold text-indigo-600">
                      <Link to={`/requirements/${r._id}`}>{r.requirementCode}</Link>
                    </td>
                    <td className="py-2.5 pr-3 font-medium text-slate-900">
                      <Link to={`/requirements/${r._id}`} className="hover:underline">{r.title}</Link>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">{r.category}</td>
                    <td className="py-2.5 pr-3 font-medium">{r.estimatedEffort}h</td>
                    <td className="py-2.5 pr-3"><StatusBadge value={r.status} /></td>
                    <td className="py-2.5 text-slate-500">{r.isBaselineItem ? 'Original v1' : 'Post-baseline'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="sg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
              <Users className="w-4 h-4 text-indigo-600" /> Project Team
            </h2>
            <Link to="/team" className="text-xs text-indigo-600 font-medium">Manage</Link>
          </div>
          <div className="space-y-2.5 text-xs">
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">Project Manager</div>
              <div className="font-semibold text-slate-900">{project.managerId?.name}</div>
            </div>
            <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <div className="text-[11px] text-slate-500">Client Stakeholder</div>
              <div className="font-semibold text-slate-900">{project.clientId?.name}</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold uppercase text-slate-500 mb-1.5">
                Team Members ({project.teamMembers?.length || 0})
              </div>
              <div className="space-y-1.5">
                {(project.teamMembers || []).map((member) => (
                  <div key={member._id} className="flex items-center justify-between py-1 border-b border-slate-100 last:border-0">
                    <span className="font-medium text-slate-800">{member.name}</span>
                    <span className="text-slate-500">{member.role}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Change Requests & Project Discussions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="sg-card p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900">
              Change Requests ({changeRequests.length})
            </h2>
            <Link to={`/change-requests?projectId=${project._id}`} className="text-xs font-medium text-indigo-600">
              Submit / Review →
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {changeRequests.length === 0 ? (
              <p className="text-xs text-slate-500 py-4">No change requests submitted for this project.</p>
            ) : (
              changeRequests.map((cr) => (
                <Link
                  key={cr._id}
                  to={`/change-requests/${cr._id}`}
                  className="py-3 flex items-center justify-between gap-2 hover:bg-slate-50 px-2 rounded-lg"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {cr.changeCode}: {cr.title}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {cr.changeType} • {cr.additionalEffort >= 0 ? `+${cr.additionalEffort}` : cr.additionalEffort}h • {formatCurrency(cr.estimatedCost)}
                    </div>
                  </div>
                  <StatusBadge value={cr.status} />
                </Link>
              ))
            )}
          </div>
        </div>

        {/* Project Discussion Thread */}
        <div className="sg-card p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5 mb-3">
              <MessageSquare className="w-4 h-4 text-indigo-600" /> Project Discussion Thread
            </h2>
            <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
              {comments.length === 0 ? (
                <p className="text-xs text-slate-500">No discussion comments yet.</p>
              ) : (
                comments.map((c) => (
                  <div key={c._id} className="rounded-lg bg-slate-50 border border-slate-200 p-3">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold text-slate-900">
                        {c.userId?.name} <span className="text-indigo-600">({c.userId?.role})</span>
                      </span>
                      <span className="text-slate-400">{formatDateTime(c.createdAt)}</span>
                    </div>
                    <p className="text-xs text-slate-700 mt-1">{c.message}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          <form onSubmit={handleAddComment} className="mt-4 flex gap-2">
            <input
              type="text"
              value={commentMsg}
              onChange={(e) => setCommentMsg(e.target.value)}
              placeholder="Write a project update or question..."
              className="sg-input flex-1"
            />
            <button type="submit" className="sg-btn-primary px-3">
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>

      <ConfirmDialog
        open={lockConfirmOpen}
        onClose={() => setLockConfirmOpen(false)}
        onConfirm={handleLockBaseline}
        loading={locking}
        title="Approve & Lock Immutable Scope Baseline v1"
        confirmLabel="Lock Baseline"
        message={`This will snapshot all ${requirements.filter((r) => ['Draft', 'Approved'].includes(r.status)).length} draft/approved requirements as the permanent Scope Baseline v1. Once locked, future scope changes must go through formal Change Requests.`}
      />
    </div>
  );
}
