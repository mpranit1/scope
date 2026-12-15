import { useEffect, useState, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
  DollarSign,
  Users,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Calculator,
  Paperclip,
  Send
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingState from '../components/LoadingState';
import StatusBadge from '../components/StatusBadge';
import { formatCurrency, formatDate, formatDateTime, getErrorMessage } from '../utils/formatters';

const PIPELINE_STEPS = ['Submitted', 'Under Review', 'Impact Analysis', 'Decision'];

export default function ChangeRequestDetailsPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const [cr, setCr] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionMsg, setActionMsg] = useState('');

  const [devEffort, setDevEffort] = useState(0);
  const [devNotes, setDevNotes] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [commentText, setCommentText] = useState('');
  const [busy, setBusy] = useState(false);

  const loadCR = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/change-requests/${id}`);
      const item = data.data;
      setCr(item);
      setDevEffort(item.estimatedEffort || 0);
      setDevNotes(item.developerEstimateNotes || '');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadCR();
  }, [loadCR]);

  const handleDeveloperEstimate = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError('');
    setActionMsg('');
    try {
      await api.put(`/change-requests/${id}`, {
        estimatedEffort: Number(devEffort),
        developerEstimateNotes: devNotes
      });
      setActionMsg('Developer technical effort estimate saved and impact recalculated.');
      loadCR();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleRunAnalysis = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post(`/change-requests/${id}/analyze`);
      setActionMsg('Impact analysis refreshed using latest project workload and capacity.');
      loadCR();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleMoveUnderReview = async () => {
    setBusy(true);
    try {
      await api.put(`/change-requests/${id}`, { status: 'Under Review' });
      loadCR();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleApprove = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post(`/change-requests/${id}/approve`, {
        reviewNotes: reviewNotes || 'Approved after impact analysis review.'
      });
      setActionMsg('Change request APPROVED. Project revised scope and requirement version updated.');
      loadCR();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    setBusy(true);
    setError('');
    try {
      await api.post(`/change-requests/${id}/reject`, {
        reviewNotes: reviewNotes || 'Rejected to protect baseline scope and delivery timeline.'
      });
      setActionMsg('Change request REJECTED. Approved scope remains completely unchanged.');
      loadCR();
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleAddComment = async (e) => {
    e.preventDefault();
    if (!commentText.trim() || !cr) return;
    try {
      await api.post(`/projects/${cr.projectId._id}/comments`, {
        changeRequestId: cr._id,
        message: commentText.trim()
      });
      setCommentText('');
      loadCR();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  if (loading) return <LoadingState label="Loading change request details..." />;
  if (!cr) return <div className="sg-card p-6 bg-red-50 text-red-700 text-sm">{error || 'Not found'}</div>;

  const isManagerOrAdmin =
    user?.role === 'Admin' ||
    (user?.role === 'Project Manager' && String(cr.projectId?.managerId) === String(user?._id));
  const isDeveloperOrPM = user?.role === 'Developer' || isManagerOrAdmin;
  const isFinal = ['Approved', 'Rejected', 'Implemented'].includes(cr.status);
  const ia = cr.impactAnalysis;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link to="/change-requests" className="text-xs font-medium text-slate-600 hover:text-slate-900 inline-flex items-center gap-1">
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Change Requests
        </Link>
        {!isFinal && (
          <div className="flex gap-2">
            {isManagerOrAdmin && cr.status === 'Submitted' && (
              <button type="button" onClick={handleMoveUnderReview} disabled={busy} className="sg-btn-secondary">
                Mark Under Review
              </button>
            )}
            <button type="button" onClick={handleRunAnalysis} disabled={busy} className="sg-btn-secondary">
              <Calculator className="w-4 h-4" /> Recalculate Impact
            </button>
          </div>
        )}
      </div>

      {actionMsg && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs font-medium text-emerald-800">
          {actionMsg}
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-xs font-medium text-red-700">
          {error}
        </div>
      )}

      {/* Header & Workflow Stepper */}
      <div className="sg-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="px-2.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-xs font-bold">
              {cr.changeCode}
            </span>
            <StatusBadge value={cr.status} />
            <StatusBadge value={cr.impactLevel} />
            <span className="text-xs font-medium text-slate-600 bg-slate-100 px-2.5 py-0.5 rounded-full">
              {cr.changeType}
            </span>
          </div>
          <span className="text-xs text-slate-500">
            Submitted {formatDateTime(cr.createdAt)} by <strong>{cr.requestedBy?.name}</strong>
          </span>
        </div>

        <h1 className="text-xl font-bold text-slate-900 mt-3">{cr.title}</h1>
        <p className="text-xs text-slate-500 mt-1">
          Project:{' '}
          <Link to={`/projects/${cr.projectId?._id}`} className="text-indigo-600 font-medium hover:underline">
            {cr.projectId?.name}
          </Link>
          {cr.requirementId && (
            <>
              {' '}• Target Requirement:{' '}
              <Link to={`/requirements/${cr.requirementId._id}`} className="text-indigo-600 font-medium hover:underline">
                {cr.requirementId.requirementCode} ({cr.requirementId.title})
              </Link>
            </>
          )}
        </p>

        {/* Workflow Pipeline */}
        <div className="mt-5 grid grid-cols-4 gap-2">
          {PIPELINE_STEPS.map((step, idx) => {
            const activeIdx =
              cr.status === 'Submitted'
                ? 0
                : cr.status === 'Under Review'
                ? 1
                : cr.status === 'Impact Analysis'
                ? 2
                : 3;
            const reached = idx <= activeIdx;
            return (
              <div
                key={step}
                className={`px-3 py-2 rounded-lg text-center text-xs font-semibold border ${
                  reached
                    ? 'bg-indigo-600 text-white border-indigo-600'
                    : 'bg-slate-50 text-slate-400 border-slate-200'
                }`}
              >
                {idx === 3 && isFinal ? cr.status : step}
              </div>
            );
          })}
        </div>

        <div className="mt-5 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="bg-slate-50 rounded-lg p-3.5 border border-slate-200">
            <div className="font-semibold text-slate-700 mb-1">Description</div>
            <p className="text-slate-600 whitespace-pre-line">{cr.description}</p>
          </div>
          <div className="bg-slate-50 rounded-lg p-3.5 border border-slate-200">
            <div className="font-semibold text-slate-700 mb-1">Reason & Justification</div>
            <p className="text-slate-600"><strong>Reason:</strong> {cr.reason}</p>
            <p className="text-slate-600 mt-1"><strong>Justification:</strong> {cr.justification}</p>
          </div>
          <div className="bg-slate-50 rounded-lg p-3.5 border border-slate-200">
            <div className="font-semibold text-slate-700 mb-1">Expected Outcome & Files</div>
            <p className="text-slate-600">{cr.expectedOutcome || 'Not specified'}</p>
            {cr.attachments?.length > 0 && (
              <div className="mt-2 space-y-1">
                {cr.attachments.map((att, i) => (
                  <a
                    key={i}
                    href={att.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-indigo-600 hover:underline mr-3"
                  >
                    <Paperclip className="w-3 h-3" /> {att.originalName}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 3-Dimension Impact Analysis Engine Output */}
      <div className="sg-card p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-slate-900">Impact Analysis Engine</h2>
            <p className="text-xs text-slate-500">{ia?.explanation}</p>
          </div>
          <StatusBadge value={cr.impactLevel} />
        </div>

        {ia?.warnings?.length > 0 && (
          <div className="rounded-lg bg-amber-50 border border-amber-200 p-3 space-y-1">
            {ia.warnings.map((w, idx) => (
              <div key={idx} className="text-xs text-amber-900 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2">
              <Clock className="w-4 h-4 text-indigo-600" /> Time & Schedule
            </div>
            <div className="space-y-1.5 text-xs text-slate-600">
              <div className="flex justify-between"><span>Original Effort:</span><strong>{ia?.time?.originalEffort ?? 0}h</strong></div>
              <div className="flex justify-between"><span>New Estimated Effort:</span><strong>{ia?.time?.newEstimatedEffort ?? 0}h</strong></div>
              <div className="flex justify-between"><span>Additional Effort:</span><strong>{ia?.time?.additionalEffort >= 0 ? `+${ia?.time?.additionalEffort}` : ia?.time?.additionalEffort}h</strong></div>
              <div className="flex justify-between"><span>Estimated Delay:</span><strong>{ia?.time?.estimatedDelayDays ?? 0} cal. days</strong></div>
              <div className="flex justify-between"><span>Revised Completion:</span><strong>{formatDate(ia?.time?.revisedCompletionDate)}</strong></div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2">
              <DollarSign className="w-4 h-4 text-emerald-600" /> Cost & Budget
            </div>
            <div className="space-y-1.5 text-xs text-slate-600">
              <div className="flex justify-between"><span>Current Project Budget:</span><strong>{formatCurrency(ia?.cost?.originalBudget)}</strong></div>
              <div className="flex justify-between"><span>Hourly Dev Rate:</span><strong>${ia?.cost?.hourlyRate || 85}/hr</strong></div>
              <div className="flex justify-between"><span>Additional Est. Cost:</span><strong>{formatCurrency(ia?.cost?.additionalEstimatedCost)}</strong></div>
              <div className="flex justify-between border-t border-slate-100 pt-1.5">
                <span>Revised Budget:</span>
                <strong className="text-slate-900">{formatCurrency(ia?.cost?.revisedEstimatedBudget)}</strong>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 mb-2">
              <Users className="w-4 h-4 text-amber-600" /> Resources & Workload
            </div>
            <div className="space-y-1.5 text-xs text-slate-600">
              <div className="flex justify-between"><span>Active Developers:</span><strong>{ia?.resources?.activeDeveloperCount ?? 0}</strong></div>
              <div className="flex justify-between"><span>Team Capacity / wk:</span><strong>{ia?.resources?.availableCapacityHoursPerWeek ?? 0}h</strong></div>
              <div className="flex justify-between"><span>Open Task Backlog:</span><strong>{ia?.resources?.existingOpenTaskHours ?? 0}h</strong></div>
              <div className="flex justify-between"><span>Extra Devs Suggested:</span><strong>{ia?.resources?.additionalDevelopersRecommended ?? 0}</strong></div>
              <div className="flex justify-between"><span>Affected Modules:</span><strong>{(ia?.resources?.affectedModules || []).join(', ') || '—'}</strong></div>
            </div>
          </div>
        </div>
      </div>

      {/* Developer Technical Estimate + PM Decision Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Developer Technical Estimate */}
        <div className="sg-card p-6">
          <h2 className="text-sm font-semibold text-slate-900 mb-1">Developer Technical Effort Estimate</h2>
          <p className="text-xs text-slate-500 mb-4">
            {cr.developerEstimateBy
              ? `Last estimated by ${cr.developerEstimateBy.name} on ${formatDateTime(cr.estimatedByDevAt)}`
              : 'No developer estimate submitted yet.'}
          </p>

          {!isFinal && isDeveloperOrPM ? (
            <form onSubmit={handleDeveloperEstimate} className="space-y-3">
              <div>
                <label className="sg-label">Total New Estimated Effort (hours)</label>
                <input
                  type="number"
                  min={0}
                  required
                  value={devEffort}
                  onChange={(e) => setDevEffort(e.target.value)}
                  className="sg-input"
                />
                <p className="text-[11px] text-slate-500 mt-1">
                  Baseline/existing effort for target: {cr.originalEstimatedEffort} hrs. Additional effort = New − Existing.
                </p>
              </div>
              <div>
                <label className="sg-label">Technical Implementation Notes</label>
                <textarea
                  rows={3}
                  value={devNotes}
                  onChange={(e) => setDevNotes(e.target.value)}
                  placeholder="Dependencies, migration risks, or testing scope..."
                  className="sg-input"
                />
              </div>
              <button type="submit" disabled={busy} className="sg-btn-primary">
                Save Estimate & Run Impact Analysis
              </button>
            </form>
          ) : (
            <div className="text-xs text-slate-700 bg-slate-50 rounded-lg p-3 border border-slate-200">
              <div><strong>Estimated Effort:</strong> {cr.estimatedEffort} hrs</div>
              <div className="mt-1"><strong>Notes:</strong> {cr.developerEstimateNotes || 'None'}</div>
            </div>
          )}
        </div>

        {/* PM Approval / Rejection */}
        <div className="sg-card p-6">
          <h2 className="text-sm font-semibold text-slate-900 mb-1">Governance Decision</h2>
          <p className="text-xs text-slate-500 mb-4">
            Only the Project Manager or Admin can approve or reject scope changes.
          </p>

          {isFinal ? (
            <div
              className={`rounded-lg p-4 border text-xs ${
                cr.status === 'Rejected'
                  ? 'bg-red-50 border-red-200 text-red-900'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-900'
              }`}
            >
              <div className="font-bold flex items-center gap-1.5">
                {cr.status === 'Rejected' ? <XCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
                Decision: {cr.status}
              </div>
              <div className="mt-1">
                Reviewed by <strong>{cr.reviewedBy?.name || 'Manager'}</strong> on {formatDateTime(cr.reviewedAt)}
              </div>
              <div className="mt-2"><strong>Review Notes:</strong> {cr.reviewNotes || '—'}</div>
            </div>
          ) : isManagerOrAdmin ? (
            <div className="space-y-3">
              <div>
                <label className="sg-label">Manager Review Notes</label>
                <textarea
                  rows={3}
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Document rationale for approval or rejection..."
                  className="sg-input"
                />
              </div>
              <div className="flex flex-wrap gap-3">
                <button type="button" onClick={handleApprove} disabled={busy} className="sg-btn-primary bg-emerald-600 hover:bg-emerald-700">
                  <CheckCircle2 className="w-4 h-4" /> Approve Change
                </button>
                <button type="button" onClick={handleReject} disabled={busy} className="sg-btn-danger">
                  <XCircle className="w-4 h-4" /> Reject Change
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-lg bg-slate-50 border border-slate-200 p-4 text-xs text-slate-600">
              Awaiting formal review and decision by the Project Manager.
            </div>
          )}
        </div>
      </div>

      {/* Change Request Comments */}
      <div className="sg-card p-6">
        <h2 className="text-sm font-semibold text-slate-900 mb-3">Change Request Discussion ({cr.comments?.length || 0})</h2>
        <div className="space-y-3 mb-4">
          {(cr.comments || []).length === 0 ? (
            <p className="text-xs text-slate-500">No comments yet on this change request.</p>
          ) : (
            cr.comments.map((c) => (
              <div key={c._id} className="rounded-lg bg-slate-50 border border-slate-200 p-3 text-xs">
                <div className="flex justify-between">
                  <span className="font-semibold text-slate-900">{c.userId?.name} ({c.userId?.role})</span>
                  <span className="text-slate-400">{formatDateTime(c.createdAt)}</span>
                </div>
                <p className="text-slate-700 mt-1">{c.message}</p>
              </div>
            ))
          )}
        </div>
        <form onSubmit={handleAddComment} className="flex gap-2">
          <input
            type="text"
            value={commentText}
            onChange={(e) => setCommentText(e.target.value)}
            placeholder="Add technical feedback or stakeholder clarification..."
            className="sg-input flex-1"
          />
          <button type="submit" className="sg-btn-primary px-4">
            <Send className="w-4 h-4" />
          </button>
        </form>
      </div>
    </div>
  );
}
