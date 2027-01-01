import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '../../lib/supabaseClient';
import { useHousehold } from '../../context/HouseholdContext';
import { useAuth } from '../../context/AuthContext';
import { todayKey } from '../calendar/calendarUtils';

// Bills & Rent Due — a shared household list backed by the `bills`
// table (0009_bills.sql, recurrence reshaped by 0010_bills_recurrence.sql).
// Not in the friends-demo (its Home tile was always a "Not built yet"
// placeholder), so there's no prototype to port here — shaped instead
// to match Household Tasks/Homework as closely as a money-and-due-dates
// list reasonably can.
//
// `recurrence` is one of 'none' | 'monthly' | 'annual' — see setPaid
// for what each one actually does when a bill is marked paid.
//
// Demo mode seeds a monthly rent bill (due soon), an overdue monthly
// bill, and a one-off/non-recurring bill, so every due-status color
// and every recurrence behavior is visible without a real household.
let demoIdCounter = 0;
function seedDemoBills() {
  const today = todayKey();
  return [
    { id: `demo-bill-${demoIdCounter++}`, name: 'Rent', amount: 950, due_date: today, recurrence: 'monthly', paid: false },
    { id: `demo-bill-${demoIdCounter++}`, name: 'Internet', amount: 35, due_date: addDaysToKey(today, -4), recurrence: 'monthly', paid: false },
    { id: `demo-bill-${demoIdCounter++}`, name: 'Car insurance renewal', amount: 412.5, due_date: addDaysToKey(today, 18), recurrence: 'annual', paid: false },
    { id: `demo-bill-${demoIdCounter++}`, name: 'New washing machine', amount: 389, due_date: addDaysToKey(today, 9), recurrence: 'none', paid: false },
  ];
}

function addDaysToKey(dateKey, days) {
  const d = new Date(`${dateKey}T00:00:00`);
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Rolls a YYYY-MM-DD key forward one calendar month, clamped to the
// target month's last day (31 Jan -> 28/29 Feb, not an overflow into
// March) — the same edge case every "same day next month" billing
// cycle has to handle.
function addOneMonthToKey(dateKey) {
  const d = new Date(`${dateKey}T00:00:00`);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + 1);
  const daysInTargetMonth = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, daysInTargetMonth));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Same idea, a year at a time — the one edge case is 29 Feb rolling
// into a non-leap year, clamped down to 28 Feb instead of overflowing
// into March.
function addOneYearToKey(dateKey) {
  const d = new Date(`${dateKey}T00:00:00`);
  const day = d.getDate();
  const month = d.getMonth();
  d.setDate(1); // park on a day that exists in every month first, so setFullYear below can't roll over
  d.setFullYear(d.getFullYear() + 1);
  const daysInTargetMonth = new Date(d.getFullYear(), month + 1, 0).getDate();
  d.setDate(Math.min(day, daysInTargetMonth));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

const RECURRENCE_VALUES = ['none', 'monthly', 'annual'];

export function useBills() {
  const { activeHouseholdId } = useHousehold();
  const { demoMode } = useAuth();
  const isDemo = demoMode || !isSupabaseConfigured;
  const demoBillsRef = useRef(null);
  if (isDemo && demoBillsRef.current === null) demoBillsRef.current = seedDemoBills();

  const [bills, setBills] = useState(isDemo ? demoBillsRef.current : []);
  const [loading, setLoading] = useState(!isDemo);

  const load = useCallback(async () => {
    if (isDemo) {
      setBills([...demoBillsRef.current]);
      setLoading(false);
      return;
    }
    if (!activeHouseholdId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('bills')
      .select('id, name, amount, due_date, recurrence, paid, created_at')
      .eq('household_id', activeHouseholdId)
      .order('due_date', { ascending: true });
    if (error) console.error('Could not load bills:', error);
    setBills(data ?? []);
    setLoading(false);
  }, [isDemo, activeHouseholdId]);

  useEffect(() => {
    load();
    if (isDemo || !activeHouseholdId) return;
    const channel = supabase
      .channel(`bills:${activeHouseholdId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bills', filter: `household_id=eq.${activeHouseholdId}` }, () => load())
      .subscribe();
    return () => supabase.removeChannel(channel);
  }, [isDemo, activeHouseholdId, load]);

  // Returns null on success, or a human-readable error string on
  // failure — Bills.jsx surfaces that inside the add-payment modal
  // instead of letting it close silently. A failed insert used to be
  // swallowed here (the Supabase call's `error` was never even read),
  // which is exactly what made a real problem — like the live
  // database still being on the old schema because a migration never
  // got run — look identical to "the button does nothing".
  async function addBill({ name, amount, dueDate, recurrence }) {
    const trimmed = (name || '').trim();
    if (!trimmed || !dueDate) return 'Please enter a bill name and pick a due date.';
    const parsedAmount = amount === '' || amount === null || amount === undefined ? null : Number(amount);
    const normalizedAmount = Number.isFinite(parsedAmount) ? parsedAmount : null;
    const normalizedRecurrence = RECURRENCE_VALUES.includes(recurrence) ? recurrence : 'none';
    if (isDemo) {
      demoBillsRef.current = [
        ...demoBillsRef.current,
        { id: `demo-bill-${demoIdCounter++}`, name: trimmed, amount: normalizedAmount, due_date: dueDate, recurrence: normalizedRecurrence, paid: false },
      ];
      load();
      return null;
    }
    if (!activeHouseholdId) return 'No household found yet — try refreshing the page.';
    const { data: userData } = await supabase.auth.getUser();
    const { error } = await supabase.from('bills').insert({
      household_id: activeHouseholdId,
      name: trimmed,
      amount: normalizedAmount,
      due_date: dueDate,
      recurrence: normalizedRecurrence,
      created_by: userData.user?.id,
    });
    if (error) {
      console.error('Could not add bill:', error);
      return error.message || 'Something went wrong saving this bill — please try again.';
    }
    load();
    return null;
  }

  // Marking a recurring bill paid never leaves it sitting in "Paid" —
  // it immediately rolls its due_date forward a month (or a year, for
  // an annual bill) and goes back to unpaid, so rent or a yearly
  // renewal just quietly reappears next cycle instead of needing to
  // be re-added. A non-recurring bill behaves like Homework: it moves
  // into the collapsed Paid list until un-paid or deleted.
  async function setPaid(id, paid) {
    const bill = (isDemo ? demoBillsRef.current : bills).find((b) => b.id === id);
    const rollForward = bill?.recurrence === 'monthly' ? addOneMonthToKey : bill?.recurrence === 'annual' ? addOneYearToKey : null;
    if (paid && rollForward) {
      const patch = { due_date: rollForward(bill.due_date), paid: false };
      if (isDemo) {
        demoBillsRef.current = demoBillsRef.current.map((b) => (b.id === id ? { ...b, ...patch } : b));
        load();
        return;
      }
      await supabase.from('bills').update(patch).eq('id', id);
      load();
      return;
    }
    if (isDemo) {
      demoBillsRef.current = demoBillsRef.current.map((b) => (b.id === id ? { ...b, paid } : b));
      load();
      return;
    }
    await supabase.from('bills').update({ paid }).eq('id', id);
    load();
  }

  async function deleteBill(id) {
    if (isDemo) {
      demoBillsRef.current = demoBillsRef.current.filter((b) => b.id !== id);
      load();
      return;
    }
    await supabase.from('bills').delete().eq('id', id);
    load();
  }

  return { bills, loading, addBill, setPaid, deleteBill };
}

