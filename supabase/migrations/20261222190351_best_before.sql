-- Mindesthaltbarkeit. Bei mehreren Packungen eines Artikels zählt das früheste Datum.
alter table public.stock_items
  add column best_before date,
  -- Geschätzt, nicht von der Packung abgelesen
  add column best_before_estimated boolean not null default false;

create or replace function public.add_stock(items jsonb, replace_existing boolean default false) returns void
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
      public.base_amount(i.amount, i.unit) as amount, public.base_unit(i.unit) as unit,
      i."bestBefore" as best_before,
      i."bestBefore" is not null and coalesce(i."bestBeforeEstimated", false) as estimated
    from jsonb_to_recordset(items) as i
      (name text, amount double precision, unit text, "bestBefore" date, "bestBeforeEstimated" boolean)
  loop
    if item.amount is null then
      delete from public.stock_items s where public.ingredient_key(s.name) = item.key and s.amount = 0;
      update public.stock_items s set needs_check = false
      where public.ingredient_key(s.name) = item.key and s.amount is null;
      update public.stock_items s set best_before = item.best_before, best_before_estimated = item.estimated
      where public.ingredient_key(s.name) = item.key and (s.best_before is null or item.best_before < s.best_before);
      if not exists (select 1 from public.stock_items s where public.ingredient_key(s.name) = item.key) then
        insert into public.stock_items (name, best_before, best_before_estimated)
        values (item.name, item.best_before, item.estimated);
      end if;
    else
      delete from public.stock_items s
      where public.ingredient_key(s.name) = item.key
        and (s.amount is null or (s.amount = 0 and s.unit <> item.unit));
      insert into public.stock_items as s (name, amount, unit, best_before, best_before_estimated)
      values (item.name, item.amount, item.unit, item.best_before, item.estimated)
      on conflict (user_id, public.ingredient_key(name), unit) do update set
        amount = s.amount + excluded.amount,
        needs_check = false,
        best_before = case when s.amount = 0 then excluded.best_before
          else least(s.best_before, excluded.best_before) end,
        best_before_estimated = case
          when s.amount = 0 or s.best_before is null or excluded.best_before < s.best_before
            then excluded.best_before_estimated
          else s.best_before_estimated end;
    end if;
  end loop;
end;
$$;

-- Wie bisher, merkt sich zusätzlich das Datum, damit Zurücknehmen auch das wiederherstellt.
create or replace function public.set_meal_done(meal_id bigint, is_done boolean) returns void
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
        deductions := deductions || jsonb_build_object(
          'name', item.name, 'amount', used, 'unit', item.unit,
          'bestBefore', item.best_before, 'bestBeforeEstimated', item.best_before_estimated
        );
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
