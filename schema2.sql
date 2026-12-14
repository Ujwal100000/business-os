-- Business OS v2: companies, per company metrics, search, keyword, pipeline, clients, tech
create table if not exists companies (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  slug text not null,
  name text not null,
  domain text,
  industry text,
  status text default 'active',
  tagline text,
  description text,
  owner text,
  brand_color text default '#16294A',
  hq text,
  sort_order int default 0,
  created_at timestamptz default now(),
  unique (workspace_id, slug)
);

create table if not exists search_metrics (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  company_id uuid references companies(id) on delete cascade,
  month date not null,
  impressions numeric default 0,
  clicks numeric default 0,
  ctr numeric,
  avg_position numeric,
  source text default 'search_console',
  pulled_at timestamptz default now(),
  unique (company_id, month, source)
);

create table if not exists ga_metrics (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  company_id uuid references companies(id) on delete cascade,
  month date not null,
  sessions numeric default 0,
  users numeric default 0,
  pageviews numeric default 0,
  conversions numeric default 0,
  source text default 'ga4',
  pulled_at timestamptz default now(),
  unique (company_id, month, source)
);

create table if not exists keywords (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  company_id uuid references companies(id) on delete cascade,
  query text not null,
  impressions numeric default 0,
  clicks numeric default 0,
  ctr numeric,
  position numeric,
  window_start date,
  window_end date,
  pulled_at timestamptz default now(),
  unique (company_id, query, window_start)
);

create table if not exists clients (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  company_id uuid references companies(id) on delete cascade,
  name text not null,
  contact_name text,
  email text,
  plan text,
  mrr numeric default 0,
  status text default 'active',
  started_on date,
  notes text,
  created_at timestamptz default now()
);

create table if not exists leads (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  company_id uuid references companies(id) on delete cascade,
  name text,
  company text,
  email text,
  phone text,
  source text default 'pipeline',
  stage text default 'New',
  value numeric default 0,
  owner text,
  next_action text,
  created_on date default current_date,
  created_at timestamptz default now()
);

create table if not exists tech_stack (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references workspaces(id) on delete cascade,
  company_id uuid references companies(id) on delete cascade,
  category text,
  tool text,
  status text default 'in use',
  monthly_cost numeric default 0,
  notes text
);

alter table metrics add column if not exists company_id uuid references companies(id) on delete cascade;
alter table sites add column if not exists company_id uuid references companies(id) on delete cascade;
alter table tasks add column if not exists company_id uuid references companies(id) on delete cascade;

alter table companies enable row level security;
alter table search_metrics enable row level security;
alter table ga_metrics enable row level security;
alter table keywords enable row level security;
alter table clients enable row level security;
alter table leads enable row level security;
alter table tech_stack enable row level security;

drop policy if exists companies_member on companies;
create policy companies_member on companies for all using (is_member(workspace_id)) with check (is_member(workspace_id));
drop policy if exists search_metrics_member on search_metrics;
create policy search_metrics_member on search_metrics for all using (is_member(workspace_id)) with check (is_member(workspace_id));
drop policy if exists ga_metrics_member on ga_metrics;
create policy ga_metrics_member on ga_metrics for all using (is_member(workspace_id)) with check (is_member(workspace_id));
drop policy if exists keywords_member on keywords;
create policy keywords_member on keywords for all using (is_member(workspace_id)) with check (is_member(workspace_id));
drop policy if exists clients_member on clients;
create policy clients_member on clients for all using (is_member(workspace_id)) with check (is_member(workspace_id));
drop policy if exists leads_member on leads;
create policy leads_member on leads for all using (is_member(workspace_id)) with check (is_member(workspace_id));
drop policy if exists tech_stack_member on tech_stack;
create policy tech_stack_member on tech_stack for all using (is_member(workspace_id)) with check (is_member(workspace_id));

create index if not exists companies_ws on companies(workspace_id);
create index if not exists search_metrics_company on search_metrics(company_id, month);
create index if not exists ga_metrics_company on ga_metrics(company_id, month);
create index if not exists keywords_company on keywords(company_id, impressions desc);
create index if not exists leads_company on leads(company_id, source);

/* Forms: inbound website request forms and, later, forms we submit on a
   company's behalf. Same company scoping and RLS as every other table. */
create table if not exists forms (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null,
  company_id uuid not null,
  business text,
  website text,
  contact_name text,
  email text,
  phone text,
  service text,
  form_name text,
  form_url text,
  direction text not null default 'inbound',
  status text not null default 'New',
  message text,
  notes text,
  submitted_on date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table forms enable row level security;
drop policy if exists forms_member on forms;
create policy forms_member on forms for all using (is_member(workspace_id)) with check (is_member(workspace_id));
create index if not exists forms_company on forms(company_id, created_at desc);
