-- Business OS v6: payroll details, filled in by the person on their own payroll step.
-- Read: the person the row belongs to, and the workspace owner/admin
-- (ujwaltimilsina1000@gmail.com is the owner of the Agiele workspace).
-- Write: the person themselves only. Delete: owner/admin.
create table if not exists public.payroll_details (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.workspaces(id) on delete cascade,
  email text not null,
  account_type text check (account_type in ('employee', 'contractor')),
  legal_first_name text,
  legal_last_name text,
  sin text,
  date_of_birth date,
  address_unit text,
  address_street text,
  address_city text,
  address_region text,
  address_postal text,
  address_country text,
  phone text,
  personal_email text,
  bank_name text,
  transit_number text,
  institution_number text,
  account_number text,
  void_cheque_path text,
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint payroll_details_ws_email_key unique (workspace_id, email)
);

create unique index if not exists payroll_details_person_idx on public.payroll_details (workspace_id, lower(email));
create index if not exists payroll_details_ws_idx on public.payroll_details (workspace_id);

alter table public.payroll_details enable row level security;
revoke all on public.payroll_details from anon;
grant select, insert, update, delete on public.payroll_details to authenticated;
grant all on public.payroll_details to service_role;

drop policy if exists payroll_details_read on public.payroll_details;
create policy payroll_details_read on public.payroll_details for select to authenticated
  using (
    public.is_member(workspace_id) and (
      lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      or public.is_ws_admin(workspace_id)
      or lower(coalesce(auth.jwt() ->> 'email', '')) = 'ujwaltimilsina1000@gmail.com'
    )
  );

drop policy if exists payroll_details_self_insert on public.payroll_details;
create policy payroll_details_self_insert on public.payroll_details for insert to authenticated
  with check (
    public.is_member(workspace_id)
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists payroll_details_self_update on public.payroll_details;
create policy payroll_details_self_update on public.payroll_details for update to authenticated
  using (
    public.is_member(workspace_id) and (
      lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      or public.is_ws_admin(workspace_id)
    )
  )
  with check (
    public.is_member(workspace_id) and (
      lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
      or public.is_ws_admin(workspace_id)
    )
  );

drop policy if exists payroll_details_admin_delete on public.payroll_details;
create policy payroll_details_admin_delete on public.payroll_details for delete to authenticated
  using (public.is_ws_admin(workspace_id));

-- Private bucket for the void cheque or bank letter photo. Path:
--   {workspace_id}/payroll/{email}/{timestamp}-{file}
-- Only the person the file belongs to and the workspace owner/admin can read it.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('payroll-docs', 'payroll-docs', false, 10485760,
        array['image/png', 'image/jpeg', 'image/webp', 'application/pdf'])
on conflict (id) do nothing;

drop policy if exists payroll_docs_read on storage.objects;
create policy payroll_docs_read on storage.objects for select to authenticated
  using (
    bucket_id = 'payroll-docs'
    and exists (
      select 1 from public.memberships m
      where m.user_id = auth.uid()
        and m.workspace_id::text = (storage.foldername(name))[1]
    )
    and (
      lower((storage.foldername(name))[3]) = lower(coalesce(auth.jwt() ->> 'email', ''))
      or exists (
        select 1 from public.memberships m
        where m.user_id = auth.uid()
          and m.workspace_id::text = (storage.foldername(name))[1]
          and m.role in ('owner', 'admin')
      )
    )
  );

drop policy if exists payroll_docs_insert on storage.objects;
create policy payroll_docs_insert on storage.objects for insert to authenticated
  with check (
    bucket_id = 'payroll-docs'
    and exists (
      select 1 from public.memberships m
      where m.user_id = auth.uid()
        and m.workspace_id::text = (storage.foldername(name))[1]
    )
    and lower((storage.foldername(name))[3]) = lower(coalesce(auth.jwt() ->> 'email', ''))
  );

drop policy if exists payroll_docs_delete on storage.objects;
create policy payroll_docs_delete on storage.objects for delete to authenticated
  using (
    bucket_id = 'payroll-docs'
    and exists (
      select 1 from public.memberships m
      where m.user_id = auth.uid()
        and m.workspace_id::text = (storage.foldername(name))[1]
        and m.role in ('owner', 'admin')
    )
  );
