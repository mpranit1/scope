const STATUS_STYLES = {
  // Project / Requirement / CR / Task statuses
  Approved: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Implemented: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Completed: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Active: 'bg-emerald-50 text-emerald-700 border-emerald-200',

  'In Progress': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Impact Analysis': 'bg-indigo-50 text-indigo-700 border-indigo-200',
  'Under Review': 'bg-amber-50 text-amber-700 border-amber-200',
  'In Review': 'bg-amber-50 text-amber-700 border-amber-200',
  'Pending Approval': 'bg-amber-50 text-amber-700 border-amber-200',
  Submitted: 'bg-sky-50 text-sky-700 border-sky-200',
  Modified: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  Planning: 'bg-slate-100 text-slate-700 border-slate-200',
  Draft: 'bg-slate-100 text-slate-600 border-slate-200',
  'To Do': 'bg-slate-100 text-slate-700 border-slate-200',
  'On Hold': 'bg-amber-50 text-amber-700 border-amber-200',

  Rejected: 'bg-red-50 text-red-700 border-red-200',
  Removed: 'bg-red-50 text-red-700 border-red-200',
  Blocked: 'bg-red-50 text-red-700 border-red-200',
  Cancelled: 'bg-red-50 text-red-700 border-red-200',

  // Priorities / Impact Levels
  Low: 'bg-slate-100 text-slate-700 border-slate-200',
  Medium: 'bg-amber-50 text-amber-700 border-amber-200',
  High: 'bg-orange-50 text-orange-700 border-orange-200',
  Critical: 'bg-red-50 text-red-700 border-red-200'
};

export default function StatusBadge({ value, className = '' }) {
  const style = STATUS_STYLES[value] || 'bg-slate-100 text-slate-700 border-slate-200';
  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border whitespace-nowrap ${style} ${className}`}
    >
      {value || '—'}
    </span>
  );
}
