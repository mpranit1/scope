import { useEffect, useState, useCallback } from 'react';
import { FileSpreadsheet, Download, FileText } from 'lucide-react';
import api from '../services/api';
import LoadingState from '../components/LoadingState';
import { getErrorMessage } from '../utils/formatters';

const REPORT_TYPES = [
  { id: 'summary', label: 'Project Summary Report' },
  { id: 'scope', label: 'Original vs Current Scope Report' },
  { id: 'changes', label: 'Change Request Report' },
  { id: 'scope-creep', label: 'Scope Creep Analysis Report' },
  { id: 'budget-impact', label: 'Budget Impact Report' },
  { id: 'requirement-history', label: 'Requirement Change History Report' },
  { id: 'progress', label: 'Project Progress Report' }
];

export default function ReportsPage() {
  const [projects, setProjects] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [reportType, setReportType] = useState('summary');
  const [preview, setPreview] = useState(null);
  const [loading, setLoading] = useState(true);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/projects')
      .then((res) => {
        const list = res.data.data || [];
        setProjects(list);
        if (list.length > 0) setSelectedProjectId(list[0]._id);
      })
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  const loadPreview = useCallback(async () => {
    if (!selectedProjectId) return;
    setPreviewLoading(true);
    setError('');
    try {
      const { data } = await api.get(`/projects/${selectedProjectId}/reports/${reportType}`);
      setPreview(data.data);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setPreviewLoading(false);
    }
  }, [selectedProjectId, reportType]);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  const handleDownload = async (format) => {
    if (!selectedProjectId) return;
    setDownloading(format);
    setError('');
    try {
      const response = await api.get(
        `/projects/${selectedProjectId}/reports/${reportType}?format=${format}`,
        { responseType: 'blob' }
      );
      const blob = new Blob([response.data], {
        type: format === 'pdf' ? 'application/pdf' : 'text/csv;charset=utf-8'
      });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `scopeguard-${reportType}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(getErrorMessage(err, `Failed to export ${format.toUpperCase()} report.`));
    } finally {
      setDownloading('');
    }
  };

  if (loading) return <LoadingState label="Loading report generator..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Reports & Documentation</h1>
          <p className="text-sm text-slate-500">
            Generate live audit-ready scope, budget, change, and progress reports in PDF and CSV formats
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => handleDownload('csv')}
            disabled={!selectedProjectId || downloading === 'csv'}
            className="sg-btn-secondary"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
            {downloading === 'csv' ? 'Exporting CSV...' : 'Download CSV'}
          </button>
          <button
            type="button"
            onClick={() => handleDownload('pdf')}
            disabled={!selectedProjectId || downloading === 'pdf'}
            className="sg-btn-primary"
          >
            <Download className="w-4 h-4" />
            {downloading === 'pdf' ? 'Generating PDF...' : 'Download PDF'}
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="sg-card p-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label className="sg-label">Select Project</label>
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="sg-input"
          >
            {projects.map((p) => (
              <option key={p._id} value={p._id}>{p.code} — {p.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="sg-label">Report Template</label>
          <select
            value={reportType}
            onChange={(e) => setReportType(e.target.value)}
            className="sg-input"
          >
            {REPORT_TYPES.map((rt) => (
              <option key={rt.id} value={rt.id}>{rt.label}</option>
            ))}
          </select>
        </div>
      </div>

      {error && <div className="sg-card p-4 bg-red-50 border-red-200 text-xs text-red-700">{error}</div>}

      {previewLoading ? (
        <LoadingState label="Building report preview..." />
      ) : preview ? (
        <div className="sg-card overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4 text-indigo-600" />
              <h2 className="text-sm font-bold text-slate-900">{preview.reportTitle}</h2>
            </div>
            <span className="text-xs text-slate-500">
              {preview.rows?.length || 0} row(s)
            </span>
          </div>

          <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-3 border-b border-slate-200 text-xs">
            {Object.entries(preview.projectMeta || {}).map(([k, v]) => (
              <div key={k}>
                <span className="text-slate-500 block">{k}</span>
                <strong className="text-slate-900">{String(v)}</strong>
              </div>
            ))}
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                <tr>
                  {(preview.columns || []).map((col) => (
                    <th key={col.key} className="px-4 py-3">{col.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {(preview.rows || []).length === 0 ? (
                  <tr>
                    <td colSpan={preview.columns?.length || 1} className="px-4 py-8 text-center text-slate-500">
                      No records for this report.
                    </td>
                  </tr>
                ) : (
                  preview.rows.map((row, idx) => (
                    <tr key={idx} className="hover:bg-slate-50">
                      {preview.columns.map((col) => (
                        <td key={col.key} className="px-4 py-3 text-slate-800">
                          {String(row[col.key] ?? '—')}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : null}
    </div>
  );
}
