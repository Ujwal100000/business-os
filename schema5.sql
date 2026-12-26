-- Business OS v5: one headline KPI per person, with the dates it is measured against
create table if not exists public.staff_kpis (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  person_name text,
  job_role text,
  kpi_label text not null default 'Main KPI',
  kpi_unit text not null default 'usd' check (kpi_unit in ('usd', 'count', 'pct')),
  why text,
  start_date date default current_date,
  current_value numeric not null default 0,
  current_note text,
  milestones jsonb not null default '[]'::jsonb,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists staff_kpis_person_idx on public.staff_kpis (workspace_id, lower(email));
create index if not exists staff_kpis_ws_idx on public.staff_kpis (workspace_id);

alter table public.staff_kpis enable row level security;

-- Every member can read the KPI seats in their workspace (the view only shows a person their own).
drop policy if exists staff_kpis_read on public.staff_kpis;
create policy staff_kpis_read on public.staff_kpis for select
  using (public.is_member(workspace_id));

-- Owners and admins set the KPI, the targets, the dates and the progress.
drop policy if exists staff_kpis_admin on public.staff_kpis;
create policy staff_kpis_admin on public.staff_kpis for all
  using (public.is_ws_admin(workspace_id))
  with check (public.is_ws_admin(workspace_id));

grant all on public.staff_kpis to authenticated;
