-- KPI seats: a member reads only their own row (2026-12-30)
-- Owners and admins keep every seat in the workspace.
drop policy if exists staff_kpis_read on public.staff_kpis;

create policy staff_kpis_read on public.staff_kpis
  for select using (
    public.is_ws_admin(workspace_id)
    or (
      public.is_member(workspace_id)
      and lower(coalesce(email, '')) = lower(coalesce((auth.jwt() ->> 'email'), ''))
    )
  );
