-- Kurze Kochanleitung, ein Schritt pro Zeile
alter table public.meals
  add column instructions text not null default '' check (char_length(instructions) <= 5000);
alter table public.meal_presets
  add column instructions text not null default '' check (char_length(instructions) <= 5000);
