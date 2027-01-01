import { useMemo, useState } from 'react';
import DatePicker from '../../components/DatePicker';
import SwipeToComplete from '../../components/SwipeToComplete';
import { useBills } from './useBills';
import { formatDateChip, todayKey } from '../calendar/calendarUtils';
import { theme, headingFont, inputStyle, primaryButtonStyle, secondaryButtonStyle } from '../../theme';

// Not in the friends-demo (its Home tile was always a "Not built yet —
// coming soon." placeholder) — built fresh, shaped like Homework.jsx
// (add-row, active list soonest-first, collapsed Paid history) since
// that's the closest existing pattern to "a shared due-dated list".
//
// The one real design decision this needed: what does "Paid" mean for
// something like rent, which is due again next month? Answer lives in
// useBills.setPaid — a recurring bill (monthly or annual) never sits
// in the Paid list at all, it just rolls its due date forward and
// goes straight back to the active list. Paid only collects
// non-recurring bills, same as Homework's Completed.
const RECURRENCE_META = {
  monthly: { icon: '🔁', label: 'Repeats monthly' },
  annual: { icon: '📅', label: 'Repeats annually' },
};

function formatAmount(amount) {
  if (amount === null || amount === undefined) return null;
  return `£${Number(amount).toFixed(2)}`;
}

function dueStatus(bill, today) {
  if (bill.due_date < today) return 'overdue';
  const tomorrow = (() => {
    const d = new Date();
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  })();
  if (bill.due_date === today || bill.due_date === tomorrow) return 'due-soon';
  return 'normal';
}

function dueLabel(bill, today) {
  return bill.due_date === today ? 'Today' : formatDateChip(bill.due_date);
}

