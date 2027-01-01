import { useMemo, useState } from 'react';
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
// used, now shared via the same component. Everyone can see everyone
// else's *active* tasks (so the board still works as a shared
// overview), but the completed list is private — only rendered for
// your own column — since nobody needs a read-out of what everyone
// else has finished.
//
// There's no single shared "add task" form any more: adding is done
// right inside the column a task belongs to (AddTaskRow below), so
// assignedTo is simply "whichever column this button lives in" rather
// than something picked from a dropdown.
const PRIORITY_ORDER = { high: 0, normal: 1, low: 2 };
const PRIORITY_CONFIG = {
  high: { label: 'High', icon: '🚩', color: theme.danger, bg: theme.dangerBg },
  normal: { label: 'Normal', icon: '🟡', color: '#8A6A1E', bg: '#FFF6E0' },
  low: { label: 'Low', icon: '🟢', color: theme.pineDark, bg: theme.successBg },
};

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

// Inline editor for the two fields that can change after a task
// exists — priority and notes. Title, assignee and due date are set
// once at creation and stay put; these two are the ones people tend
// to want to revise as a task sits around (re-prioritising, jotting
// down a detail they forgot).
function EditTaskForm({ task, onSave, onCancel }) {
  const [priority, setPriority] = useState(task.priority || 'normal');
  const [description, setDescription] = useState(task.description || '');

  function handleSubmit(e) {
    e.preventDefault();
    onSave({ priority, description });
  }

  return (
    <form
      onSubmit={handleSubmit}
      style={{ display: 'flex', flexDirection: 'column', gap: 6, padding: '8px 2px' }}
    >
      <select
        className="lh-task-select"
        value={priority}
        onChange={(e) => setPriority(e.target.value)}
        style={{ ...inputStyle, fontSize: 12, padding: '6px 9px', cursor: 'pointer' }}
      >
        <option value="low">🟢 Low priority</option>
        <option value="normal">🟡 Normal priority</option>
        <option value="high">🚩 High priority</option>
      </select>
      <textarea
        className="lh-task-input"
        placeholder="Notes…"
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        rows={2}
        style={{ ...inputStyle, fontSize: 12.5, padding: '6px 9px', resize: 'vertical', fontFamily: 'inherit' }}
      />
      <div style={{ display: 'flex', gap: 6 }}>
        <button className="lh-task-add" type="submit" style={{ ...primaryButtonStyle, flex: 1, padding: '6px 10px', fontSize: 12.5 }}>
          Save
        </button>
        <button type="button" onClick={onCancel} style={{ ...secondaryButtonStyle, padding: '6px 10px', fontSize: 12.5 }}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function TaskRow({ task, assignerName, today, onComplete, onDelete, onUpdate }) {
  const [editing, setEditing] = useState(false);
  const config = PRIORITY_CONFIG[task.priority] || PRIORITY_CONFIG.normal;
  const isOverdue = !!task.due_date && task.due_date < today;

  if (editing) {
    return (
      <li style={{ borderBottom: `1px solid ${theme.line}`, borderLeft: `4px solid ${config.color}`, padding: '2px 8px 2px 10px' }}>
        <div style={{ fontWeight: 600, fontSize: 14, color: theme.ink, marginTop: 6 }}>{task.title}</div>
        <EditTaskForm
          task={task}
          onSave={(fields) => {
            onUpdate(fields);
            setEditing(false);
          }}
          onCancel={() => setEditing(false)}
        />
      </li>
    );
  }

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
        {task.description && <div style={{ fontSize: 12.5, color: theme.inkSoft, marginTop: 2, whiteSpace: 'pre-wrap' }}>{task.description}</div>}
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
        className="lh-task-edit"
        onClick={() => setEditing(true)}
        title="Edit priority or notes"
        style={{ background: 'none', border: 'none', color: theme.inkFaint, cursor: 'pointer', fontSize: 19, lineHeight: 1, padding: 4, flexShrink: 0 }}
      >
        ✎
      </button>
      <button
        className="lh-task-remove"
        onClick={onDelete}
        title="Remove"
        style={{ background: 'none', border: 'none', color: theme.inkFaint, cursor: 'pointer', fontSize: 14, padding: 4, flexShrink: 0 }}
      >
        🗑️
      </button>
    </SwipeToComplete>
  );
}

// Compact "+ Add task" / "+ Assign task" control that lives inside a
// single column. assignedTo is fixed to that column's member — there's
// no picker for it — so opening this in Alex's column and submitting
// hands the task straight to Alex (with assigned_by recorded as
// whoever's logged in, same as before). The wording is the only thing
// that changes based on whose column it is: your own column still
// reads as adding a to-do for yourself, but everyone else's column
// reads as assigning them a task, since that's what it actually is.
function AddTaskRow({ assignedTo, isYou, onAdd }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ title: '', notes: '', priority: 'normal', dueDate: '' });
  const actionLabel = isYou ? 'Add' : 'Assign';

  function closeAndReset() {
    setOpen(false);
    setForm({ title: '', notes: '', priority: 'normal', dueDate: '' });
  }

  async function handleSubmit(e) {
    e.preventDefault();
    if (!form.title.trim()) return;
    await onAdd({ title: form.title, description: form.notes, assignedTo, priority: form.priority, dueDate: form.dueDate });
    // Keep the form open with priority carried over — handy for
    // dropping several tasks into the same column in a row.
    setForm({ title: '', notes: '', priority: form.priority, dueDate: '' });
  }

  if (!open) {
    return (
      <button
        type="button"
        className="lh-task-toggle"
        onClick={() => setOpen(true)}
        style={{ ...secondaryButtonStyle, width: '100%', marginBottom: 12, padding: '7px 10px', fontSize: 12.5 }}
      >
        + {actionLabel} task
      </button>
    );
  }

  return (
    <form
      onSubmit={handleSubmit}
      style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 12, padding: 10, background: theme.surfaceMuted, borderRadius: 10 }}
    >
      <input
        className="lh-task-input"
        type="text"
        autoFocus
        placeholder="Task…"
        value={form.title}
        onChange={(e) => setForm({ ...form, title: e.target.value })}
        style={{ ...inputStyle, fontSize: 13, padding: '6px 9px' }}
      />
      <select
        className="lh-task-select"
        value={form.priority}
        onChange={(e) => setForm({ ...form, priority: e.target.value })}
        style={{ ...inputStyle, fontSize: 12, padding: '6px 9px', cursor: 'pointer' }}
      >
        <option value="low">🟢 Low priority</option>
        <option value="normal">🟡 Normal priority</option>
        <option value="high">🚩 High priority</option>
      </select>
      <textarea
        className="lh-task-input"
        placeholder="Notes (optional)"
        value={form.notes}
        onChange={(e) => setForm({ ...form, notes: e.target.value })}
        rows={2}
        style={{ ...inputStyle, fontSize: 12.5, padding: '6px 9px', resize: 'vertical', fontFamily: 'inherit' }}
      />
      <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
        <DatePicker value={form.dueDate} onChange={(date) => setForm({ ...form, dueDate: date })} placeholder="Due date (optional)" style={{ flex: 1 }} />
        {form.dueDate && (
          <button
            type="button"
            className="lh-task-clear"
            onClick={() => setForm({ ...form, dueDate: '' })}
            style={{ background: 'none', border: 'none', color: theme.inkSoft, fontSize: 11, cursor: 'pointer', padding: 2, whiteSpace: 'nowrap' }}
          >
            Clear
          </button>
        )}
      </div>
      <div style={{ display: 'flex', gap: 6 }}>
        <button className="lh-task-add" type="submit" style={{ ...primaryButtonStyle, flex: 1, padding: '6px 10px', fontSize: 12.5 }}>
          {actionLabel}
        </button>
        <button type="button" onClick={closeAndReset} style={{ ...secondaryButtonStyle, padding: '6px 10px', fontSize: 12.5 }}>
          Cancel
        </button>
      </div>
    </form>
  );
}

export default function Tasks() {
  const { tasks, loading, addTask, setCompleted, updateTask, deleteTask, currentUserId } = useTasks();
  const { members } = useHouseholdMembers();
  const [showCompletedFor, setShowCompletedFor] = useState({});
  const today = todayKey();

  const membersByUserId = useMemo(() => {
    const map = {};
    members.forEach((m) => {
      map[m.user_id] = m;
    });
    return map;
  }, [members]);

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
        .lh-task-edit:hover { color: ${theme.pineDark} !important; }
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
        Add a task straight into the column it belongs in. Everyone can see everyone's to-dos, but completed tasks are
        private — you'll only see your own.
      </p>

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

                <AddTaskRow assignedTo={member.user_id} isYou={isYou} onAdd={addTask} />

                {active.length === 0 ? (
                  <p style={{ color: theme.inkSoft, fontSize: 13 }}>Nothing here yet.</p>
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
                        onUpdate={(fields) => updateTask(t.id, fields)}
                      />
                    ))}
                  </ul>
                )}

                {isYou && (
                  <>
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
                                🗑️
                              </button>
                            </li>
                          ))
                        )}
                      </ul>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
