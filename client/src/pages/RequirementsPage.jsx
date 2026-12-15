import { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search, Sparkles, FileText, Trash2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import AIAnalysisPanel from '../components/AIAnalysisPanel';
import { getErrorMessage } from '../utils/formatters';

export default function RequirementsPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();
  const [requirements, setRequirements] = useState([]);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [projectFilter, setProjectFilter] = useState(searchParams.get('projectId') || '');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [form, setForm] = useState({
    projectId: searchParams.get('projectId') || '',
    title: '',
    description: '',
    category: 'Functional',
    priority: 'Medium',
    estimatedEffort: 16,
    acceptanceCriteriaText: '',
    assignedDeveloper: '',
    status: 'Draft'
  });

  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);

  const canManage = user?.role === 'Admin' || user?.role === 'Project Manager';

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (projectFilter) params.projectId = projectFilter;
      if (categoryFilter) params.category = categoryFilter;
      if (statusFilter) params.status = statusFilter;
      if (search) params.search = search;

      const [reqRes, projRes] = await Promise.all([
        api.get('/requirements', { params }),
        api.get('/projects')
      ]);
      setRequirements(reqRes.data.data || []);
      setProjects(projRes.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [projectFilter, categoryFilter, statusFilter, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    if (canManage) {
      api.get('/users?role=Developer').then((res) => setUsers(res.data.data || [])).catch(() => {});
    }
  }, [canManage]);

  const handleRunAiCheck = async () => {
    if (!form.title && !form.description) return;
    setAiLoading(true);
    try {
      const criteria = form.acceptanceCriteriaText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      const { data } = await api.post('/ai/analyze-requirement', {
        projectId: form.projectId || null,
        title: form.title,
        description: form.description,
        category: form.category,
        acceptanceCriteria: criteria,
        estimatedEffort: Number(form.estimatedEffort || 0)
      });
      setAiAnalysis(data.data);
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setAiLoading(false);
    }
  };

  const handleCreate = async (e) => {
    e.preventDefault();
    if (!form.projectId) {
      setFormError('Please select a project.');
      return;
    }
    setFormError('');
    setSubmitting(true);
    try {
      const acceptanceCriteria = form.acceptanceCriteriaText
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean);
      await api.post(`/projects/${form.projectId}/requirements`, {
        title: form.title,
        description: form.description,
        category: form.category,
        priority: form.priority,
        estimatedEffort: Number(form.estimatedEffort),
        acceptanceCriteria,
        assignedDeveloper: form.assignedDeveloper || null,
        status: form.status
      });
      setModalOpen(false);
      setAiAnalysis(null);
      setForm((prev) => ({
        ...prev,
        title: '',
        description: '',
        acceptanceCriteriaText: ''
      }));
      fetchData();
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (reqId) => {
    try {
      await api.delete(`/requirements/${reqId}`);
      fetchData();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Requirement Management</h1>
          <p className="text-sm text-slate-500">
            Centralized requirement definitions, acceptance criteria, AI quality review, and baseline tracking
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() => {
              if (!form.projectId && projects.length > 0) {
                setForm((f) => ({ ...f, projectId: projects[0]._id }));
              }
              setModalOpen(true);
            }}
            className="sg-btn-primary"
          >
            <Plus className="w-4 h-4" /> Add Requirement
          </button>
        )}
      </div>

      {/* Filters */}
      <div className="sg-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search code or title..."
            className="sg-input pl-9"
          />
        </div>
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="sg-input">
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p._id} value={p._id}>{p.name}</option>
          ))}
        </select>
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="sg-input">
          <option value="">All Categories</option>
          {['Functional', 'Non-functional', 'Technical', 'Business', 'UI/UX'].map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="sg-input">
          <option value="">All Statuses</option>
          {['Draft', 'Pending Approval', 'Approved', 'Modified', 'Removed', 'Rejected'].map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      </div>

      {error && (
        <div className="sg-card p-4 bg-red-50 border-red-200 text-xs text-red-700">{error}</div>
      )}

      {loading ? (
        <LoadingState label="Loading requirements..." />
      ) : requirements.length === 0 ? (
        <EmptyState
          icon={FileText}
          title="No requirements matched"
          description="Try clearing filters or create a new requirement inside a project."
        />
      ) : (
        <div className="sg-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">Code</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Title</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Priority</th>
                  <th className="px-4 py-3">Effort</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Ver</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requirements.map((r) => (
                  <tr key={r._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold text-indigo-600 whitespace-nowrap">
                      <Link to={`/requirements/${r._id}`}>{r.requirementCode}</Link>
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{r.projectId?.name}</td>
                    <td className="px-4 py-3 font-medium text-slate-900">
                      <Link to={`/requirements/${r._id}`} className="hover:underline">{r.title}</Link>
                      {r.isBaselineItem && (
                        <span className="ml-2 px-1.5 py-0.5 rounded bg-slate-100 text-[10px] text-slate-600">
                          Baseline
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-slate-600">{r.category}</td>
                    <td className="px-4 py-3"><StatusBadge value={r.priority} /></td>
                    <td className="px-4 py-3 font-semibold">{r.estimatedEffort}h</td>
                    <td className="px-4 py-3"><StatusBadge value={r.status} /></td>
                    <td className="px-4 py-3 text-slate-500">v{r.version}</td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <Link to={`/requirements/${r._id}`} className="text-indigo-600 font-medium hover:underline mr-3">
                        Inspect
                      </Link>
                      {canManage && !r.isBaselineItem && (
                        <button
                          type="button"
                          onClick={() => handleDelete(r._id)}
                          className="text-red-600 hover:text-red-800 inline-flex items-center"
                          title="Delete non-baseline requirement"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add Requirement Modal with AI Quality Analyzer */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Define Project Requirement"
        subtitle="Use the AI Requirement Quality Check to catch vague wording or duplicates before saving"
        size="xl"
      >
        {formError && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {formError}
          </div>
        )}
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="sg-label">Project</label>
              <select
                required
                value={form.projectId}
                onChange={(e) => setForm({ ...form, projectId: e.target.value })}
                className="sg-input"
              >
                <option value="">Select Project...</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>{p.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="sg-label">Title</label>
              <input
                type="text"
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="Multi-Factor Authentication for Clinicians"
                className="sg-input"
              />
            </div>
          </div>

          <div>
            <label className="sg-label">Detailed Description</label>
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Specify actor, system behavior, constraints, and error states..."
              className="sg-input"
            />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="sg-label">Category</label>
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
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
                value={form.priority}
                onChange={(e) => setForm({ ...form, priority: e.target.value })}
                className="sg-input"
              >
                {['Low', 'Medium', 'High', 'Critical'].map((pr) => (
                  <option key={pr} value={pr}>{pr}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="sg-label">Est. Effort (hrs)</label>
              <input
                type="number"
                required
                min={0}
                value={form.estimatedEffort}
                onChange={(e) => setForm({ ...form, estimatedEffort: Number(e.target.value) })}
                className="sg-input"
              />
            </div>
            <div>
              <label className="sg-label">Initial Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value })}
                className="sg-input"
              >
                <option value="Draft">Draft</option>
                <option value="Approved">Approved (Pre-baseline)</option>
                <option value="Pending Approval">Pending Approval</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="sg-label">Acceptance Criteria (one per line)</label>
              <textarea
                rows={3}
                value={form.acceptanceCriteriaText}
                onChange={(e) => setForm({ ...form, acceptanceCriteriaText: e.target.value })}
                placeholder="Given invalid OTP, system locks login after 5 attempts&#10;All MFA events create an audit log"
                className="sg-input"
              />
            </div>
            <div>
              <label className="sg-label">Assigned Developer</label>
              <select
                value={form.assignedDeveloper}
                onChange={(e) => setForm({ ...form, assignedDeveloper: e.target.value })}
                className="sg-input"
              >
                <option value="">Unassigned</option>
                {users.map((d) => (
                  <option key={d._id} value={d._id}>{d.name}</option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleRunAiCheck}
                className="mt-4 sg-btn-secondary w-full"
              >
                <Sparkles className="w-4 h-4 text-indigo-600" /> Run AI Quality & Duplicate Check
              </button>
            </div>
          </div>

          <AIAnalysisPanel
            analysis={aiAnalysis}
            loading={aiLoading}
            onApplySuggestion={(imp) => {
              setForm((prev) => ({
                ...prev,
                description: imp?.suggestedDescription || prev.description,
                acceptanceCriteriaText: (imp?.suggestedAcceptanceCriteria || []).join('\n') || prev.acceptanceCriteriaText
              }));
            }}
          />

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="sg-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="sg-btn-primary">
              {submitting ? 'Saving...' : 'Save Requirement'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
