-- Email sequences (2026-12-31)
-- A reusable sequence of emails, each step made of sections the AI writes per
-- business and sections that stay fixed, sent one step at a time to ticked
-- leads. One lead is only ever in one active sequence at a time.

create table if not exists public.email_sequences (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  company_id uuid references public.companies(id) on delete set null,
  name text not null,
  status text not null default 'active' check (status in ('active', 'paused')),
  from_name text not null default 'Steven',
  from_email text not null default 'clientsuccess@agiele.com',
  reply_to text not null default 'clientsuccess@agiele.com',
  sender_title text not null default 'Sales and Marketing Analyst',
  sender_company text not null default 'Agiele Finance',
  sender_site text not null default 'finance.agiele.com',
  sender_phone text not null default '(628) 800-6840',
  sender_address text not null default '3553 Tyco Dr, Riverside, CA 92501',
  cta_url text not null default 'https://calendly.com/clientsuccess-agiele/30min',
  ai_context text,
  daily_cap integer not null default 25,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.email_steps (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  sequence_id uuid not null references public.email_sequences(id) on delete cascade,
  position integer not null,
  day_offset integer not null default 0,
  subject text not null default '',
  blocks jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  unique (sequence_id, position)
);

create table if not exists public.sequence_enrollments (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  sequence_id uuid not null references public.email_sequences(id) on delete cascade,
  lead_id uuid references public.leads(id) on delete set null,
  email text not null,
  first_name text,
  company_name text,
  status text not null default 'active' check (status in ('active', 'done', 'stopped', 'unsubscribed')),
  step_position integer not null default 1,
  next_send_on date,
  stopped_reason text,
  created_by text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (sequence_id, email)
);

create table if not exists public.sequence_sends (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  sequence_id uuid not null references public.email_sequences(id) on delete cascade,
  enrollment_id uuid not null references public.sequence_enrollments(id) on delete cascade,
  step_position integer not null,
  to_email text not null,
  subject text,
  body_text text,
  body_html text,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  scheduled_for timestamptz,
  sent_at timestamptz,
  provider_id text,
  error text,
  created_at timestamptz not null default now(),
  unique (enrollment_id, step_position)
);

create table if not exists public.email_suppressions (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  reason text not null default 'unsubscribe',
  created_at timestamptz not null default now(),
  unique (workspace_id, email)
);

-- Days no email goes out: weekends are handled in code, holidays are listed here.
create table if not exists public.email_holidays (
  day date primary key,
  country text not null default 'US',
  name text not null
);

alter table public.email_sequences enable row level security;
alter table public.email_steps enable row level security;
alter table public.sequence_enrollments enable row level security;
alter table public.sequence_sends enable row level security;
alter table public.email_suppressions enable row level security;
alter table public.email_holidays enable row level security;

drop policy if exists email_sequences_admin on public.email_sequences;
create policy email_sequences_admin on public.email_sequences
  for all using (public.is_ws_admin(workspace_id)) with check (public.is_ws_admin(workspace_id));
drop policy if exists email_sequences_read on public.email_sequences;
create policy email_sequences_read on public.email_sequences
  for select using (public.is_member(workspace_id));

drop policy if exists email_steps_admin on public.email_steps;
create policy email_steps_admin on public.email_steps
  for all using (public.is_ws_admin(workspace_id)) with check (public.is_ws_admin(workspace_id));
drop policy if exists email_steps_read on public.email_steps;
create policy email_steps_read on public.email_steps
  for select using (public.is_member(workspace_id));

drop policy if exists sequence_enrollments_admin on public.sequence_enrollments;
create policy sequence_enrollments_admin on public.sequence_enrollments
  for all using (public.is_ws_admin(workspace_id)) with check (public.is_ws_admin(workspace_id));
drop policy if exists sequence_enrollments_read on public.sequence_enrollments;
create policy sequence_enrollments_read on public.sequence_enrollments
  for select using (public.is_member(workspace_id));

drop policy if exists sequence_sends_admin on public.sequence_sends;
create policy sequence_sends_admin on public.sequence_sends
  for all using (public.is_ws_admin(workspace_id)) with check (public.is_ws_admin(workspace_id));
drop policy if exists sequence_sends_read on public.sequence_sends;
create policy sequence_sends_read on public.sequence_sends
  for select using (public.is_member(workspace_id));

drop policy if exists email_suppressions_admin on public.email_suppressions;
create policy email_suppressions_admin on public.email_suppressions
  for all using (public.is_ws_admin(workspace_id)) with check (public.is_ws_admin(workspace_id));
drop policy if exists email_suppressions_read on public.email_suppressions;
create policy email_suppressions_read on public.email_suppressions
  for select using (public.is_member(workspace_id));

drop policy if exists email_holidays_read on public.email_holidays;
create policy email_holidays_read on public.email_holidays
  for select using (true);

-- US federal and Canadian federal holidays, 2026 to 2028.
insert into public.email_holidays (day, country, name) values
  ('2026-01-01', 'US', 'New Year''s Day'),
  ('2026-01-19', 'US', 'Martin Luther King Jr. Day'),
  ('2026-02-16', 'US', 'Washington''s Birthday'),
  ('2026-05-25', 'US', 'Memorial Day'),
  ('2026-06-19', 'US', 'Juneteenth'),
  ('2026-07-03', 'US', 'Independence Day (observed)'),
  ('2026-09-07', 'US', 'Labor Day'),
  ('2026-10-12', 'US', 'Columbus Day'),
  ('2026-11-11', 'US', 'Veterans Day'),
  ('2026-11-26', 'US', 'Thanksgiving Day'),
  ('2026-12-25', 'US', 'Christmas Day'),
  ('2027-01-01', 'US', 'New Year''s Day'),
  ('2027-01-18', 'US', 'Martin Luther King Jr. Day'),
  ('2027-02-15', 'US', 'Washington''s Birthday'),
  ('2027-05-31', 'US', 'Memorial Day'),
  ('2027-06-18', 'US', 'Juneteenth (observed)'),
  ('2027-07-05', 'US', 'Independence Day (observed)'),
  ('2027-09-06', 'US', 'Labor Day'),
  ('2027-10-11', 'US', 'Columbus Day'),
  ('2027-11-11', 'US', 'Veterans Day'),
  ('2027-11-25', 'US', 'Thanksgiving Day'),
  ('2027-12-24', 'US', 'Christmas Day (observed)'),
  ('2027-12-31', 'US', 'New Year''s Day (observed)'),
  ('2028-01-17', 'US', 'Martin Luther King Jr. Day'),
  ('2028-02-21', 'US', 'Washington''s Birthday'),
  ('2028-05-29', 'US', 'Memorial Day'),
  ('2028-06-19', 'US', 'Juneteenth'),
  ('2028-07-04', 'US', 'Independence Day'),
  ('2028-09-04', 'US', 'Labor Day'),
  ('2028-10-09', 'US', 'Columbus Day'),
  ('2028-11-10', 'US', 'Veterans Day (observed)'),
  ('2028-11-23', 'US', 'Thanksgiving Day'),
  ('2028-12-25', 'US', 'Christmas Day'),
  ('2026-04-03', 'CA', 'Good Friday'),
  ('2026-05-18', 'CA', 'Victoria Day'),
  ('2026-07-01', 'CA', 'Canada Day'),
  ('2026-09-30', 'CA', 'National Day for Truth and Reconciliation'),
  ('2026-10-12', 'CA', 'Thanksgiving'),
  ('2026-11-11', 'CA', 'Remembrance Day'),
  ('2026-12-28', 'CA', 'Boxing Day (observed)'),
  ('2027-03-26', 'CA', 'Good Friday'),
  ('2027-05-24', 'CA', 'Victoria Day'),
  ('2027-07-01', 'CA', 'Canada Day'),
  ('2027-09-30', 'CA', 'National Day for Truth and Reconciliation'),
  ('2027-10-11', 'CA', 'Thanksgiving'),
  ('2027-12-27', 'CA', 'Christmas Day (observed)'),
  ('2027-12-28', 'CA', 'Boxing Day (observed)'),
  ('2028-01-03', 'CA', 'New Year''s Day (observed)'),
  ('2028-04-14', 'CA', 'Good Friday'),
  ('2028-05-22', 'CA', 'Victoria Day'),
  ('2028-07-03', 'CA', 'Canada Day (observed)'),
  ('2028-10-02', 'CA', 'National Day for Truth and Reconciliation (observed)'),
  ('2028-10-09', 'CA', 'Thanksgiving'),
  ('2028-11-13', 'CA', 'Remembrance Day (observed)'),
  ('2028-12-25', 'CA', 'Christmas Day'),
  ('2028-12-26', 'CA', 'Boxing Day')
on conflict (day) do nothing;
