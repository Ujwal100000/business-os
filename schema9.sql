-- Onboarding steps per company and per position (2026-12-30)
-- A person's position is one of four departments, picked on Team.
alter table public.team_members
  add column if not exists department text;

alter table public.team_members
  drop constraint if exists team_members_department_check;

alter table public.team_members
  add constraint team_members_department_check
  check (department is null or department in ('sales', 'marketing', 'finance', 'tech'));

-- Marks a checklist step that came from the workflow template, so applying the
-- template later can refresh those steps and leave hand added steps alone.
alter table public.onboarding_tasks
  add column if not exists tpl_key text;
