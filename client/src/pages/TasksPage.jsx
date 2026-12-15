import { useEffect, useState, useCallback } from 'react';
import { Plus, CheckSquare, AlertTriangle } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import { formatDate, getErrorMessage } from '../utils/formatters';

const TASK_STATUSES = ['To Do', 'In Progress', 'In Review', 'Completed', 'Blocked'];

export default function TasksPage() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [projectReqs, setProjectReqs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [projectFilter, setProjectFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [form, setForm] = useState({
    projectId: '',
    requirementId: '',
    assignedTo: '',
    title: '',
    description: '',
    priority: 'Medium',
    dueDate: new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
    estimatedEffort: 8
  });

  const [editTask, setEditTask] = useState(null);
  const [editForm, setEditForm] = useState({});

  const canCreate = user?.role === 'Admin' || user?.role === 'Project Manager';
  const canUpdate = user?.role !== 'Client';

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (projectFilter) params.projectId = projectFilter;
      if (statusFilter) params.status = statusFilter;

      const [taskRes, projRes] = await Promise.all([
        api.get('/tasks', { params }),
        api.get('/projects')
      ]);
      setTasks(taskRes.data.data || []);
      setProjects(projRes.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [projectFilter, statusFilter]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  useEffect(() => {
    if (canCreate) {
      api.get('/users?role=Developer').then((res) => setUsers(res.data.data || [])).catch(() => {});
    }
  }, [canCreate]);

  useEffect(() => {
    if (!form.projectId) {
      setProjectReqs([]);
      return;
    }
    api
      .get(`/projects/${form.projectId}/requirements`)
      .then((res) => setProjectReqs(res.data.data || []))
      .catch(() => setProjectReqs([]));
  }, [form.projectId]);

  const handleCreate = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      await api.post(`/projects/${form.projectId}/tasks`, form);
      setCreateOpen(false);
      setForm((prev) => ({ ...prev, title: '', description: '' }));
      fetchAll();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateTask = async (e) => {
    e.preventDefault();
    if (!editTask) return;
    setSubmitting(true);
    try {
      await api.put(`/tasks/${editTask._id}`, editForm);
      setEditTask(null);
      fetchAll();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Task Management</h1>
          <p className="text-sm text-slate-500">
            Assign development tasks linked to approved requirements, track progress, and report blockers
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              if (!form.projectId && projects.length > 0) {
                setForm((f) => ({ ...f, projectId: projects[0]._id }));
              }
              setCreateOpen(true);
            }}
            className="sg-btn-primary"
          >
            <Plus className="w-4 h-4" /> Create Task
          </button>
        )}
      </div>

      <div className="sg-card p-4 flex flex-wrap gap-3">
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="sg-input sm:w-64">
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p._id} value={p._id}>{p.name}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="sg-input sm:w-48">
          <option value="">All Statuses</option>
          {TASK_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {error && <div className="sg-card p-4 bg-red-50 border-red-200 text-xs text-red-700">{error}</div>}

      {loading ? (
        <LoadingState label="Loading tasks..." />
      ) : tasks.length === 0 ? (
        <EmptyState
          icon={CheckSquare}
          title="No tasks found"
          description="Create tasks inside a project or clear your active filters."
        />
      ) : (
        <div className="sg-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">Task</th>
                  <th className="px-4 py-3">Project / Req</th>
                  <th className="px-4 py-3">Assignee</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Hours (Act / Est)</th>
                  <th className="px-4 py-3">Due</th>
                  {canUpdate && <th className="px-4 py-3 text-right">Update</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {tasks.map((t) => (
                  <tr key={t._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">{t.title}</div>
                      {t.status === 'Blocked' && t.blockerReason && (
                        <div className="text-[11px] text-red-600 flex items-center gap-1 mt-0.5">
                          <AlertTriangle className="w-3 h-3" /> {t.blockerReason}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">
                      <div>{t.projectId?.name}</div>
                      {t.requirementId && (
                        <div className="text-[11px] text-indigo-600">{t.requirementId.requirementCode}</div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-700">{t.assignedTo?.name || 'Unassigned'}</td>
                    <td className="px-4 py-3"><StatusBadge value={t.priority} /></td>
                    <td className="px-4 py-3"><StatusBadge value={t.status} /></td>
                    <td className="px-4 py-3 font-medium">
                      {t.actualEffort || 0}h / {t.estimatedEffort || 0}h
                    </td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{formatDate(t.dueDate)}</td>
                    {canUpdate && (
                      <td className="px-4 py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setEditTask(t);
                            setEditForm({
                              status: t.status,
                              actualEffort: t.actualEffort || 0,
                              progressNotes: t.progressNotes || '',
                              blockerReason: t.blockerReason || '',
                              comment: ''
                            });
                          }}
                          className="text-indigo-600 font-medium hover:underline"
                        >
                          Update
                        </button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Task Modal */}
      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="Create Task">
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="sg-label">Project</label>
              <select
                required
                value={form.projectId}
                onChange={(e) => setForm({ ...form, projectId: e.target.value, requirementId: '' })}
                className="sg-input"
              >
                <option value="">Select Project...</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="sg-label">Linked Requirement</label>
              <select
                value={form.requirementId}
                onChange={(e) => setForm({ ...form, requirementId: e.target.value })}
                className="sg-input"
              >
                <option value="">None</option>
                {projectReqs.map((r) => (
                  <option key={r._id} value={r._id}>{r.requirementCode}: {r.title}</option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="sg-label">Task Title</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="sg-input"
            />
          </div>

          <div>
            <label className="sg-label">Description</label>
            <textarea
              rows={2}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              className="sg-input"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="sg-label">Assignee</label>
              <select
                value={form.assignedTo}
                onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
                className="sg-input"
              >
                <option value="">Unassigned</option>
                {users.map((u) => (
                  <option key={u._id} value={u._id}>{u.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="sg-label">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="sg-input"
              >
                {['Low', 'Medium', 'High', 'Critical'].map((p) => (
                  <option key={p} value={p}>{p}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="sg-label">Est. Hours</label>
              <input
                type="number"
                min={0}
                value={form.estimatedEffort}
                onChange={(e) => setForm({ ...form, estimatedEffort: Number(e.target.value) })}
                className="sg-input"
              />
            </div>
            <div>
              <label className="sg-label">Due Date</label>
              <input
                type="date"
                value={form.dueDate}
                onChange={(e) => setForm({ ...form, dueDate: e.target.value })}
                className="sg-input"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setCreateOpen(false)} className="sg-btn-secondary">Cancel</button>
            <button type="submit" disabled={submitting} className="sg-btn-primary">
              {submitting ? 'Creating...' : 'Create Task'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Update Task Modal */}
      <Modal
        open={Boolean(editTask)}
        onClose={() => setEditTask(null)}
        title={`Update Task: ${editTask?.title || ''}`}
      >
        <form onSubmit={handleUpdateTask} className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="sg-label">Status</label>
              <select
                value={editForm.status || 'To Do'}
                onChange={(e) => setEditForm({ ...editForm, status: e.target.value })}
                className="sg-input"
              >
                {TASK_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="sg-label">Actual Hours Logged</label>
              <input
                type="number"
                min={0}
                value={editForm.actualEffort ?? 0}
                onChange={(e) => setEditForm({ ...editForm, actualEffort: Number(e.target.value) })}
                className="sg-input"
              />
            </div>
          </div>

          {editForm.status === 'Blocked' && (
            <div>
              <label className="sg-label text-red-700">Blocker Reason (notifies PM)</label>
              <input
                type="text"
                required
                value={editForm.blockerReason || ''}
                onChange={(e) => setEditForm({ ...editForm, blockerReason: e.target.value })}
                placeholder="Describe dependency or credential blocker..."
                className="sg-input border-red-300"
              />
            </div>
          )}

          <div>
            <label className="sg-label">Progress Notes</label>
            <textarea
              rows={2}
              value={editForm.progressNotes || ''}
              onChange={(e) => setEditForm({ ...editForm, progressNotes: e.target.value })}
              className="sg-input"
            />
          </div>

          <div>
            <label className="sg-label">Add Comment (optional)</label>
            <input
              type="text"
              value={editForm.comment || ''}
              onChange={(e) => setEditForm({ ...editForm, comment: e.target.value })}
              placeholder="Status update note..."
              className="sg-input"
            />
          </div>

          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => setEditTask(null)} className="sg-btn-secondary">Cancel</button>
            <button type="submit" disabled={submitting} className="sg-btn-primary">
              {submitting ? 'Saving...' : 'Save Update'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
