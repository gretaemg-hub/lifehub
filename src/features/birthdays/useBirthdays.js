import { useEffect, useState, useCallback, useRef } from 'react';
import { supabase, isSupabaseConfigured } from '../../lib/supabaseClient';
import { useHousehold } from '../../context/HouseholdContext';
import { useAuth } from '../../context/AuthContext';
import { todayKey } from '../calendar/calendarUtils';

// Birthdays are managed directly here — added and removed from the
// Birthdays panel itself (BirthdaysWishlists.jsx), rather than synced
// from a "this is a birthday" checkbox on a Family Calendar event (that
// calendar/birthday link has been removed). `linked_event_id` stays in
// the schema (0001_init.sql: birthdays.linked_event_id references
// calendar_events(id) on delete set null) for rows created the old
// way, but every birthday added now is always linked_event_id: null.
function seedDemoBirthdays() {
  const today = new Date();
  const soon = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 9);
  const y = soon.getMonth() < today.getMonth() ? today.getFullYear() - 30 : today.getFullYear() - 8;
  const m = String(soon.getMonth() + 1).padStart(2, '0');
  const d = String(soon.getDate()).padStart(2, '0');
  return [{ id: 'demo-birthday-1', linked_event_id: null, name: 'Sam', date: `${y}-${m}-${d}` }];
}

// `enabled` lets a caller skip birthdays entirely if it ever needs to
// (birthdays only ever exist on the family household, not per-user).
export function useBirthdays(enabled = true) {
  const { activeHouseholdId } = useHousehold();
  const { demoMode } = useAuth();
  const isDemo = demoMode || !isSupabaseConfigured;

  const demoBirthdaysRef = useRef(null);
  if (isDemo && demoBirthdaysRef.current === null) demoBirthdaysRef.current = seedDemoBirthdays();

  const [birthdays, setBirthdays] = useState(isDemo ? demoBirthdaysRef.current : []);
  const [loading, setLoading] = useState(enabled && !isDemo);

  const load = useCallback(async () => {
    if (!enabled) return;
    if (isDemo) {
      setBirthdays([...demoBirthdaysRef.current]);
      setLoading(false);
      return;
    }
    if (!activeHouseholdId) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('birthdays')
      .select('id, linked_event_id, name, date')
      .eq('household_id', activeHouseholdId);
    if (error) console.error('Could not load birthdays:', error);
    setBirthdays(data ?? []);
    setLoading(false);
  }, [enabled, isDemo, activeHouseholdId]);

  useEffect(() => {
    load();
  }, [load]);

  // Adds a birthday directly — name + date, no linked calendar event.
  async function addBirthday(name, date) {
    if (!enabled) return;
    const trimmed = (name || '').trim();
    if (!trimmed || !date) return;

    if (isDemo) {
      const current = demoBirthdaysRef.current;
      demoBirthdaysRef.current = [
        ...current,
        { id: `demo-birthday-${Date.now()}-${current.length}`, linked_event_id: null, name: trimmed, date },
      ];
      load();
      return;
    }
    if (!activeHouseholdId) return;
    await supabase.from('birthdays').insert({ household_id: activeHouseholdId, name: trimmed, date, linked_event_id: null });
    load();
  }

  // Removes a birthday directly by its own id.
  async function removeBirthday(id) {
    if (!enabled) return;
    if (isDemo) {
      demoBirthdaysRef.current = demoBirthdaysRef.current.filter((b) => b.id !== id);
      load();
      return;
    }
    await supabase.from('birthdays').delete().eq('id', id);
    load();
  }

  return { birthdays, loading, addBirthday, removeBirthday, refresh: load, today: todayKey() };
}
