-- Account type is an admin decision, made when access is given.
alter table public.team_members add column if not exists pay_type text check (pay_type in ('employee','contractor'));
