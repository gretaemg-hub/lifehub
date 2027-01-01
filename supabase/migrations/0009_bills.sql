-- ============================================================
-- BILLS & RENT DUE
--
-- A shared household list of bills (rent, utilities, subscriptions,
-- anything with a due date and an amount). Same RLS shape as every
-- other shared household table (tasks, homework_items,
-- shopping_items, ...): any member can read/write, gated only by
-- is_household_member() (defined in 0001_init.sql).
--
-- `recurring` drives what "marking paid" actually does (handled in
-- useBills.js, not here): a recurring bill (rent, a subscription)
-- rolls its due_date forward a month and goes straight back to
-- unpaid, the same "stays on the list, just resets" idea the demo
-- already uses for repeating shopping-list items — you never have to
-- re-add rent every month. A one-off bill instead gets tucked into a
-- collapsed "Paid" history, same shape as Homework's Completed list.
-- ============================================================

create table bills (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  name         text not null,
  amount       numeric(10, 2),
  due_date     date not null,
  recurring    boolean not null default true,
  paid         boolean not null default false,
  created_by   uuid references auth.users(id) on delete set null,
  created_at   timestamptz not null default now()
);

alter table bills enable row level security;

create policy "bills_all_household_members"
  on bills for all
  using (is_household_member(household_id))
  with check (is_household_member(household_id));

create index bills_household_id_idx on bills (household_id);
