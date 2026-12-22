-- Wiederverwendbare Mahlzeiten. Ein Gericht gilt als gemerkt, wenn es ein Preset mit demselben Namen gibt.
create table public.meal_presets (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  ingredients jsonb not null default '[]' check (jsonb_typeof(ingredients) = 'array')
);
create unique index meal_presets_name_idx on public.meal_presets (user_id, lower(btrim(name)));
alter table public.meal_presets enable row level security;
create policy "own rows" on public.meal_presets for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.meal_presets from anon;
grant select, insert, update, delete on public.meal_presets to authenticated;
alter publication supabase_realtime add table public.meal_presets;