export default function Bills() {
  const { bills, loading, addBill, setPaid, deleteBill } = useBills();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [recurrence, setRecurrence] = useState('monthly');
  const [formError, setFormError] = useState('');
  const [showPaid, setShowPaid] = useState(false);
  const today = todayKey();

  const active = useMemo(() => bills.filter((b) => !b.paid).sort((a, b) => a.due_date.localeCompare(b.due_date)), [bills]);
  const paid = useMemo(() => bills.filter((b) => b.paid).sort((a, b) => b.due_date.localeCompare(a.due_date)), [bills]);

  const totalDue = active.reduce((sum, b) => sum + (Number(b.amount) || 0), 0);

  function closeAddModal() {
    setAdding(false);
    setName('');
    setAmount('');
    setDueDate('');
    setRecurrence('monthly');
    setFormError('');
  }

  // Two layers of "don't close the modal silently": this quick local
  // check catches a missing name/date before even calling addBill
  // (the due date especially is easy to forget — DatePicker is a
  // custom button/panel, not a native field, so there's no
  // browser-native "please fill this in" nudge for it). Then addBill
  // itself returns an error string instead of swallowing it if the
  // save to the database fails for any other reason (e.g. the
  // database not yet matching what this form sends) — either way the
  // modal stays open with a visible reason instead of just vanishing.
  async function handleAdd(e) {
    e.preventDefault();
    if (!name.trim() || !dueDate) {
      setFormError('Please enter a bill name and pick a due date.');
      return;
    }
    setFormError('');
    const error = await addBill({ name, amount, dueDate, recurrence });
    if (error) {
      setFormError(error);
      return;
    }
    closeAddModal();
  }

  const badgeColors = {
    overdue: { bg: theme.dangerBg, fg: theme.danger },
    'due-soon': { bg: '#FFF6E0', fg: '#8A6A1E' },
    normal: { bg: theme.surfaceMuted, fg: theme.inkSoft },
  };

  return (
    <section>
      <style>{`
        .lh-bill-input:focus { outline: none; border-color: ${theme.pine} !important; box-shadow: 0 0 0 3px rgba(62, 98, 89, 0.15); }
        .lh-bill-add:hover { background: ${theme.pineDark} !important; }
        .lh-bill-remove:hover { color: ${theme.danger} !important; }
        .lh-bill-toggle:hover { border-color: ${theme.pine} !important; color: ${theme.pineDark} !important; }
      `}</style>

      <h2 style={{ fontFamily: headingFont, fontWeight: 600, fontSize: 22, color: theme.pineDark, margin: '0 0 4px' }}>
        💸 Upcoming Payments
      </h2>
      <p style={{ color: theme.inkSoft, marginTop: 0, fontSize: 14 }}>
        Shared with the family. Monthly and annual bills quietly roll forward to their next due date once you mark them paid
        — bills that don't repeat move into Paid instead.
      </p>

      <button
        className="lh-bill-add"
        type="button"
        onClick={() => setAdding(true)}
        style={{ ...primaryButtonStyle, margin: '18px 0' }}
      >
        + Add payment
      </button>

      {loading ? (
        <p style={{ color: theme.inkSoft }}>Loading…</p>
      ) : active.length === 0 ? (
        <p style={{ color: theme.inkSoft, fontSize: 13 }}>Nothing due — add a bill above.</p>
      ) : (
        <>
          <p style={{ color: theme.inkFaint, fontSize: 11.5, margin: '0 0 6px' }}>
            💡 Swipe a bill left to mark it paid. {formatAmount(totalDue)} due across {active.length} bill{active.length === 1 ? '' : 's'}.
          </p>
          <ul style={{ listStyle: 'none', padding: 0, margin: 0 }}>
            {active.map((b) => {
              const status = dueStatus(b, today);
              const colors = badgeColors[status];
              const amountLabel = formatAmount(b.amount);
              return (
                // Keying on id alone would have React reuse the exact
                // same SwipeToComplete instance for a recurring bill
                // after it's marked paid — unlike every other
                // swipe-to-complete list in this app, a recurring
                // bill stays in THIS SAME active list afterward (see
                // useBills.setPaid) instead of moving to a different
                // list with a fresh key. SwipeToComplete itself never
                // resets its drag position once a swipe completes —
                // fine when the row is about to unmount anyway, but
                // here it left the row visually slid off to the side
                // forever, looking exactly like "swiped it and
                // nothing happened" even though the due date
                // underneath really had rolled forward. Folding
                // due_date into the key forces a fresh instance (drag
                // reset included) the moment that date actually
                // changes.
                <SwipeToComplete
                  key={`${b.id}:${b.due_date}`}
                  onComplete={() => setPaid(b.id, true)}
                  rowStyle={{ display: 'flex', alignItems: 'flex-start', gap: 10, padding: '11px 4px', borderBottom: `1px solid ${theme.line}` }}
                >
                  <input
                    type="checkbox"
                    checked={false}
                    onChange={() => setPaid(b.id, true)}
                    style={{ marginTop: 3, width: 18, height: 18, accentColor: theme.pine, flexShrink: 0 }}
                  />
                  <span style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, color: theme.ink, display: 'flex', alignItems: 'center', gap: 6 }}>
                      {b.name}
                      {RECURRENCE_META[b.recurrence] && (
                        <span title={RECURRENCE_META[b.recurrence].label} style={{ fontSize: 12, opacity: 0.7 }}>
                          {RECURRENCE_META[b.recurrence].icon}
                        </span>
                      )}
                    </div>
                    {amountLabel && <div style={{ fontSize: 13, color: theme.inkSoft }}>{amountLabel}</div>}
                  </span>
                  <span
                    style={{
                      fontSize: 11,
                      fontWeight: 700,
                      color: colors.fg,
                      background: colors.bg,
                      borderRadius: 6,
                      padding: '3px 9px',
                      whiteSpace: 'nowrap',
                      marginTop: 1,
                    }}
                  >
                    {status === 'overdue' ? '! ' : ''}
                    {dueLabel(b, today)}
                  </span>
                  <button
                    className="lh-bill-remove"
                    onClick={() => deleteBill(b.id)}
                    title="Remove"
                    style={{ background: 'none', border: 'none', color: theme.inkFaint, cursor: 'pointer', fontSize: 15, padding: 4 }}
                  >
                    🗑️
                  </button>
                </SwipeToComplete>
              );
            })}
          </ul>
        </>
      )}

      <button
        className="lh-bill-toggle"
        type="button"
        onClick={() => setShowPaid((v) => !v)}
        style={{ ...secondaryButtonStyle, marginTop: 16, padding: '8px 14px', fontSize: 12 }}
      >
        {showPaid ? '▾' : '▸'} Paid ({paid.length})
      </button>

      {showPaid && (
        <ul style={{ listStyle: 'none', padding: 0, margin: '10px 0 0' }}>
          {paid.length === 0 ? (
            <li style={{ color: theme.inkSoft, fontSize: 13, padding: '6px 4px' }}>No paid bills yet.</li>
          ) : (
            paid.map((b) => (
              <li key={b.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 4px', borderBottom: `1px solid ${theme.line}` }}>
                <span style={{ flex: 1, textDecoration: 'line-through', color: theme.inkFaint }}>
                  {b.name}
                  {formatAmount(b.amount) ? ` — ${formatAmount(b.amount)}` : ''}
                </span>
                <button onClick={() => setPaid(b.id, false)} style={{ ...secondaryButtonStyle, padding: '5px 10px', fontSize: 11 }}>
                  Un-pay
                </button>
                <button
                  className="lh-bill-remove"
                  onClick={() => deleteBill(b.id)}
                  title="Remove"
                  style={{ background: 'none', border: 'none', color: theme.inkFaint, cursor: 'pointer', fontSize: 15, padding: 4 }}
                >
                  🗑️
                </button>
              </li>
            ))
          )}
        </ul>
      )}

      {adding && (
        <div
          onClick={(e) => e.target === e.currentTarget && closeAddModal()}
          style={{ position: 'fixed', inset: 0, background: 'rgba(38, 49, 43, 0.45)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 50, padding: 16 }}
        >
          <div
            style={{
              background: theme.surface,
              borderRadius: 16,
              padding: 22,
              width: '100%',
              maxWidth: 420,
              maxHeight: '85vh',
              overflowY: 'auto',
            }}
          >
            <h3 style={{ fontFamily: headingFont, margin: '0 0 16px', fontSize: 17, color: theme.ink }}>Add a payment</h3>
            <form onSubmit={handleAdd} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <input
                className="lh-bill-input"
                type="text"
                autoFocus
                placeholder="Bill name… (e.g. Rent)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                style={inputStyle}
              />
              <input
                className="lh-bill-input"
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                placeholder="£ Amount"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                style={inputStyle}
              />
              <DatePicker value={dueDate} onChange={setDueDate} placeholder="Due date" />
              {formError && <p style={{ color: theme.danger, fontSize: 12.5, margin: 0 }}>{formError}</p>}
              <select
                className="lh-bill-input"
                value={recurrence}
                onChange={(e) => setRecurrence(e.target.value)}
                style={{ ...inputStyle, cursor: 'pointer' }}
              >
                <option value="none">Doesn't repeat</option>
                <option value="monthly">Repeats monthly</option>
                <option value="annual">Repeats annually</option>
              </select>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 8 }}>
                <button type="button" onClick={closeAddModal} style={{ ...secondaryButtonStyle, padding: '9px 16px', fontSize: 13 }}>
                  Cancel
                </button>
                <button className="lh-bill-add" type="submit" style={{ ...primaryButtonStyle, padding: '9px 16px', fontSize: 13 }}>
                  Add
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </section>
  );
}
