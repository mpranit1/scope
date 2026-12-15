import { useEffect, useState, useCallback } from 'react';
import { Settings, CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../services/api';
import LoadingState from '../components/LoadingState';
import StatusBadge from '../components/StatusBadge';
import { getErrorMessage } from '../utils/formatters';

export default function AdminSettingsPage() {
  const [users, setUsers] = useState([]);
  const [settings, setSettings] = useState(null);
  const [systemStats, setSystemStats] = useState(null);
  const [aiConfig, setAiConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const loadAdmin = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [setRes, usrRes] = await Promise.all([api.get('/admin/settings'), api.get('/users')]);
      setSettings(setRes.data.data.settings);
      setSystemStats(setRes.data.data.systemStats);
      setAiConfig(setRes.data.data.aiConfig);
      setUsers(usrRes.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAdmin();
  }, [loadAdmin]);

  const handleSaveSettings = async (e) => {
    e.preventDefault();
    setSaving(true);
    setMsg('');
    setError('');
    try {
      await api.put('/admin/settings', {
        defaultHourlyRate: Number(settings.defaultHourlyRate),
        highScopeCreepThresholdPct: Number(settings.highScopeCreepThresholdPct),
        allowSelfRegistration: settings.allowSelfRegistration,
        organizationName: settings.organizationName
      });
      setMsg('System governance settings updated.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUserChange = async (userId, patch) => {
    setMsg('');
    setError('');
    try {
      await api.put(`/users/${userId}`, patch);
      setMsg('User permissions updated.');
      loadAdmin();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  if (loading) return <LoadingState label="Loading admin console..." />;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">Admin Settings & User Governance</h1>
        <p className="text-sm text-slate-500">
          Configure global cost rates, scope creep alert thresholds, user roles, and account status
        </p>
      </div>

      {msg && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {msg}
        </div>
      )}
      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-2.5 text-xs text-red-700 flex items-center gap-2">
          <AlertCircle className="w-4 h-4" /> {error}
        </div>
      )}

      {/* System Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
        <div className="sg-card p-4">
          <div className="text-xs text-slate-500">Total Users</div>
          <div className="text-2xl font-bold text-slate-900">{systemStats?.userCount || 0}</div>
        </div>
        <div className="sg-card p-4">
          <div className="text-xs text-slate-500">Total Projects</div>
          <div className="text-2xl font-bold text-slate-900">{systemStats?.projectCount || 0}</div>
        </div>
        <div className="sg-card p-4">
          <div className="text-xs text-slate-500">Audit Events Logged</div>
          <div className="text-2xl font-bold text-slate-900">{systemStats?.auditCount || 0}</div>
        </div>
        <div className="sg-card p-4">
          <div className="text-xs text-slate-500">Requirement Analyzer Mode</div>
          <div className="text-sm font-bold text-indigo-700 mt-1">
            {aiConfig?.externalConfigured ? `External AI (${aiConfig.provider})` : 'Rule-Based Fallback'}
          </div>
        </div>
      </div>

      {/* Global Settings Form */}
      {settings && (
        <div className="sg-card p-6">
          <h2 className="text-sm font-semibold text-slate-900 flex items-center gap-2 mb-4">
            <Settings className="w-4 h-4 text-indigo-600" /> Global Calculation & Governance Rules
          </h2>
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="sg-label">Organization Name</label>
                <input
                  type="text"
                  value={settings.organizationName || ''}
                  onChange={(e) => setSettings({ ...settings, organizationName: e.target.value })}
                  className="sg-input"
                />
              </div>
              <div>
                <label className="sg-label">Default Hourly Dev Rate ($)</label>
                <input
                  type="number"
                  min={1}
                  value={settings.defaultHourlyRate}
                  onChange={(e) => setSettings({ ...settings, defaultHourlyRate: e.target.value })}
                  className="sg-input"
                />
              </div>
              <div>
                <label className="sg-label">High Scope Creep Alert (%)</label>
                <input
                  type="number"
                  min={1}
                  max={500}
                  value={settings.highScopeCreepThresholdPct}
                  onChange={(e) => setSettings({ ...settings, highScopeCreepThresholdPct: e.target.value })}
                  className="sg-input"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.allowSelfRegistration}
                onChange={(e) => setSettings({ ...settings, allowSelfRegistration: e.target.checked })}
                className="rounded border-slate-300 text-indigo-600"
              />
              Allow self-registration on the public signup page
            </label>

            <div>
              <button type="submit" disabled={saving} className="sg-btn-primary">
                {saving ? 'Saving...' : 'Save Settings'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Users Table */}
      <div className="sg-card overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200">
          <h2 className="text-sm font-semibold text-slate-900">User Accounts & Role Management</h2>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Role</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Toggle Active</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {users.map((u) => (
                <tr key={u._id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 font-semibold text-slate-900">{u.name}</td>
                  <td className="px-4 py-3 text-slate-600">{u.email}</td>
                  <td className="px-4 py-3">
                    <select
                      value={u.role}
                      onChange={(e) => handleUserChange(u._id, { role: e.target.value })}
                      className="border border-slate-300 rounded px-2 py-1 text-xs bg-white"
                    >
                      {['Admin', 'Project Manager', 'Developer', 'Client'].map((r) => (
                        <option key={r} value={r}>{r}</option>
                      ))}
                    </select>
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge value={u.isActive ? 'Active' : 'Inactive'} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => handleUserChange(u._id, { isActive: !u.isActive })}
                      className={`text-xs font-medium ${u.isActive ? 'text-red-600' : 'text-emerald-600'} hover:underline`}
                    >
                      {u.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
