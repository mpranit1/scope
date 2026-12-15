import { useEffect, useState, useCallback } from 'react';
import { Users, UserPlus, CheckCircle2 } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingState from '../components/LoadingState';
import StatusBadge from '../components/StatusBadge';
import { getErrorMessage } from '../utils/formatters';

export default function TeamManagementPage() {
  const { user } = useAuth();
  const [projects, setProjects] = useState([]);
  const [allUsers, setAllUsers] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [userToAdd, setUserToAdd] = useState('');
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [projRes, userRes, taskRes] = await Promise.all([
        api.get('/projects'),
        api.get('/users'),
        api.get('/tasks')
      ]);
      const projList = projRes.data.data || [];
      setProjects(projList);
      setAllUsers(userRes.data.data || []);
      setTasks(taskRes.data.data || []);
      if (projList.length > 0 && !selectedProjectId) {
        setSelectedProjectId(projList[0]._id);
      }
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [selectedProjectId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  if (loading) return <LoadingState label="Loading project team and workload..." />;

  const activeProject = projects.find((p) => p._id === selectedProjectId) || projects[0];
  const isManagerOrAdmin =
    user?.role === 'Admin' ||
    (user?.role === 'Project Manager' && String(activeProject?.managerId?._id) === String(user?._id));

  const currentMemberIds = new Set((activeProject?.teamMembers || []).map((m) => String(m._id || m)));
  const availableToAdd = allUsers.filter((u) => !currentMemberIds.has(String(u._id)));

  const handleAddMember = async () => {
    if (!userToAdd || !activeProject) return;
    setError('');
    setMessage('');
    try {
      const updatedIds = [...currentMemberIds, userToAdd];
      await api.put(`/projects/${activeProject._id}`, { teamMembers: updatedIds });
      setUserToAdd('');
      setMessage('Team member assigned to project.');
      loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  const handleRemoveMember = async (memberId) => {
    if (!activeProject) return;
    setError('');
    try {
      const updatedIds = [...currentMemberIds].filter((id) => id !== String(memberId));
      await api.put(`/projects/${activeProject._id}`, { teamMembers: updatedIds });
      setMessage('Project team updated.');
      loadData();
    } catch (err) {
      setError(getErrorMessage(err));
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Team Management & Workload</h1>
          <p className="text-sm text-slate-500">
            Review project team assignments, open task hours, and weekly capacity utilization
          </p>
        </div>
        {projects.length > 0 && (
          <select
            value={selectedProjectId}
            onChange={(e) => setSelectedProjectId(e.target.value)}
            className="sg-input w-full sm:w-72"
          >
            {projects.map((p) => (
              <option key={p._id} value={p._id}>{p.code} — {p.name}</option>
            ))}
          </select>
        )}
      </div>

      {message && (
        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4" /> {message}
        </div>
      )}
      {error && <div className="sg-card p-3 bg-red-50 border-red-200 text-xs text-red-700">{error}</div>}

      {activeProject && (
        <>
          {isManagerOrAdmin && (
            <div className="sg-card p-4 flex flex-wrap items-center gap-3">
              <Users className="w-4 h-4 text-indigo-600" />
              <span className="text-xs font-semibold text-slate-700">Add Member to {activeProject.name}:</span>
              <select
                value={userToAdd}
                onChange={(e) => setUserToAdd(e.target.value)}
                className="sg-input flex-1 min-w-[200px]"
              >
                <option value="">Select user...</option>
                {availableToAdd.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.name} — {u.role} ({u.email})
                  </option>
                ))}
              </select>
              <button type="button" onClick={handleAddMember} disabled={!userToAdd} className="sg-btn-primary">
                <UserPlus className="w-4 h-4" /> Assign to Team
              </button>
            </div>
          )}

          <div className="sg-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 border-b border-slate-200 text-slate-600">
                  <tr>
                    <th className="px-4 py-3">Member</th>
                    <th className="px-4 py-3">Role</th>
                    <th className="px-4 py-3">Job Title</th>
                    <th className="px-4 py-3">Weekly Capacity</th>
                    <th className="px-4 py-3">Open Tasks (Project)</th>
                    <th className="px-4 py-3">Open Workload (hrs)</th>
                    {isManagerOrAdmin && <th className="px-4 py-3 text-right">Action</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(activeProject.teamMembers || []).map((member) => {
                    const memberTasks = tasks.filter(
                      (t) =>
                        String(t.projectId?._id || t.projectId) === activeProject._id &&
                        String(t.assignedTo?._id || t.assignedTo) === String(member._id) &&
                        t.status !== 'Completed'
                    );
                    const openHours = memberTasks.reduce(
                      (s, t) => s + Math.max(0, Number(t.estimatedEffort || 0) - Number(t.actualEffort || 0)),
                      0
                    );
                    const isCoreOwner =
                      String(member._id) === String(activeProject.managerId?._id) ||
                      String(member._id) === String(activeProject.clientId?._id);

                    return (
                      <tr key={member._id} className="hover:bg-slate-50">
                        <td className="px-4 py-3">
                          <div className="font-semibold text-slate-900">{member.name}</div>
                          <div className="text-[11px] text-slate-500">{member.email}</div>
                        </td>
                        <td className="px-4 py-3"><StatusBadge value={member.role} /></td>
                        <td className="px-4 py-3 text-slate-600">{member.jobTitle || '—'}</td>
                        <td className="px-4 py-3 font-medium">{member.weeklyCapacityHours || 40} hrs/wk</td>
                        <td className="px-4 py-3">{memberTasks.length}</td>
                        <td className="px-4 py-3 font-semibold">{openHours} hrs</td>
                        {isManagerOrAdmin && (
                          <td className="px-4 py-3 text-right">
                            {isCoreOwner ? (
                              <span className="text-[11px] text-slate-400">Core Owner</span>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleRemoveMember(member._id)}
                                className="text-red-600 hover:underline font-medium"
                              >
                                Remove
                              </button>
                            )}
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
