import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '../../lib/supabaseClient';
import { useHousehold } from '../../context/HouseholdContext';
import { useAuth } from '../../context/AuthContext';
import { todayKey } from '../calendar/calendarUtils';

// Household Tasks — a shared to-do/assignment board backed by the
// `tasks` table (0008_tasks.sql). Every row belongs to exactly one
// member's column via assigned_to; assigned_by is who created it,
// which is all Tasks.jsx needs to decide whether to show "assigned by
// X" (skipped whenever assigned_by === assigned_to — a to-do someone
// added for themselves, not a handoff).
//
// Demo mode seeds one task in each direction — one you assigned to
// yourself, one the second demo member assigned to you, one you
// assigned to them — so the "assigned by" UI actually has something
// to show without needing a second real account.
let demoIdCounter = 0;
function seedDemoTasks() {
  const today = todayKey();
  return [
    { id: `demo-task-${demoIdCounter++}`, title: 'Take the bins out', description: '', assigned_to: 'demo-user', assigned_by: 'demo-user', priority: 'normal', due_date: today, completed: false },
    { id: `demo-task-${demoIdCounter++}`, title: 'Walk the dog', description: 'Evening walk, he gets fussy after dinner', assigned_to: 'demo-user', assigned_by: 'demo-member-2', priority: 'high', due_date: today, completed: false },
    { id: `demo-task-${demoIdCounter++}`, title: 'Water the plants', description: '', assigned_to: 'demo-member-2', assigned_by: 'demo-user', priority: 'low', due_date: null, completed: false },
    { id: `demo-task-${demoIdCounter++}`, title: 'Book the dentist', description: '', assigned_to: 'demo-user', assigned_by: 'demo-user', priority: 'normal', due_date: null, completed: true },
  ];
}

export function useTasks() {
  const { activeHouseholdId } = useHousehold();
  const { user, demoMode } = useAuth();
  const isDemo = demoMode || !isSupabaseConfigured;
  const demoTasksRef = useRef(null);
  if (isDemo && demoTasksRef.current === null) demoTasksRef.current = seedDemoTasks();

  const [tasks, setTasks] = useState(isDemo ? demoTasksRef.current : []);
  const [loading, setLoading] = useState(!isDemo);

  const load = useCallback(async () => {
    if (isDemo) {
      setTasks([...demoTasksRef.current]);
      setLoading(false);
      return;
    }
    if (!activeHouseholdId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('tasks')
      .select('id, title, description, assigned_to, assigned_by, priority, due_date, completed, created_at')
      .eq('household_id', activeHouseholdId)
      .order('created_at', { ascending: true });
    if (error) console.error('Could not load tasks:', error);
    setTasks(data ?? []);
    setLoading(false);
  }, [isDemo, activeHouseholdId]);

  useEffect(() => {
    load();
    if (isDemo || !activeHouseholdId) return;
    const channel = supabase
      .channel(`tasks:${activeHouseholdId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tasks', filter: `household_id=eq.${activeHouseholdId}` }, () => load())
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [isDemo, activeHouseholdId, load]);

  // assignedTo is a household_members.user_id — the column the task
  // should land in. Silently no-ops without a title or an assignee,
  // same "don't bother with inline validation the form already
  // prevents" rule every other add*() in this app follows.
  async function addTask({ title, description, assignedTo, priority, dueDate }) {
    const trimmed = (title || '').trim();
    if (!trimmed || !assignedTo) return;
    const normalizedPriority = ['low', 'normal', 'high'].includes(priority) ? priority : 'normal';
    if (isDemo) {
      demoTasksRef.current = [
        ...demoTasksRef.current,
        {
          id: `demo-task-${demoIdCounter++}`,
          title: trimmed,
          description: (description || '').trim(),
          assigned_to: assignedTo,
          assigned_by: 'demo-user',
          priority: normalizedPriority,
          due_date: dueDate || null,
          completed: false,
        },
      ];
      load();
      return;
    }
    if (!activeHouseholdId) return;
    const { data: userData } = await supabase.auth.getUser();
    await supabase.from('tasks').insert({
      household_id: activeHouseholdId,
      title: trimmed,
      description: (description || '').trim(),
      assigned_to: assignedTo,
      assigned_by: userData.user?.id,
      priority: normalizedPriority,
      due_date: dueDate || null,
    });
    load();
  }

  async function setCompleted(id, completed) {
    if (isDemo) {
      demoTasksRef.current = demoTasksRef.current.map((t) => (t.id === id ? { ...t, completed } : t));
      load();
      return;
    }
    await supabase.from('tasks').update({ completed }).eq('id', id);
    load();
  }

  async function deleteTask(id) {
    if (isDemo) {
      demoTasksRef.current = demoTasksRef.current.filter((t) => t.id !== id);
      load();
      return;
    }
    await supabase.from('tasks').delete().eq('id', id);
    load();
  }

  // Lets a task be edited after it's created — currently just priority
  // and notes (description), the two fields Tasks.jsx exposes an edit
  // form for. Pass only the fields that changed; anything omitted is
  // left as-is.
  async function updateTask(id, { priority, description } = {}) {
    const patch = {};
    if (priority !== undefined) patch.priority = ['low', 'normal', 'high'].includes(priority) ? priority : 'normal';
    if (description !== undefined) patch.description = (description || '').trim();
    if (Object.keys(patch).length === 0) return;
    if (isDemo) {
      demoTasksRef.current = demoTasksRef.current.map((t) => (t.id === id ? { ...t, ...patch } : t));
      load();
      return;
    }
    await supabase.from('tasks').update(patch).eq('id', id);
    load();
  }

  return {
    tasks,
    loading,
    addTask,
    setCompleted,
    updateTask,
    deleteTask,
    currentUserId: isDemo ? 'demo-user' : user?.id,
  };
}
