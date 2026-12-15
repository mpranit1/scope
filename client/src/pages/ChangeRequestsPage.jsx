import { useEffect, useState, useCallback } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search, GitPullRequest, Sparkles, Upload } from 'lucide-react';
import api from '../services/api';
import LoadingState from '../components/LoadingState';
import EmptyState from '../components/EmptyState';
import StatusBadge from '../components/StatusBadge';
import Modal from '../components/Modal';
import AIAnalysisPanel from '../components/AIAnalysisPanel';
import { formatCurrency, formatDate, getErrorMessage } from '../utils/formatters';

const CHANGE_TYPES = [
  'New Feature Addition',
  'Requirement Expansion',
  'Requirement Modification',
  'Requirement Removal',
  'Deadline Extension',
  'Budget Expansion'
];

const CHANGE_STATUSES = ['Submitted', 'Under Review', 'Impact Analysis', 'Approved', 'Rejected', 'Implemented'];

export default function ChangeRequestsPage() {
  const [searchParams] = useSearchParams();
  const [requests, setRequests] = useState([]);
  const [projects, setProjects] = useState([]);
  const [projectRequirements, setProjectRequirements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [projectFilter, setProjectFilter] = useState(searchParams.get('projectId') || '');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [search, setSearch] = useState('');

  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [files, setFiles] = useState([]);
  const [form, setForm] = useState({
    projectId: searchParams.get('projectId') || '',
    requirementId: '',
    title: '',
    description: '',
    reason: '',
    justification: '',
    expectedOutcome: '',
    priority: 'Medium',
    changeType: 'New Feature Addition',
    estimatedEffort: 0,
    requestedCompletionDate: '',
    requestedBudgetIncrease: 0
  });

  const [aiAnalysis, setAiAnalysis] = useState(null);
  const [aiLoading, setAiLoading] = useState(false);

  const fetchList = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const params = {};
      if (projectFilter) params.projectId = projectFilter;
      if (statusFilter) params.status = statusFilter;
      if (typeFilter) params.changeType = typeFilter;
      if (search) params.search = search;

      const [crRes, projRes] = await Promise.all([
        api.get('/change-requests', { params }),
        api.get('/projects')
      ]);
      setRequests(crRes.data.data || []);
      setProjects(projRes.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [projectFilter, statusFilter, typeFilter, search]);

  useEffect(() => {
    fetchList();
  }, [fetchList]);

  useEffect(() => {
    if (!form.projectId) {
      setProjectRequirements([]);
      return;
    }
    api
      .get(`/projects/${form.projectId}/requirements`)
      .then((res) => setProjectRequirements(res.data.data || []))
      .catch(() => setProjectRequirements([]));
  }, [form.projectId]);

  const handleRunAiCheck = async () => {
    if (!form.title && !form.description) return;
    setAiLoading(true);
    try {
      const { data } = await api.post('/ai/analyze-requirement', {
        projectId: form.projectId || null,
        title: form.title,
        description: form.description,
        estimatedEffort: Number(form.estimatedEffort || 0),
        changeType: form.changeType
      });
      setAiAnalysis(data.data);
    } catch (err) {
      setFormError(getErrorMessage(err));
    } finally {
      setAiLoading(false);
    }
  };

  const handleSubmitCR = async (e) => {
    e.preventDefault();
    setFormError('');
    setSubmitting(true);
    try {
      const fd = new FormData();
      Object.entries(form).forEach(([k, v]) => {
        if (v !== '' && v !== null && v !== undefined) {
          fd.append(k, v);
        }
      });
      for (const file of files) {
        fd.append('attachments', file);
      }

      await api.post('/change-requests', fd, {
        headers: { 'Content-Type': 'multipart/form-data' }
      });

      setModalOpen(false);
      setAiAnalysis(null);
      setFiles([]);
      setForm((prev) => ({
        ...prev,
        requirementId: '',
        title: '',
        description: '',
        reason: '',
        justification: '',
        expectedOutcome: '',
        estimatedEffort: 0
      }));
      fetchList();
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
          <h1 className="text-xl font-bold text-slate-900">Change Requests</h1>
          <p className="text-sm text-slate-500">
            Submit proposed scope changes, collect developer effort estimates, and track PM approval decisions
          </p>
        </div>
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
          <Plus className="w-4 h-4" /> Submit Change Request
        </button>
      </div>

      {/* Filters */}
      <div className="sg-card p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search CR code or title..."
            className="sg-input pl-9"
          />
        </div>
        <select value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)} className="sg-input">
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p._id} value={p._id}>{p.name}</option>
          ))}
        </select>
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="sg-input">
          <option value="">All Statuses</option>
          {CHANGE_STATUSES.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} className="sg-input">
          <option value="">All Change Types</option>
          {CHANGE_TYPES.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
      </div>

      {error && <div className="sg-card p-4 bg-red-50 border-red-200 text-xs text-red-700">{error}</div>}

      {loading ? (
        <LoadingState label="Loading change requests..." />
      ) : requests.length === 0 ? (
        <EmptyState
          icon={GitPullRequest}
          title="No change requests found"
          description="Submit a new change request or adjust your filter selections."
        />
      ) : (
        <div className="sg-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  <th className="px-4 py-3">ID</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Title & Type</th>
                  <th className="px-4 py-3">Requester</th>
                  <th className="px-4 py-3">Effort Δ</th>
                  <th className="px-4 py-3">Est. Cost</th>
                  <th className="px-4 py-3">Impact</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {requests.map((cr) => (
                  <tr key={cr._id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-bold text-indigo-600 whitespace-nowrap">
                      <Link to={`/change-requests/${cr._id}`}>{cr.changeCode}</Link>
                    </td>
                    <td className="px-4 py-3 text-slate-600 whitespace-nowrap">{cr.projectId?.name}</td>
                    <td className="px-4 py-3">
                      <Link to={`/change-requests/${cr._id}`} className="font-semibold text-slate-900 hover:underline">
                        {cr.title}
                      </Link>
                      <div className="text-[11px] text-slate-500">{cr.changeType}</div>
                    </td>
                    <td className="px-4 py-3 text-slate-600">{cr.requestedBy?.name}</td>
                    <td className="px-4 py-3 font-semibold whitespace-nowrap">
                      {cr.additionalEffort >= 0 ? `+${cr.additionalEffort}` : cr.additionalEffort} hrs
                    </td>
                    <td className="px-4 py-3 font-medium whitespace-nowrap">{formatCurrency(cr.estimatedCost)}</td>
                    <td className="px-4 py-3"><StatusBadge value={cr.impactLevel} /></td>
                    <td className="px-4 py-3"><StatusBadge value={cr.status} /></td>
                    <td className="px-4 py-3 text-slate-500 whitespace-nowrap">{formatDate(cr.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Submit Change Request Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Submit Change Request"
        subtitle="Proposed changes do not modify approved scope until analyzed and formally approved by the Project Manager"
        size="xl"
      >
        {formError && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
            {formError}
          </div>
        )}
        <form onSubmit={handleSubmitCR} className="space-y-4">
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
              <label className="sg-label">Change Type</label>
              <select
                value={form.changeType}
                onChange={(e) => setForm({ ...form, changeType: e.target.value })}
                className="sg-input"
              >
                {CHANGE_TYPES.map((t) => (
                  <option key={t} value={t}>{t}</option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="sg-label">Target Requirement (if modifying/removing)</label>
              <select
                value={form.requirementId}
                onChange={(e) => setForm({ ...form, requirementId: e.target.value })}
                className="sg-input"
              >
                <option value="">None (New feature / project-level)</option>
                {projectRequirements.map((r) => (
                  <option key={r._id} value={r._id}>
                    {r.requirementCode}: {r.title} ({r.estimatedEffort}h)
                  </option>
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
          </div>

          <div>
            <label className="sg-label">Change Request Title</label>
            <input
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              placeholder="e.g., Add Single Sign-On (SAML 2.0) Authentication"
              className="sg-input"
            />
          </div>

          <div>
            <label className="sg-label">Detailed Description</label>
            <textarea
              required
              rows={3}
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              placeholder="Describe exact functional or technical change requested..."
              className="sg-input"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="sg-label">Reason for Change</label>
              <textarea
                required
                rows={2}
                value={form.reason}
                onChange={(e) => setForm({ ...form, reason: e.target.value })}
                placeholder="Why is this change needed now?"
                className="sg-input"
              />
            </div>
            <div>
              <label className="sg-label">Business Justification</label>
              <textarea
                required
                rows={2}
                value={form.justification}
                onChange={(e) => setForm({ ...form, justification: e.target.value })}
                placeholder="Expected ROI, compliance mandate, or user impact..."
                className="sg-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="sg-label">Expected Outcome</label>
              <input
                type="text"
                value={form.expectedOutcome}
                onChange={(e) => setForm({ ...form, expectedOutcome: e.target.value })}
                placeholder="Measurable outcome"
                className="sg-input"
              />
            </div>
            <div>
              <label className="sg-label">Requested Completion Date</label>
              <input
                type="date"
                value={form.requestedCompletionDate}
                onChange={(e) => setForm({ ...form, requestedCompletionDate: e.target.value })}
                className="sg-input"
              />
            </div>
            <div>
              <label className="sg-label">Preliminary Effort (hrs, optional)</label>
              <input
                type="number"
                min={0}
                value={form.estimatedEffort}
                onChange={(e) => setForm({ ...form, estimatedEffort: Number(e.target.value) })}
                className="sg-input"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer border border-slate-300 rounded-lg px-3 py-2 hover:bg-slate-50">
              <Upload className="w-4 h-4 text-slate-500" />
              <span>Attach Supporting Files ({files.length} selected)</span>
              <input
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.txt,.csv,.md,.docx,.xlsx"
                onChange={(e) => setFiles(Array.from(e.target.files || []))}
                className="hidden"
              />
            </label>

            <button type="button" onClick={handleRunAiCheck} className="sg-btn-secondary">
              <Sparkles className="w-4 h-4 text-indigo-600" /> Analyze Quality & Risk
            </button>
          </div>

          <AIAnalysisPanel analysis={aiAnalysis} loading={aiLoading} />

          <div className="flex justify-end gap-3 pt-2">
            <button type="button" onClick={() => setModalOpen(false)} className="sg-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={submitting} className="sg-btn-primary">
              {submitting ? 'Submitting...' : 'Submit Change Request'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
