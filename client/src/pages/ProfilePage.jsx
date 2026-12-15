import { useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import StatusBadge from '../components/StatusBadge';
import { formatDate, getErrorMessage } from '../utils/formatters';

export default function ProfilePage() {
  const { user, refreshProfile } = useAuth();
  const [form, setForm] = useState({
    name: user?.name || '',
    jobTitle: user?.jobTitle || '',
    weeklyCapacityHours: user?.weeklyCapacityHours || 40,
    currentPassword: '',
    newPassword: ''
  });
  const [saving, setSaving] = useState(false);
  const [success, setSuccess] = useState('');
  const [error, setError] = useState('');

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSuccess('');
    setError('');
    try {
      const payload = {
        name: form.name,
        jobTitle: form.jobTitle,
        weeklyCapacityHours: Number(form.weeklyCapacityHours)
      };
      if (form.newPassword) {
        payload.currentPassword = form.currentPassword;
        payload.newPassword = form.newPassword;
      }
      await api.put('/auth/profile', payload);
      await refreshProfile();
      setForm((prev) => ({ ...prev, currentPassword: '', newPassword: '' }));
      setSuccess('Profile updated successfully.');
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-bold text-slate-900">User Profile</h1>
        <p className="text-sm text-slate-500">Manage your account details, weekly capacity, and password</p>
      </div>

      <div className="sg-card p-6 flex items-center gap-4">
        <div className="w-14 h-14 rounded-full bg-indigo-600 text-white text-xl font-bold flex items-center justify-center">
          {user?.name?.charAt(0)?.toUpperCase() || 'U'}
        </div>
        <div>
          <div className="text-base font-bold text-slate-900">{user?.name}</div>
          <div className="text-xs text-slate-500">{user?.email}</div>
          <div className="mt-1.5 flex items-center gap-2">
            <StatusBadge value={user?.role} />
            <span className="text-xs text-slate-400">Member since {formatDate(user?.createdAt)}</span>
          </div>
        </div>
      </div>

      <div className="sg-card p-6">
        {success && (
          <div className="mb-4 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4" /> {success}
          </div>
        )}
        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-center gap-2">
            <AlertCircle className="w-4 h-4" /> {error}
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="sg-label">Full Name</label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="sg-input"
              />
            </div>
            <div>
              <label className="sg-label">Job Title</label>
              <input
                type="text"
                value={form.jobTitle}
                onChange={(e) => setForm({ ...form, jobTitle: e.target.value })}
                className="sg-input"
              />
            </div>
          </div>

          <div>
            <label className="sg-label">Weekly Capacity (hours/week for workload modeling)</label>
            <input
              type="number"
              min={1}
              max={80}
              value={form.weeklyCapacityHours}
              onChange={(e) => setForm({ ...form, weeklyCapacityHours: e.target.value })}
              className="sg-input sm:w-48"
            />
          </div>

          <div className="pt-4 border-t border-slate-200">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-600 mb-3">
              Change Password (optional)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="sg-label">Current Password</label>
                <input
                  type="password"
                  value={form.currentPassword}
                  onChange={(e) => setForm({ ...form, currentPassword: e.target.value })}
                  className="sg-input"
                />
              </div>
              <div>
                <label className="sg-label">New Password</label>
                <input
                  type="password"
                  minLength={6}
                  value={form.newPassword}
                  onChange={(e) => setForm({ ...form, newPassword: e.target.value })}
                  className="sg-input"
                />
              </div>
            </div>
          </div>

          <button type="submit" disabled={saving} className="sg-btn-primary">
            {saving ? 'Saving...' : 'Save Profile'}
          </button>
        </form>
      </div>
    </div>
  );
}
