import { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search, Lock, Unlock, FolderKanban, AlertCircle } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import { formatCurrency, formatDate, getErrorMessage } from '../utils/formatters';

export default function ProjectsOverviewPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [statusFilter, setStatusFilter] = useState('');

  const [createOpen, setCreateOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    name: '',
    description: '',
    clientId: '',
    clientOrganization: '',
    startDate: new Date().toISOString().slice(0, 10),
    deadline: new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10),
    originalBudget: 35000,
    hourlyRate: 85,
    priority: 'Medium',
    status: 'Planning',
    teamMembers: []
  });

  const canCreate = user?.role === 'Admin' || user?.role === 'Project Manager';

  const fetchProjects = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (search) params.search = search;
      if (statusFilter) params.status = statusFilter;
      const { data } = await api.get('/projects', { params });
      setProjects(data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  useEffect(() => {
    if (canCreate) {
      api.get('/users').then((res) => setUsers(res.data.data || [])).catch(() => {});
    }
  }, [canCreate]);

  const clients = users.filter((u) => u.role === 'Client');
  const developers = users.filter((u) => u.role === 'Developer');

  const toggleTeamMember = (id) => {
    setForm((prev) => ({
      ...prev,
      teamMembers: prev.teamMembers.includes(id)
        ? prev.teamMembers.filter((m) => m !== id)
        : [...prev.teamMembers, id]
    }));
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      await api.post('/projects', form);
      setCreateOpen(false);
      fetchProjects();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Projects Overview</h1>
          <p className="text-sm text-slate-500">
            Inspect scope baselines, budgets, deadlines, and team assignments
          </p>
        </div>
        {canCreate && (
          <button
            type="button"
            onClick={() => {
              if (!form.clientId && clients.length > 0) {
                setForm((f) => ({ ...f, clientId: clients[0]._id }));
              }
              setCreateOpen(true);
            }}
            className="sg-btn-primary"
          >
            <Plus className="w-4 h-4" /> New Project
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="sg-card p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter by project name, code, or client..."
            className="sg-input pl-9"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="sg-input w-full sm:w-48"
        >
          <option value="">All Statuses</option>
          {['Planning', 'Active', 'On Hold', 'Completed', 'Cancelled'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="sg-card p-4 bg-red-50 border-red-200 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      {loading ? (
        <LoadingState label="Loading projects..." />
      ) : projects.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="No projects found"
          description="Create a project or adjust your active filters to view workspaces."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {projects.map((p) => {
            const m = p.scopeMetrics;
            return (
              <Link
                key={p._id}
                to={`/projects/${p._id}`}
                className="sg-card p-5 hover:border-indigo-300 hover:shadow-md transition-all flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600">
                        {p.code}
                      </span>
                      <h3 className="text-base font-bold text-slate-900 mt-0.5">{p.name}</h3>
                    </div>
                    <StatusBadge value={p.status} />
                  </div>
                  <p className="text-xs text-slate-600 mt-2 line-clamp-2">{p.description}</p>

                  <div className="mt-4 grid grid-cols-2 gap-3 bg-slate-50 rounded-lg p-3 border border-slate-100 text-xs">
                    <div>
                      <span className="text-slate-500 block">Scope Growth</span>
                      <span
                        className={`font-bold ${
                          m?.isHighScopeCreep ? 'text-red-600' : 'text-slate-900'
                        }`}
                      >
                        {m?.scopeGrowthDisplay || 'N/A'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Budget (Curr / Orig)</span>
                      <span className="font-semibold text-slate-900">
                        {formatCurrency(p.currentBudget)} / {formatCurrency(p.originalBudget)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Baseline</span>
                      <span className="inline-flex items-center gap-1 font-medium text-slate-800">
                        {m?.hasBaseline ? (
                          <>
                            <Lock className="w-3 h-3 text-emerald-600" /> Locked ({m.baselineEffort}h)
                          </>
                        ) : (
                          <>
                            <Unlock className="w-3 h-3 text-amber-600" /> Not Locked
                          </>
                        )}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Task Progress</span>
                      <span className="font-semibold text-slate-900">
                        {p.taskProgress?.percentage || 0}% ({p.taskProgress?.completed || 0}/{p.taskProgress?.total || 0})
                      </span>
                    </div>
                  </div>
                </div>

                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
                  <span>PM: {p.managerId?.name || '—'}</span>
                  <span>Due: {formatDate(p.deadline)}</span>
                </div>
              </Link>
            );
          })}
        </div>
      )}

      {/* Create Project Modal */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title="Create New Project"
        subtitle="Establish initial project parameters before defining requirements and locking a baseline"
      >
        {formError && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {formError}
          </div>
        )}
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="sg-label">Project Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Enterprise Billing Portal"
                className="sg-input"
              />
            </div>
            <div>
              <label className="sg-label">Client Stakeholder</label>
              <select
                required
                value={form.clientId}
                onChange={(e) => setForm({ ...form, clientId: e.target.value })}
                className="sg-input"
              >
                <option value="">Select Client...</option>
                {clients.map((c) => (
                  <option key={c._id} value={c._id}>
                    {c.name} ({c.email})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="sg-label">Description</label>
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Core scope, target outcomes, and architectural boundaries..."
              className="sg-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="sg-label">Start Date</label>
              <input
                type="date"
                required
                value={form.startDate}
                onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                className="sg-input"
              />
            </div>
            <div>
              <label className="sg-label">Expected Deadline</label>
              <input
                type="date"
                required
                value={form.deadline}
                onChange={(e) => setForm({ ...form, deadline: e.target.value })}
                className="sg-input"
              />
            </div>
            <div>
              <label className="sg-label">Priority</label>
              <select
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="sg-input"
              >
                {['Low', 'Medium', 'High', 'Critical'].map((pr) => (
                  <option key={pr} value={pr}>{pr}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="sg-label">Initial Budget ($)</label>
              <input
                type="number"
                required
                min={0}
                value={form.originalBudget}
                onChange={(e) => setForm({ ...form, originalBudget: Number(e.target.value) })}
                className="sg-input"
              />
            </div>
            <div>
              <label className="sg-label">Hourly Dev Rate ($)</label>
              <input
                type="number"
                required
                min={1}
                value={form.hourlyRate}
                onChange={(e) => setForm({ ...form, hourlyRate: Number(e.target.value) })}
                className="sg-input"
              />
            </div>
            <div>
              <label className="sg-label">Client Org</label>
              <input
                type="text"
                value={form.clientOrganization}
                onChange={(e) => setForm({ ...form, clientOrganization: e.target.value })}
                placeholder="Acme Corp"
                className="sg-input"
              />
            </div>
          </div>

          <div>
            <label className="sg-label">Assign Developers</label>
            <div className="flex flex-wrap gap-2">
              {developers.map((dev) => {
                const selected = form.teamMembers.includes(dev._id);
                return (
                  <button
                    key={dev._id}
                    type="button"
                    onClick={() => toggleTeamMember(dev._id)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      selected
                        ? 'bg-indigo-600 text-white border-indigo-600'
                        : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                    }`}
                  >
                    {dev.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setCreateOpen(false)} className="sg-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="sg-btn-primary">
              {submitting ? 'Creating...' : 'Create Project'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
