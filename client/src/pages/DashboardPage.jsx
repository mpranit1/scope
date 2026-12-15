import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FolderKanban,
  FileText,
  GitPullRequest,
  TrendingUp,
  DollarSign,
  Clock,
  AlertTriangle,
  ArrowRight
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
  Legend
} from 'recharts';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingState from '../components/LoadingState';
import StatusBadge from '../components/StatusBadge';
import { formatCurrency, formatDateTime, getErrorMessage } from '../utils/formatters';

const PIE_COLORS = ['#10B981', '#EF4444', '#F59E0B'];

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    api
      .get('/dashboard/summary')
      .then((res) => {
        if (active) setData(res.data.data);
      })
      .catch((err) => {
        if (active) setError(getErrorMessage(err));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  if (loading) return <LoadingState label="Loading live dashboard metrics..." />;

  if (error) {
    return (
      <div className="sg-card p-6 border-red-200 bg-red-50 text-sm text-red-700">
        {error}
      </div>
    );
  }

  const { kpis, charts, recentChangeRequests, recentAudit } = data;

  const statCards = [
    {
      label: 'Projects (Active / Total)',
      value: `${kpis.activeProjects} / ${kpis.totalProjects}`,
      icon: FolderKanban,
      color: 'text-indigo-600 bg-indigo-50'
    },
    {
      label: 'Total Requirements',
      value: kpis.totalRequirements,
      icon: FileText,
      color: 'text-sky-600 bg-sky-50'
    },
    {
      label: 'Change Requests (Pending)',
      value: `${kpis.totalChangeRequests} (${kpis.pendingChanges} pending)`,
      icon: GitPullRequest,
      color: 'text-amber-600 bg-amber-50'
    },
    {
      label: 'Avg Scope Growth',
      value: kpis.avgScopeGrowthPct !== null ? `${kpis.avgScopeGrowthPct}%` : 'N/A',
      icon: TrendingUp,
      color:
        kpis.avgScopeGrowthPct !== null && kpis.avgScopeGrowthPct >= 25
          ? 'text-red-600 bg-red-50'
          : 'text-emerald-600 bg-emerald-50'
    },
    {
      label: 'Approved Added Cost',
      value: formatCurrency(kpis.estimatedAdditionalCost),
      icon: DollarSign,
      color: 'text-emerald-600 bg-emerald-50'
    },
    {
      label: 'Deadline Deviation',
      value: `${kpis.totalDeadlineDeviationDays} day(s)`,
      icon: Clock,
      color: kpis.totalDeadlineDeviationDays > 0 ? 'text-amber-600 bg-amber-50' : 'text-slate-600 bg-slate-100'
    }
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Welcome back, {user?.name}</h1>
          <p className="text-sm text-slate-500">
            Role: <span className="font-medium text-slate-700">{user?.role}</span> — Live scope health and change governance overview
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(user?.role === 'Admin' || user?.role === 'Project Manager') && (
            <Link to="/projects" className="sg-btn-primary">
              Manage Projects
            </Link>
          )}
          <Link to="/change-requests" className="sg-btn-secondary">
            View Change Requests
          </Link>
        </div>
      </div>

      {kpis.blockedTasks > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-sm text-amber-900">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>{kpis.blockedTasks}</strong> task(s) are currently marked <strong>Blocked</strong> across your active projects.
            </span>
          </div>
          <Link to="/kanban" className="text-xs font-semibold text-amber-900 underline whitespace-nowrap">
            Open Kanban
          </Link>
        </div>
      )}

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="sg-card p-5 flex items-center justify-between">
              <div>
                <div className="text-xs font-medium text-slate-500">{card.label}</div>
                <div className="text-2xl font-bold text-slate-900 mt-1">{card.value}</div>
              </div>
              <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${card.color}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="sg-card p-5 lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Baseline vs Current Approved Effort (hrs)</h2>
              <p className="text-xs text-slate-500">Actual locked baseline vs approved scope (pending/rejected excluded)</p>
            </div>
            <Link to="/scope-creep" className="text-xs font-medium text-indigo-600 hover:text-indigo-800">
              Scope Monitor →
            </Link>
          </div>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.projectScopeComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="baselineEffort" name="Baseline Effort (hrs)" fill="#1E293B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="currentApprovedEffort" name="Current Approved (hrs)" fill="#4F46E5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="sg-card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Change Request Outcomes</h2>
          <p className="text-xs text-slate-500 mb-3">Approved vs Rejected vs Pending</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.approvalDistribution}
                  dataKey="value"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={3}
                >
                  {charts.approvalDistribution.map((entry, idx) => (
                    <Cell key={entry.name} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Bottom Tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="sg-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Change Requests</h2>
            <Link to="/change-requests" className="text-xs font-medium text-indigo-600 inline-flex items-center gap-1">
              All requests <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {recentChangeRequests.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">No change requests yet.</div>
            ) : (
              recentChangeRequests.map((cr) => (
                <Link
                  key={cr._id}
                  to={`/change-requests/${cr._id}`}
                  className="px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50 transition-colors"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-slate-900 truncate">
                      {cr.changeCode}: {cr.title}
                    </div>
                    <div className="text-[11px] text-slate-500 mt-0.5">
                      {cr.projectId?.name} • {cr.changeType} • {cr.additionalEffort >= 0 ? `+${cr.additionalEffort}` : cr.additionalEffort} hrs
                    </div>
                  </div>
                  <StatusBadge value={cr.status} />
                </Link>
              ))
            )}
          </div>
        </div>

        <div className="sg-card overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-900">Recent Audit Trail</h2>
            <Link to="/audit-history" className="text-xs font-medium text-indigo-600 inline-flex items-center gap-1">
              Full timeline <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {recentAudit.length === 0 ? (
              <div className="p-6 text-xs text-slate-500 text-center">No audit events recorded yet.</div>
            ) : (
              recentAudit.slice(0, 6).map((log) => (
                <div key={log._id} className="px-5 py-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-800">{log.action}</span>
                    <span className="text-[11px] text-slate-400">{formatDateTime(log.timestamp)}</span>
                  </div>
                  <p className="text-slate-600 mt-0.5 truncate">{log.details}</p>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
