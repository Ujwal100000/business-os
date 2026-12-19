-- Business OS v4: onboarding checklists, one admin side and one employee side per new person
create table if not exists public.onboarding_tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  side text not null default 'employee' check (side in ('admin', 'employee')),
  title text not null,
  detail text,
  status text not null default 'open' check (status in ('open', 'done')),
  done_at timestamptz,
  done_by text,
  position int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists onboarding_tasks_email_idx on public.onboarding_tasks (workspace_id, lower(email));

alter table public.onboarding_tasks enable row level security;

-- Owners and admins see both sides for everyone. A member sees only their own rows.
drop policy if exists onboarding_read on public.onboarding_tasks;
create policy onboarding_read on public.onboarding_tasks for select
  using (public.is_member(workspace_id) and (
    public.is_ws_admin(workspace_id)
    or lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  ));

-- Owners and admins add, edit and remove steps for anyone.
drop policy if exists onboarding_admin on public.onboarding_tasks;
create policy onboarding_admin on public.onboarding_tasks for all
  using (public.is_ws_admin(workspace_id))
  with check (public.is_ws_admin(workspace_id));

-- A member may only tick their own employee steps, nothing else.
drop policy if exists onboarding_self on public.onboarding_tasks;
create policy onboarding_self on public.onboarding_tasks for update
  using (public.is_member(workspace_id) and lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')) and side = 'employee')
  with check (public.is_member(workspace_id) and lower(email) = lower(coalesce(auth.jwt() ->> 'email', '')) and side = 'employee');

grant all on public.onboarding_tasks to authenticated;