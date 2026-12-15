import { useEffect, useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend
} from 'recharts';
import api from '../services/api';
import LoadingState from '../components/LoadingState';
import { formatCurrency, getErrorMessage } from '../utils/formatters';

const COLORS = ['#4F46E5', '#10B981', '#F59E0B', '#EF4444', '#0EA5E9'];

export default function AnalyticsPage() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .get('/dashboard/summary')
      .then((res) => setData(res.data.data))
      .catch((err) => setError(getErrorMessage(err)))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState label="Compiling live analytics..." />;
  if (error) return <div className="sg-card p-6 bg-red-50 text-red-700 text-sm">{error}</div>;

  const { kpis, charts } = data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Scope Creep & Delivery Analytics</h1>
        <p className="text-sm text-slate-500">
          Real-time metrics derived from database baselines, approved changes, budgets, and tasks
        </p>
      </div>

      {/* Top Summary Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-3">
        <div className="sg-card p-4">
          <div className="text-[11px] text-slate-500">Projects (Active)</div>
          <div className="text-lg font-bold text-slate-900">{kpis.totalProjects} ({kpis.activeProjects})</div>
        </div>
        <div className="sg-card p-4">
          <div className="text-[11px] text-slate-500">Requirements</div>
          <div className="text-lg font-bold text-slate-900">{kpis.totalRequirements}</div>
        </div>
        <div className="sg-card p-4">
          <div className="text-[11px] text-slate-500">Approved CRs</div>
          <div className="text-lg font-bold text-emerald-700">{kpis.approvedChanges}</div>
        </div>
        <div className="sg-card p-4">
          <div className="text-[11px] text-slate-500">Rejected / Pending</div>
          <div className="text-lg font-bold text-slate-900">{kpis.rejectedChanges} / {kpis.pendingChanges}</div>
        </div>
        <div className="sg-card p-4">
          <div className="text-[11px] text-slate-500">Avg Scope Growth</div>
          <div className="text-lg font-bold text-indigo-700">
            {kpis.avgScopeGrowthPct !== null ? `${kpis.avgScopeGrowthPct}%` : 'N/A'}
          </div>
        </div>
        <div className="sg-card p-4">
          <div className="text-[11px] text-slate-500">Est. Added Cost</div>
          <div className="text-lg font-bold text-slate-900">{formatCurrency(kpis.estimatedAdditionalCost)}</div>
        </div>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 1. Change Requests Over Time */}
        <div className="sg-card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Change Requests Over Time (Actual Counts)</h2>
          <p className="text-xs text-slate-500 mb-4">Monthly submitted, approved, and rejected requests</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={charts.changeRequestsOverTime}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Line type="monotone" dataKey="submitted" name="Submitted" stroke="#4F46E5" strokeWidth={2} />
                <Line type="monotone" dataKey="approved" name="Approved" stroke="#10B981" strokeWidth={2} />
                <Line type="monotone" dataKey="rejected" name="Rejected" stroke="#EF4444" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 2. Original vs Revised Budget */}
        <div className="sg-card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Original vs Revised Budget ($)</h2>
          <p className="text-xs text-slate-500 mb-4">Actual approved budget revisions per project</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.projectScopeComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip formatter={(val) => formatCurrency(val)} />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="originalBudget" name="Original Budget" fill="#1E293B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="currentBudget" name="Current Revised Budget" fill="#10B981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 3. Project Scope Growth % & Completion % */}
        <div className="sg-card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Scope Growth % vs Task Completion %</h2>
          <p className="text-xs text-slate-500 mb-4">Measured scope expansion against delivery completion</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.projectScopeComparison}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} unit="%" />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
                <Bar dataKey="scopeGrowthPercentage" name="Scope Growth %" fill="#F59E0B" radius={[4, 4, 0, 0]} />
                <Bar dataKey="completionPct" name="Task Completion %" fill="#4F46E5" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 4. Requirement Category Distribution */}
        <div className="sg-card p-5">
          <h2 className="text-sm font-semibold text-slate-900">Requirement Category Distribution</h2>
          <p className="text-xs text-slate-500 mb-4">Active requirements grouped by discipline</p>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={charts.requirementCategoryDistribution}
                  dataKey="count"
                  nameKey="category"
                  cx="50%"
                  cy="50%"
                  outerRadius={82}
                  label
                >
                  {charts.requirementCategoryDistribution.map((entry, idx) => (
                    <Cell key={entry.category} fill={COLORS[idx % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: '12px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* 5. Impact Level Distribution */}
        <div className="sg-card p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold text-slate-900">Change Request Impact-Level Distribution</h2>
          <p className="text-xs text-slate-500 mb-4">Classification across Low, Medium, High, and Critical estimates</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.impactLevelDistribution}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="level" tick={{ fontSize: 12 }} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                <Tooltip />
                <Bar dataKey="count" name="Change Requests" fill="#4F46E5" radius={[6, 6, 0, 0]} barSize={56} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
