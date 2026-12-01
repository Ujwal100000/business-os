create extension if not exists pgcrypto;

create table if not exists public.workspaces (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  plan text not null default 'starter',
  currency text not null default 'USD',
  created_at timestamptz not null default now()
);

create table if not exists public.memberships (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'owner',
  created_at timestamptz not null default now(),
  unique (workspace_id, user_id)
);

create table if not exists public.metrics (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  month date not null,
  revenue numeric(14,2) not null default 0,
  expenses numeric(14,2) not null default 0,
  cash numeric(14,2),
  leads integer not null default 0,
  sessions integer not null default 0,
  impressions integer not null default 0,
  note text,
  unique (workspace_id, month)
);

create table if not exists public.sites (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  name text not null,
  url text,
  index_status text not null default 'unknown',
  impressions_90d integer not null default 0,
  measurement_id text,
  created_at timestamptz not null default now()
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  title text not null,
  owner text,
  status text not null default 'open',
  due_date date,
  created_at timestamptz not null default now()
);

create or replace function public.is_member(ws uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from public.memberships m where m.workspace_id = ws and m.user_id = auth.uid());
$$;

create or replace function public.create_workspace(ws_name text) returns uuid
language plpgsql security definer set search_path = public as $$
declare new_id uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into public.workspaces (name) values (ws_name) returning id into new_id;
  insert into public.memberships (workspace_id, user_id, role) values (new_id, auth.uid(), 'owner');
  return new_id;
end;
$$;

alter table public.workspaces enable row level security;
alter table public.memberships enable row level security;
alter table public.metrics enable row level security;
alter table public.sites enable row level security;
alter table public.tasks enable row level security;

drop policy if exists ws_select on public.workspaces;
create policy ws_select on public.workspaces for select using (public.is_member(id));
drop policy if exists ws_update on public.workspaces;
create policy ws_update on public.workspaces for update using (public.is_member(id)) with check (public.is_member(id));

drop policy if exists mem_select on public.memberships;
create policy mem_select on public.memberships for select using (user_id = auth.uid() or public.is_member(workspace_id));

drop policy if exists metrics_all on public.metrics;
create policy metrics_all on public.metrics for all using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

drop policy if exists sites_all on public.sites;
create policy sites_all on public.sites for all using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

drop policy if exists tasks_all on public.tasks;
create policy tasks_all on public.tasks for all using (public.is_member(workspace_id)) with check (public.is_member(workspace_id));

grant execute on function public.create_workspace(text) to authenticated;
grant execute on function public.is_member(uuid) to authenticated;
