-- ============================================================
-- HOUSEHOLD TASKS
--
-- A shared to-do/assignment board, one column per household member.
-- Every task belongs to exactly one member's column (assigned_to) —
-- that's either yourself (a personal to-do you added for your own
-- list) or someone else (a task you handed off to them).
-- assigned_by records who created it, separately from assigned_to,
-- so an assignee can see who gave them the task; when you add your
-- own to-do, assigned_by = assigned_to = you, and the UI skips
-- showing "assigned by yourself" in that case.
--
-- Same RLS shape as every other shared household table (homework_
-- items, shopping_items, ...): any member can read/write, gated only
-- by is_household_member() (defined in 0001_init.sql).
--
-- FK actions, not a delete_own_account() change: a task only makes
-- sense to keep if the member it's assigned TO still exists (no
-- column left to show it under otherwise), so assigned_to cascades.
-- assigned_by is just attribution — if that person's account goes,
-- the task survives for its assignee, it just loses the "assigned
-- by" credit (set null), mirroring how shopping_items.added_by /
-- homework_items.created_by are handled.
-- ============================================================

create table tasks (
  id           uuid primary key default gen_random_uuid(),
  household_id uuid not null references households(id) on delete cascade,
  title        text not null,
  description  text not null default '',
  assigned_to  uuid not null references auth.users(id) on delete cascade,
  assigned_by  uuid references auth.users(id) on delete set null,
  priority     text not null default 'normal' check (priority in ('low', 'normal', 'high')),
  due_date     date,
  completed    boolean not null default false,
  created_at   timestamptz not null default now()
);

alter table tasks enable row level security;

create policy "tasks_all_household_members"
  on tasks for all
  using (is_household_member(household_id))
  with check (is_household_member(household_id));

create index tasks_household_id_idx on tasks (household_id);
