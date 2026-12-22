-- Jede Zeile gehört einem Konto. Alle Geräte eines Haushalts melden sich mit demselben Konto an.

create table public.shopping_lists (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

create table public.shopping_items (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  list_id bigint not null,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  amount double precision check (amount > 0),
  unit text not null default '',
  done boolean not null default false,
  -- Der zusammengesetzte Schlüssel verhindert Verweise auf Listen fremder Konten.
  foreign key (list_id, user_id) references public.shopping_lists (id, user_id) on delete cascade
);
create index shopping_items_list_idx on public.shopping_items (list_id, user_id);

create table public.tasks (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  title text not null check (char_length(btrim(title)) between 1 and 200),
  notes text not null default '' check (char_length(notes) <= 5000),
  done boolean not null default false,
  list_id bigint,
  foreign key (list_id, user_id) references public.shopping_lists (id, user_id) on delete set null (list_id)
);
create index tasks_day_idx on public.tasks (user_id, date);
create index tasks_list_idx on public.tasks (list_id, user_id);

create table public.meals (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  date date not null,
  time time(0) not null,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  -- [{ "name": "Mehl", "amount": 500, "unit": "g" }], amount darf null sein
  ingredients jsonb not null default '[]' check (jsonb_typeof(ingredients) = 'array'),
  done boolean not null default false
);
create index meals_day_idx on public.meals (user_id, date);

alter table public.shopping_lists enable row level security;
alter table public.shopping_items enable row level security;
alter table public.tasks enable row level security;
alter table public.meals enable row level security;

create policy "own rows" on public.shopping_lists for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.shopping_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.tasks for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "own rows" on public.meals for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Neue Supabase-Projekte geben Tabellen nicht mehr automatisch für die API frei.
revoke all on public.shopping_lists, public.shopping_items, public.tasks, public.meals from anon;
grant select, insert, update, delete
  on public.shopping_lists, public.shopping_items, public.tasks, public.meals to authenticated;

-- Liste, Artikel und die optionale Aufgabe entstehen zusammen oder gar nicht.
create function public.create_shopping_list(
  list_name text,
  items jsonb,
  task_date date default null,
  task_title text default null
) returns bigint
language plpgsql
security invoker
set search_path = ''
as $$
declare
  new_id bigint;
begin
  insert into public.shopping_lists (name) values (list_name) returning id into new_id;

  insert into public.shopping_items (list_id, name, amount, unit)
  select new_id, i.name, i.amount, coalesce(i.unit, '')
  from jsonb_to_recordset(items) as i (name text, amount double precision, unit text);

  if task_date is not null then
    insert into public.tasks (date, title, list_id)
    values (task_date, coalesce(task_title, list_name), new_id);
  end if;

  return new_id;
end;
$$;
revoke execute on function public.create_shopping_list(text, jsonb, date, text) from public, anon;
grant execute on function public.create_shopping_list(text, jsonb, date, text) to authenticated;

-- Live-Abgleich zwischen den Geräten
alter publication supabase_realtime
  add table public.shopping_lists, public.shopping_items, public.tasks, public.meals;
