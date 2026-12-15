import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, ExternalLink } from 'lucide-react';
import { useNotifications } from '../context/NotificationContext';
import EmptyState from '../components/EmptyState';
import { formatDateTime } from '../utils/formatters';

export default function NotificationsPage() {
  const { notifications, unreadCount, markAsRead, markAllAsRead } = useNotifications();
  const [unreadOnly, setUnreadOnly] = useState(false);

  const displayed = unreadOnly ? notifications.filter((n) => !n.isRead) : notifications;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Notifications Center</h1>
          <p className="text-sm text-slate-500">
            Real-time alerts for change requests, effort estimates, approvals, task blockers, and high scope creep
          </p>
        </div>
        <div className="flex items-center gap-3">
          <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={unreadOnly}
              onChange={(e) => setUnreadOnly(e.target.checked)}
              className="rounded border-slate-300 text-indigo-600"
            />
            Unread only ({unreadCount})
          </label>
          {unreadCount > 0 && (
            <button type="button" onClick={markAllAsRead} className="sg-btn-secondary">
              <CheckCheck className="w-4 h-4" /> Mark All Read
            </button>
          )}
        </div>
      </div>

      {displayed.length === 0 ? (
        <EmptyState
          icon={Bell}
          title="You are all caught up"
          description="New scope change, assignment, and risk notifications will appear here in real time."
        />
      ) : (
        <div className="sg-card divide-y divide-slate-100">
          {displayed.map((n) => (
            <div
              key={n._id}
              className={`p-4 flex flex-wrap items-center justify-between gap-3 ${
                !n.isRead ? 'bg-indigo-50/40' : ''
              }`}
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  {!n.isRead && <span className="w-2 h-2 rounded-full bg-indigo-600" />}
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                    {n.type.replace(/_/g, ' ')}
                  </span>
                  <span className="text-[11px] text-slate-400">• {formatDateTime(n.createdAt)}</span>
                </div>
                <p className="text-sm text-slate-900">{n.message}</p>
              </div>

              <div className="flex items-center gap-3">
                {(n.projectId?._id || n.projectId) && (
                  <Link
                    to={`/projects/${n.projectId?._id || n.projectId}`}
                    className="text-xs font-medium text-indigo-600 hover:underline inline-flex items-center gap-1"
                  >
                    Open Project <ExternalLink className="w-3.5 h-3.5" />
                  </Link>
                )}
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => markAsRead(n._id)}
                    className="text-xs font-medium text-slate-600 hover:text-slate-900"
                  >
                    Mark read
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
