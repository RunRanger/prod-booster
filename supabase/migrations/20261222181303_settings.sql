-- Vorgaben für Gerichtevorschläge, gleich auf allen Geräten eines Kontos.
create table public.settings (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  food_rules text not null default '' check (char_length(food_rules) <= 1000),
  servings integer not null default 2 check (servings between 1 and 20)
);
alter table public.settings enable row level security;
create policy "own rows" on public.settings for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.settings from anon;
grant select, insert, update, delete on public.settings to authenticated;
alter publication supabase_realtime add table public.settings;
