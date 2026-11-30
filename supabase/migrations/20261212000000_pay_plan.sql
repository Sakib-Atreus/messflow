-- MessFlow: payment schedule for stopping meals (replaces "meal money finished" as the reason to stop).
--
-- Each member can have a monthly meal target (set by the manager, e.g. 3,000 or 3,500). Each mess sets its
-- deadlines and meal steps (defaults: by the 7th all dues; by the 10th dues + 1,000 for meals; by the 15th
-- dues + 2,000; by the 20th dues + the full meal target). The morning after a deadline (7 AM), a member who
-- hasn't paid enough has their meals stopped (same stop as before). Members without a target are never stopped.

alter table public.mess_members
  add column if not exists meal_target numeric(12,2) check (meal_target is null or meal_target >= 0);

alter table public.messes
  add column if not exists pay_due_day      smallint      not null default 7,
  add column if not exists pay_step1_day    smallint      not null default 10,
  add column if not exists pay_step1_amount numeric(12,2) not null default 1000 check (pay_step1_amount >= 0),
  add column if not exists pay_step2_day    smallint      not null default 15,
  add column if not exists pay_step2_amount numeric(12,2) not null default 2000 check (pay_step2_amount >= 0),
  add column if not exists pay_full_day     smallint      not null default 20;

-- deadlines in order, within every month (28 exists in every month)
alter table public.messes add constraint messes_pay_days_order check (
  pay_due_day >= 1 and pay_due_day < pay_step1_day and pay_step1_day < pay_step2_day
  and pay_step2_day < pay_full_day and pay_full_day <= 28
);
