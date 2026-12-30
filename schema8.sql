-- Bank details by country for the payroll form (2026-12-30)
alter table public.payroll_details
  add column if not exists bank_country text,
  add column if not exists routing_number text,
  add column if not exists bank_account_name text,
  add column if not exists bank_code text,
  add column if not exists swift_code text;

alter table public.payroll_details
  drop constraint if exists payroll_details_bank_country_check;

alter table public.payroll_details
  add constraint payroll_details_bank_country_check
  check (bank_country is null or bank_country in ('CA', 'US', 'PH'));
