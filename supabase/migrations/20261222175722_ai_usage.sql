-- Tageslimit für KI-Vorschläge. Es gilt für das ganze Projekt, damit auch viele Konten die Kosten nicht erhöhen können.
create table public.ai_usage (
  day date primary key,
  requests integer not null
);
alter table public.ai_usage enable row level security;
revoke all on public.ai_usage from anon, authenticated;

-- Zählt eine Anfrage und meldet, ob sie noch erlaubt ist. Nur darüber ist die Tabelle erreichbar.
create function public.claim_ai_request() returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  daily_limit constant integer := 20;
begin
  insert into public.ai_usage as u (day, requests)
  values ((now() at time zone 'Europe/Berlin')::date, 1)
  on conflict (day) do update set requests = u.requests + 1
    where u.requests < daily_limit;
  return found;
end;
$$;
revoke execute on function public.claim_ai_request() from public, anon;
grant execute on function public.claim_ai_request() to authenticated;
