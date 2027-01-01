import { useEffect, useMemo, useState } from 'react';
import DatePicker from '../../components/DatePicker';
import SwipeToComplete from '../../components/SwipeToComplete';
import { useTasks } from './useTasks';
import { useHouseholdMembers } from '../household/useHouseholdMembers';
import { Avatar } from '../profile/ProfileSettings';
import { formatDateChip, todayKey } from '../calendar/calendarUtils';
import { theme, headingFont, inputStyle, primaryButtonStyle, secondaryButtonStyle } from '../../theme';

// One column per household member — a to-do you add for yourself
// lands in your own column (assigned_to === assigned_by, so no
// "assigned by" line shows), and a task you hand off to someone else
// lands in theirs with "Assigned by <you>" underneath it, the one
// thing that tells them it didn't just appear out of nowhere.
//
// "Highlight them different colours" turned out to mean the same
// thing as priority once asked directly, so there's no separate color
// picker here — PRIORITY_CONFIG is the one place that mapping lives,
// applied as both a small badge and a left-edge accent bar on every
// task row.
//
// Completing a task is "swipe it away" (SwipeToComplete) exactly like
// WhatsApp archiving a chat, tucking it behind a per-column
// "Completed (N)" toggle — same reversible pattern Homework already
// used, now shared via the same component.
const PRIORITY_ORDER = { high: 0, normal: 1, low: 2 };
const PRIORITY_CONFIG = {
  high: { label: 'High', icon: '🚩', color: theme.danger, bg: theme.dangerBg },
  normal: { label: 'Normal', icon: '🟡', color: '#8A6A1E', bg: '#FFF6E0' },
  low: { label: 'Low', icon: '🟢', color: theme.pineDark, bg: theme.successBg },
};

const EMPTY_FORM = { title: '', description: '', assignedTo: '', priority: 'normal', dueDate: '' };

function assignerLabel(task, membersByUserId) {
  if (!task.assigned_by || task.assigned_by === task.assigned_to) return null;
  return membersByUserId[task.assigned_by]?.display_name || null;
}

function sortTasks(list) {
  return [...list].sort((a, b) => {
    const byPriority = (PRIORITY_ORDER[a.priority] ?? 1) - (PRIORITY_ORDER[b.priority] ?? 1);
    if (byPriority !== 0) return byPriority;
    const aDate = a.due_date || '9999-99-99';
    const bDate = b.due_date || '9999-99-99';
    if (aDate !== bDate) return aDate.localeCompare(bDate);
    return (a.created_at || '').localeCompare(b.created_at || '');
  });
}

function TaskRow({ task, assignerName, today, onComplete, onDelete }) {
  const config = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG.normal;
  const isOverdue = !!task.due_date && task.due_date < today;

  return (
    <SwipeToComplete
      onComplete={onComplete}
      rowStyle={{
        display: 'flex',
        alignItems: 'flex-start',
        gap: 8,
        padding: '10px 8px 10px 10px',
        borderBottom: `1px solid ${theme.line}`,
        borderLeft: `4px solid ${config.color}`,
      }}
    >
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <span style={{ fontWeight: 600, fontSize: 14, color: theme.ink }}>{task.title}</span>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              color: config.color,
              background: config.bg,
              borderRadius: 6,
              padding: '2px 7px',
              whiteSpace: 'nowrap',
            }}
          >
            {config.icon} {config.label}
          </span>
        </div>
        {task.description && <div style={{ fontSize: 12.5, color: theme.inkSoft, marginTop: 2 }}>{task.description}</div>}
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
          {task.due_date && (
            <span
              style={{
                fontSize: 11,
                fontWeight: 600,
                color: isOverdue ? theme.danger : theme.inkSoft,
                background: isOverdue ? theme.dangerBg : theme.surfaceMuted,
                borderRadius: 6,
                padding: '2px 7px',
              }}
            >
              {isOverdue ? '! ' : ''}
              {task.due_date === today ? 'Today' : formatDateChip(task.due_date)}
            </span>
          )}
          {assignerName && <span style={{ fontSize: 11, color: theme.inkSoft, fontStyle: 'italic' }}>Assigned by {assignerName}</span>}
        </div>
      </div>
      <button
        className="lh-task-remove"
        onClick={onDelete}
        title="Remove"
        style={{ background: 'none', border: 'none', color: theme.inkFaint, cursor: 'pointer', fontSize: 14, padding: 4, flexShrink: 0 }}
      >
        ✕
      </button>
    </SwipeToComplete>
  );
}

