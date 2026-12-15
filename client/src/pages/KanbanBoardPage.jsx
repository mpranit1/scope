import { useEffect, useState, useCallback } from 'react';
import { DndContext, useDraggable, useDroppable, PointerSensor, useSensor, useSensors } from '@dnd-kit/core';
import { GripVertical, AlertTriangle, Clock } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import LoadingState from '../components/LoadingState';
import StatusBadge from '../components/StatusBadge';
import { getErrorMessage } from '../utils/formatters';

const COLUMNS = ['To Do', 'In Progress', 'In Review', 'Completed', 'Blocked'];

function TaskCard({ task, canDrag, onQuickStatus }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: task._id,
    disabled: !canDrag
  });

  const style = transform
    ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`, zIndex: 50 }
    : undefined;

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={`bg-white rounded-lg border p-3 shadow-xs space-y-2 ${
        isDragging ? 'opacity-80 border-indigo-500 shadow-lg' : 'border-slate-200'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-[10px] font-bold text-indigo-600 uppercase">
          {task.projectId?.code} {task.requirementId ? `• ${task.requirementId.requirementCode}` : ''}
        </span>
        {canDrag && (
          <button
            type="button"
            {...listeners}
            {...attributes}
            className="text-slate-400 hover:text-slate-600 cursor-grab active:cursor-grabbing"
            title="Drag card"
          >
            <GripVertical className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="text-xs font-semibold text-slate-900 leading-snug">{task.title}</div>

      {task.status === 'Blocked' && task.blockerReason && (
        <div className="text-[11px] bg-red-50 text-red-700 border border-red-200 rounded px-2 py-1 flex items-start gap-1">
          <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
          <span>{task.blockerReason}</span>
        </div>
      )}

      <div className="flex items-center justify-between pt-1">
        <StatusBadge value={task.priority} />
        <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
          <Clock className="w-3 h-3" /> {task.actualEffort || 0}/{task.estimatedEffort || 0}h
        </span>
      </div>

      <div className="pt-1 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
        <span className="truncate">{task.assignedTo?.name || 'Unassigned'}</span>
        {canDrag && (
          <select
            value={task.status}
            onChange={(e) => onQuickStatus(task._id, e.target.value)}
            className="text-[11px] border border-slate-200 rounded px-1 py-0.5 bg-slate-50"
            aria-label={`Change status for ${task.title}`}
          >
            {COLUMNS.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        )}
      </div>
    </div>
  );
}

function KanbanColumn({ status, tasks, canDrag, onQuickStatus }) {
  const { isOver, setNodeRef } = useDroppable({ id: status });

  const headerDot = {
    'To Do': 'bg-slate-400',
    'In Progress': 'bg-indigo-500',
    'In Review': 'bg-amber-500',
    Completed: 'bg-emerald-500',
    Blocked: 'bg-red-500'
  }[status];

  return (
    <div
      ref={setNodeRef}
      className={`rounded-xl border p-3 min-h-[420px] flex flex-col transition-colors ${
        isOver ? 'bg-indigo-50/60 border-indigo-300' : 'bg-slate-100/80 border-slate-200'
      }`}
    >
      <div className="flex items-center justify-between mb-3 px-1">
        <div className="flex items-center gap-2">
          <span className={`w-2.5 h-2.5 rounded-full ${headerDot}`} />
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wide">{status}</h3>
        </div>
        <span className="text-xs font-semibold text-slate-500 bg-white px-2 py-0.5 rounded-full border border-slate-200">
          {tasks.length}
        </span>
      </div>

      <div className="space-y-2.5 flex-1">
        {tasks.map((t) => (
          <TaskCard key={t._id} task={t} canDrag={canDrag} onQuickStatus={onQuickStatus} />
        ))}
      </div>
    </div>
  );
}

export default function KanbanBoardPage() {
  const { user } = useAuth();
  const [tasks, setTasks] = useState([]);
  const [projects, setProjects] = useState([]);
  const [projectFilter, setProjectFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }));
  const canDrag = user?.role !== 'Client';

  const loadBoard = useCallback(async () => {
    setLoading(true);
    try {
      const params = projectFilter ? { projectId: projectFilter } : {};
      const [taskRes, projRes] = await Promise.all([api.get('/tasks', { params }), api.get('/projects')]);
      setTasks(taskRes.data.data || []);
      setProjects(projRes.data.data || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [projectFilter]);

  useEffect(() => {
    loadBoard();
  }, [loadBoard]);

  const moveTaskStatus = async (taskId, newStatus) => {
    const existing = tasks.find((t) => t._id === taskId);
    if (!existing || existing.status === newStatus) return;

    // Optimistic UI update, reverted on error
    setTasks((prev) => prev.map((t) => (t._id === taskId ? { ...t, status: newStatus } : t)));
    try {
      await api.put(`/tasks/${taskId}`, { status: newStatus });
    } catch (err) {
      setError(getErrorMessage(err));
      loadBoard();
    }
  };

  const handleDragEnd = (event) => {
    const { active, over } = event;
    if (!over) return;
    if (COLUMNS.includes(over.id)) {
      moveTaskStatus(active.id, over.id);
    }
  };

  if (loading) return <LoadingState label="Loading Kanban board..." />;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Kanban Board</h1>
          <p className="text-sm text-slate-500">
            {canDrag
              ? 'Drag and drop task cards across columns to persist live status transitions'
              : 'Read-only sprint execution board'}
          </p>
        </div>
        <select
          value={projectFilter}
          onChange={(e) => setProjectFilter(e.target.value)}
          className="sg-input w-full sm:w-64"
        >
          <option value="">All Projects</option>
          {projects.map((p) => (
            <option key={p._id} value={p._id}>{p.name}</option>
          ))}
        </select>
      </div>

      {error && <div className="sg-card p-3 bg-red-50 border-red-200 text-xs text-red-700">{error}</div>}

      <DndContext sensors={sensors} onDragEnd={handleDragEnd}>
        <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-5 gap-4">
          {COLUMNS.map((status) => (
            <KanbanColumn
              key={status}
              status={status}
              tasks={tasks.filter((t) => t.status === status)}
              canDrag={canDrag}
              onQuickStatus={moveTaskStatus}
            />
          ))}
        </div>
      </DndContext>
    </div>
  );
}
