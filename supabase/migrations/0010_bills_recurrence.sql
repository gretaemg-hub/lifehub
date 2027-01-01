
-- ============================================================
-- BILLS — ANNUAL RECURRENCE
--
-- Bills could only be "repeats monthly" or one-off (0009_bills.sql's
-- boolean `recurring` column). This replaces that with a three-way
-- `recurrence` ('none' | 'monthly' | 'annual') so a bill like car
-- insurance or a yearly subscription can roll forward a year at a
-- time instead of either vanishing into Paid history or (wrongly)
-- coming back every month.
--
-- Existing rows are backfilled from their old boolean value before
-- it's dropped: recurring=true -> 'monthly' (the only recurring
-- option that existed before this migration), recurring=false ->
-- 'none'.
-- ============================================================
 
alter table bills
  add column recurrence text not null default 'monthly'
    check (recurrence in ('none', 'monthly', 'annual'));
 
update bills set recurrence = case when recurring then 'monthly' else 'none' end;
 
alter table bills drop column recurring;
 