export default function Tasks() {
  const { tasks, loading, addTask, setCompleted, deleteTask, currentUserId } = useTasks();
  const { members } = useHouseholdMembers();
  const [form, setForm] = useState(EMPTY_FORM);
  const [showCompletedFor, setShowCompletedFor] = useState({});
  const today = todayKey();

  const membersByUserId = useMemo(() => {
    const map = {};
    members.forEach((m) => {
      map[m.user_id] = m;
    });
    return map;
  }, [members]);

  // Default the assignee picker to "yourself" once members have
  // loaded — one less click for the overwhelmingly common case of
  // adding your own to-do, same idea as Homework's auto-pick-the-
  // only-profile effect.
  useEffect(() => {
    if (!form.assignedTo && currentUserId) setForm((f) => (f.assignedTo ? f : { ...f, assignedTo: currentUserId }));
  }, [currentUserId, form.assignedTo]);

  async function handleAdd(e) {
    e.preventDefault();
    if (!form.title.trim() || !form.assignedTo) return;
    await addTask(form);
    // Keep the assignee/priority picked — handy for adding several
    // tasks to the same person (or at the same priority) in a row.
    setForm((f) => ({ ...EMPTY_FORM, assignedTo: f.assignedTo, priority: f.priority }));
  }

  function toggleShowCompleted(memberUserId) {
    setShowCompletedFor((s) => ({ ...s, [memberUserId]: !s[memberUserId] }));
  }

  return (
    <section>
      <style>{`
        .lh-task-input:focus, .lh-task-select:focus {
          outline: none;
          border-color: ${theme.pine} !important;
          box-shadow: 0 0 0 3px rgba(62, 98, 89, 0.15);
        }
        .lh-task-add:hover { background: ${theme.pineDark} !important; }
        .lh-task-remove:hover { color: ${theme.danger} !important; }
        .lh-task-toggle:hover { border-color: ${theme.pine} !important; color: ${theme.pineDark} !important; }
        .lh-task-clear:hover { text-decoration: underline; }
        .lh-task-columns {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
          gap: 16px;
          align-items: start;
        }
      `}</style>

      <h2 style={{ fontFamily: headingFont, fontWeight: 600, fontSize: 22, color: theme.pineDark, margin: '0 0 4px' }}>
        🧹 Household Tasks
      </h2>
      <p style={{ color: theme.inkSoft, marginTop: 0, marginBottom: 18, fontSize: 14 }}>
        Add a to-do for yourself, or assign one to someone else — everyone gets their own column.
      </p>

      <form onSubmit={handleAdd} style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginBottom: 22 }}>
        <input
          className="lh-task-input"
          type="text"
          placeholder="Task… (e.g. Take the bins out)"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          style={{ ...inputStyle, flex: '2 1 200px' }}
        />
        <select
          className="lh-task-select"
          value={form.assignedTo}
          onChange={(e) => setForm({ ...form, assignedTo: e.target.value })}
          style={{ ...inputStyle, flex: '1 1 140px', cursor: 'pointer' }}
        >
          {members.map((m) => (
            <option key={m.id} value={m.user_id}>
              {m.user_id === currentUserId ? `${m.display_name} (you)` : m.display_name}
            </option>
          ))}
        </select>
        <select
          className="lh-task-select"
          value={form.priority}
          onChange={(e) => setForm({ ...form, priority: e.target.value })}
          style={{ ...inputStyle, flex: '1 1 130px', cursor: 'pointer' }}
        >
          <option value="low">🟢 Low priority</option>
          <option value="normal">🟡 Normal priority</option>
          <option value="high">🚩 High priority</option>
        </select>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4, flex: '1 1 170px' }}>
          <DatePicker
            value={form.dueDate}
            onChange={(date) => setForm({ ...form, dueDate: date })}
            placeholder="Due date (optional)"
            style={{ flex: 1 }}
          />
          {form.dueDate && (
            <button
              type="button"
              className="lh-task-clear"
              onClick={() => setForm({ ...form, dueDate: '' })}
              style={{ background: 'none', border: 'none', color: theme.inkSoft, fontSize: 12, cursor: 'pointer', padding: 4, whiteSpace: 'nowrap' }}
            >
              Clear
            </button>
          )}
        </div>
        <button className="lh-task-add" type="submit" style={primaryButtonStyle}>
          + Add task
        </button>
      </form>

      {loading ? (
        <p style={{ color: theme.inkSoft }}>Loading…</p>
      ) : members.length === 0 ? (
        <p style={{ color: theme.inkSoft, fontSize: 13 }}>No household members yet.</p>
      ) : (
        <div className="lh-task-columns">
          {members.map((member) => {
            const memberTasks = tasks.filter((t) => t.assigned_to === member.user_id);
            const active = sortTasks(memberTasks.filter((t) => !t.completed));
            const completed = memberTasks.filter((t) => t.completed);
            const isYou = member.user_id === currentUserId;
            const showCompleted = !!showCompletedFor[member.user_id];

            return (
              <div key={member.id} style={{ background: theme.surface, border: `1px solid ${theme.line}`, borderRadius: 14, padding: 14 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
                  <Avatar name={member.display_name} color={member.avatar_color} url={member.avatar_url} size={26} fontSize={12} />
                  <strong style={{ fontFamily: headingFont, fontSize: 15, color: theme.ink }}>
                    {isYou ? `${member.display_name} (you)` : member.display_name}
                  </strong>
                </div>

                {active.length === 0 ? (
                  <p style={{ color: theme.inkSoft, fontSize: 13 }}>Nothing here — add a task above.</p>
                ) : (
                  <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
                    {active.map((t) => (
                      <TaskRow
                        key={t.id}
                        task={t}
                        assignerName={assignerLabel(t, membersByUserId)}
                        today={today}
                        onComplete={() => setCompleted(t.id, true)}
                        onDelete={() => deleteTask(t.id)}
                      />
                    ))}
                  </ul>
                )}

                <button
                  type="button"
                  className="lh-task-toggle"
                  onClick={() => toggleShowCompleted(member.user_id)}
                  style={{ ...secondaryButtonStyle, marginTop: 12, padding: '6px 12px', fontSize: 11.5 }}
                >
                  {showCompleted ? '▾' : '▸'} Completed ({completed.length})
                </button>

                {showCompleted && (
                  <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0' }}>
                    {completed.length === 0 ? (
                      <li style={{ color: theme.inkSoft, fontSize: 12.5, padding: '4px 0' }}>Nothing completed yet.</li>
                    ) : (
                      completed.map((t) => (
                        <li
                          key={t.id}
                          style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '7px 0', borderBottom: `1px solid ${theme.line}` }}
                        >
                          <span style={{ flex: 1, fontSize: 13, textDecoration: 'line-through', color: theme.inkFaint }}>{t.title}</span>
                          <button onClick={() => setCompleted(t.id, false)} style={{ ...secondaryButtonStyle, padding: '4px 9px', fontSize: 10.5 }}>
                            Un-complete
                          </button>
                          <button
                            className="lh-task-remove"
                            onClick={() => deleteTask(t.id)}
                            title="Remove"
                            style={{ background: 'none', border: 'none', color: theme.inkFaint, cursor: 'pointer', fontSize: 14, padding: 4 }}
                          >
                            ✕
                          </button>
                        </li>
                      ))
                    )}
                  </ul>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
