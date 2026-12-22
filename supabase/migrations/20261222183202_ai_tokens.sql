-- Verbrauch, den der KI-Anbieter mit jeder Antwort meldet. Das Tageslimit steht jetzt an einer Stelle.
alter table public.ai_usage
  add column input_tokens bigint not null default 0,
  add column output_tokens bigint not null default 0;

create function public.ai_daily_limit() returns integer
language sql immutable set search_path = ''
as $$ select 20 $$;

create or replace function public.claim_ai_request() returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.ai_usage as u (day, requests)
  values ((now() at time zone 'Europe/Berlin')::date, 1)
  on conflict (day) do update set requests = u.requests + 1
    where u.requests < public.ai_daily_limit();
  return found;
end;
$$;

create function public.add_ai_tokens(input integer, output integer) returns void
language sql
security definer
set search_path = ''
as $$
  update public.ai_usage
  set input_tokens = input_tokens + greatest(input, 0), output_tokens = output_tokens + greatest(output, 0)
  where day = (now() at time zone 'Europe/Berlin')::date;
$$;

create function public.ai_usage_summary()
returns table (requests_today integer, daily_limit integer, month_requests bigint, month_input bigint, month_output bigint)
language sql
stable
security definer
set search_path = ''
as $$
  select
    coalesce(max(u.requests) filter (where u.day = t.today), 0),
    public.ai_daily_limit(),
    coalesce(sum(u.requests), 0)::bigint,
    coalesce(sum(u.input_tokens), 0)::bigint,
    coalesce(sum(u.output_tokens), 0)::bigint
  from (select (now() at time zone 'Europe/Berlin')::date as today) t
  left join public.ai_usage u on u.day >= date_trunc('month', t.today)::date;
$$;

revoke execute on function public.ai_daily_limit(), public.add_ai_tokens(integer, integer), public.ai_usage_summary()
  from public, anon;
grant execute on function public.add_ai_tokens(integer, integer), public.ai_usage_summary() to authenticated;
