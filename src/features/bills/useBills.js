import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '../../lib/supabaseClient';
import { useHousehold } from '../../context/HouseholdContext';
import { useAuth } from '../../context/AuthContext';
import { todayKey } from '../calendar/calendarUtils';

// Bills & Rent Due — a shared household list backed by the `bills`
// table (0009_bills.sql). Not in the friends-demo (its Home tile was
// always a "Not built yet" placeholder), so there's no prototype to
// port here — shaped instead to match Household Tasks/Homework as
// closely as a money-and-due-dates list reasonably can.
//
// Demo mode seeds a recurring rent bill (due soon) and an overdue
// one-off bill, so both due-status colors and both recurring/one-off
// behaviors are visible without a real household.
let demoIdCounter = 0;
function seedDemoBills() {
  const today = todayKey();
  return [
    { id: `demo-bill-${demoIdCounter++}`, name: 'Rent', amount: 950, due_date: today, recurring: true, paid: false },
    { id: `demo-bill-${demoIdCounter++}`, name: 'Internet', amount: 35, due_date: addDaysToKey(today, -4), recurring: true, paid: false },
    { id: `demo-bill-${demoIdCounter++}`, name: 'Car insurance renewal', amount: 412.5, due_date: addDaysToKey(today, 18), recurring: false, paid: false },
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
      .select('id, name, amount, due_date, recurring, paid, created_at')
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

  // Silently no-ops without a name or due date, same rule every other
  // add*() in this app follows (the form already prevents submitting
  // without them, so there's no inline-validation UI to add here).
  async function addBill({ name, amount, dueDate, recurring }) {
    const trimmed = (name || '').trim();
    if (!trimmed || !dueDate) return;
    const parsedAmount = amount === '' || amount === null || amount === undefined ? null : Number(amount);
    const normalizedAmount = Number.isFinite(parsedAmount) ? parsedAmount : null;
    if (isDemo) {
      demoBillsRef.current = [
        ...demoBillsRef.current,
        { id: `demo-bill-${demoIdCounter++}`, name: trimmed, amount: normalizedAmount, due_date: dueDate, recurring: !!recurring, paid: false },
      ];
      load();
      return;
    }
    if (!activeHouseholdId) return;
    const { data: userData } = await supabase.auth.getUser();
    await supabase.from('bills').insert({
      household_id: activeHouseholdId,
      name: trimmed,
      amount: normalizedAmount,
      due_date: dueDate,
      recurring: !!recurring,
      created_by: userData.user?.id,
    });
    load();
  }

  // Marking a recurring bill paid never leaves it sitting in "Paid" —
  // it immediately rolls its due_date forward a month and goes back
  // to unpaid, so rent just quietly reappears next cycle instead of
  // needing to be re-added. A one-off bill behaves like Homework: it
  // moves into the collapsed Paid list until un-paid or deleted.
  async function setPaid(id, paid) {
    const bill = (isDemo ? demoBillsRef.current : bills).find((b) => b.id === id);
    if (paid && bill?.recurring) {
      const patch = { due_date: addOneMonthToKey(bill.due_date), paid: false };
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
