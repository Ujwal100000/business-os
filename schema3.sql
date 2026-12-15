create table if not exists public.icps (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  segment text,
  geography text,
  size_band text,
  pains text,
  triggers text,
  disqualifiers text,
  notes text,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists icps_company_idx on public.icps (company_id);

create table if not exists public.access_rules (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  modules text[],
  company_ids uuid[],
  updated_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  unique (workspace_id, email)
);
create index if not exists access_rules_email_idx on public.access_rules (lower(email));

create or replace function public.my_modules(ws uuid) returns text[]
language sql stable security definer set search_path = public as $$
  select modules from public.access_rules
  where workspace_id = ws and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1;
$$;

create or replace function public.my_companies(ws uuid) returns uuid[]
language sql stable security definer set search_path = public as $$
  select company_ids from public.access_rules
  where workspace_id = ws and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  limit 1;
$$;

create or replace function public.is_ws_admin(ws uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.memberships m
    where m.workspace_id = ws and m.user_id = auth.uid() and m.role in ('owner', 'admin')
  );
$$;

alter table public.icps enable row level security;
alter table public.access_rules enable row level security;

drop policy if exists icps_scope on public.icps;
create policy icps_scope on public.icps for all
  using (public.is_member(workspace_id) and (public.my_companies(workspace_id) is null or company_id = any (public.my_companies(workspace_id))))
  with check (public.is_member(workspace_id) and (public.my_companies(workspace_id) is null or company_id = any (public.my_companies(workspace_id))));

drop policy if exists access_read on public.access_rules;
create policy access_read on public.access_rules for select using (public.is_member(workspace_id));

drop policy if exists access_write on public.access_rules;
create policy access_write on public.access_rules for all using (public.is_ws_admin(workspace_id)) with check (public.is_ws_admin(workspace_id));

grant execute on function public.my_modules(uuid) to authenticated;
grant execute on function public.my_companies(uuid) to authenticated;
grant execute on function public.is_ws_admin(uuid) to authenticated;
grant all on public.icps to authenticated;
grant all on public.access_rules to authenticated;

select 'ok' as done;
insert into public.icps (workspace_id, company_id, name, segment, geography, size_band, pains, triggers, disqualifiers, notes)
select w.id, c.id, v.name, v.segment, v.geo, v.size, v.pains, v.trig, v.disq, v.notes
from (values
('agiele-finance','US and Canada owner operated SMBs','Professional services, trades and clinics, 2 to 50 staff','United States and Canada, cross border owners included','USD 500K to 10M annual revenue','Books months behind, no monthly numbers to run the business from, filings missed, no idea which service line actually earns','New entity or incorporation, first hire, a CRA or IRS notice, a lender or buyer asking for statements, a bad month that came as a surprise','An in house controller with a clean monthly close, or anyone shopping on price alone','Lead with the monthly close plus the call. Entry tier starts at 599 a month. Cross border work is the differentiator.'),
('agiele-ai','Service businesses drowning in admin','Accounting, law, marketing agencies and clinics with 5 to 100 staff','United States and Canada','USD 1M to 20M revenue, or five or more people doing repetitive admin','Quotes, intake, follow up and reporting done by hand, leads going cold, staff time lost copying between tools','A role they cannot fill, a competitor answering faster, a backlog of unread enquiries','Anyone who wants a chatbot and nothing else, or a business with no process to automate yet','Sell the hours back, not the technology. Scope one workflow first.'),
('agiele-marketing','Local and regional service businesses','Trades, clinics, home services, professional firms','United States and Canada','USD 500K to 5M revenue, one to five locations','Invisible in search, no content plan, leads dependent on referrals, no idea what marketing spend returns','A slow quarter, a new location, a competitor outranking them on their own service terms','Brands wanting only paid ads, or anyone expecting rankings within a month','Search and content first, reporting the owner can read.'),
('agiele-trade','Small importers, exporters and sourcing buyers','Wholesale, retail brands and manufacturers sourcing components','United States and Canada, Asia sourcing lanes','USD 1M to 25M revenue, container or LCL volume','No visibility on the supplier side, quotes that move, quality surprises on arrival, no single owner of the lane','A first container, a supplier that failed, a new product line, landed cost creeping up','Companies needing full customs brokerage or regulated goods','Sourcing and supplier vetting are fair game. No pricing on the site.'),
('agiele-saving','SMBs with avoidable recurring spend','Any services or retail business with 10 or more recurring vendors','United States and Canada','USD 1M to 20M revenue','Software, telecom, freight and payment fees that renew unwatched, no benchmark for what the same service should cost','A renewal coming up, margin pressure, an owner asking where the money went','Businesses under 10 staff, or anyone who only wants headcount cuts','Lead with the audit, not the technology.')
) as v(slug, name, segment, geo, size, pains, trig, disq, notes)
join public.workspaces w on w.name = 'Plan 99'
join public.companies c on c.slug = v.slug and c.workspace_id = w.id
where not exists (select 1 from public.icps i where i.company_id = c.id and i.name = v.name);
select count(*) as icps from public.icps;
