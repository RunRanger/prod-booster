-- Bestand an Lebensmitteln. Mengen stehen immer in g, ml oder der ursprünglichen Einheit.
-- amount null heißt „vorhanden, Menge unbekannt“, amount 0 heißt „vermutlich leer, noch nicht bestätigt“.

-- Dieselbe Regel wie ingredientKey in shared/ingredients.ts: „Karotte“ und „Karotten“ sind dasselbe.
create function public.ingredient_key(name text) returns text
language sql immutable strict set search_path = ''
as $$ select regexp_replace(lower(btrim(name)), 'n$', '') $$;

create function public.base_unit(unit text) returns text
language sql immutable set search_path = ''
as $$ select case when unit = 'kg' then 'g' when unit in ('cl', 'l') then 'ml' else coalesce(unit, '') end $$;

create function public.base_amount(amount double precision, unit text) returns double precision
language sql immutable set search_path = ''
as $$ select amount * case when unit in ('kg', 'l') then 1000 when unit = 'cl' then 10 else 1 end $$;

create table public.stock_items (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 200),
  amount double precision check (amount >= 0),
  unit text not null default '',
  -- Nach dem Kochen unklar: leer geworden oder in einer anderen Einheit verbraucht
  needs_check boolean not null default false
);
create unique index stock_items_key_idx on public.stock_items (user_id, public.ingredient_key(name), unit);
alter table public.stock_items enable row level security;
create policy "own rows" on public.stock_items for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.stock_items from anon;
grant select, insert, update, delete on public.stock_items to authenticated;
alter publication supabase_realtime add table public.stock_items;

-- Was beim Abhaken abgezogen wurde, damit es sich genau zurücknehmen lässt.
alter table public.meals add column deducted jsonb not null default '[]' check (jsonb_typeof(deducted) = 'array');

-- Nimmt Artikel auf. Bekannte Mengen werden addiert oder mit replace_existing ersetzt.
create function public.add_stock(items jsonb, replace_existing boolean default false) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  item record;
begin
  if replace_existing then
    delete from public.stock_items s
    using jsonb_to_recordset(items) as i (name text, amount double precision)
    where public.ingredient_key(s.name) = public.ingredient_key(i.name) and i.amount is not null;
  end if;

  for item in
    select btrim(i.name) as name, public.ingredient_key(i.name) as key,
      public.base_amount(i.amount, i.unit) as amount, public.base_unit(i.unit) as unit
    from jsonb_to_recordset(items) as i (name text, amount double precision, unit text)
  loop
    if item.amount is null then
      delete from public.stock_items s where public.ingredient_key(s.name) = item.key and s.amount = 0;
      update public.stock_items s set needs_check = false
      where public.ingredient_key(s.name) = item.key and s.amount is null;
      if not exists (select 1 from public.stock_items s where public.ingredient_key(s.name) = item.key) then
        insert into public.stock_items (name) values (item.name);
      end if;
    else
      delete from public.stock_items s
      where public.ingredient_key(s.name) = item.key
        and (s.amount is null or (s.amount = 0 and s.unit <> item.unit));
      insert into public.stock_items as s (name, amount, unit) values (item.name, item.amount, item.unit)
      on conflict (user_id, public.ingredient_key(name), unit)
        do update set amount = s.amount + excluded.amount, needs_check = false;
    end if;
  end loop;
end;
$$;

-- Ändert einen Artikel von Hand. Trifft der neue Name einen vorhandenen Artikel, werden beide zusammengelegt.
create function public.replace_stock_item(item_id bigint, item jsonb) returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  delete from public.stock_items where id = item_id;
  perform public.add_stock(jsonb_build_array(item));
end;
$$;

-- Hakt eine Mahlzeit ab und zieht ihre Zutaten vom Bestand ab, oder macht beides rückgängig.
create function public.set_meal_done(meal_id bigint, is_done boolean) returns void
language plpgsql security invoker set search_path = ''
as $$
declare
  meal public.meals;
  need record;
  item public.stock_items;
  used double precision;
  remaining double precision;
  deductions jsonb := '[]';
begin
  -- Die Sperre verhindert doppeltes Abziehen, wenn zwei Geräte gleichzeitig abhaken.
  select * into meal from public.meals where id = meal_id for update;
  if not found or meal.done = is_done then
    return;
  end if;

  if is_done then
    for need in
      select public.ingredient_key(i.name) as key, public.base_unit(i.unit) as unit,
        sum(public.base_amount(i.amount, i.unit)) as amount
      from jsonb_to_recordset(meal.ingredients) as i (name text, amount double precision, unit text)
      where i.amount > 0
      group by 1, 2
    loop
      select * into item from public.stock_items s
      where public.ingredient_key(s.name) = need.key and s.unit = need.unit and s.amount > 0
      for update;
      if found then
        used := least(item.amount, need.amount);
        -- Gerundet, damit bei Kommazahlen kein winziger Rest übrig bleibt.
        remaining := round((item.amount - used)::numeric, 3);
        update public.stock_items s
        set amount = remaining, needs_check = s.needs_check or remaining = 0
        where s.id = item.id;
        deductions := deductions || jsonb_build_object('name', item.name, 'amount', used, 'unit', item.unit);
      else
        -- Menge unbekannt oder in einer anderen Einheit: Ob es noch reicht, weiß nur der Mensch.
        update public.stock_items s set needs_check = true
        where public.ingredient_key(s.name) = need.key and (s.amount is null or s.amount > 0);
      end if;
    end loop;
  else
    perform public.add_stock(meal.deducted);
  end if;

  update public.meals set done = is_done, deducted = deductions where id = meal_id;
end;
$$;

revoke execute on function public.ingredient_key(text), public.base_unit(text), public.base_amount(double precision, text),
  public.add_stock(jsonb, boolean), public.replace_stock_item(bigint, jsonb), public.set_meal_done(bigint, boolean)
  from public, anon;
grant execute on function public.ingredient_key(text), public.base_unit(text), public.base_amount(double precision, text),
  public.add_stock(jsonb, boolean), public.replace_stock_item(bigint, jsonb), public.set_meal_done(bigint, boolean)
  to authenticated;
