-- Gestrichene Tage, zum Beispiel bei Abwesenheit. Ihre Mahlzeiten und Aufgaben bleiben gespeichert.
create table public.skipped_days (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  primary key (user_id, date)
);
alter table public.skipped_days enable row level security;
create policy "own rows" on public.skipped_days for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.skipped_days from anon;
grant select, insert, update, delete on public.skipped_days to authenticated;
alter publication supabase_realtime add table public.skipped_days;
