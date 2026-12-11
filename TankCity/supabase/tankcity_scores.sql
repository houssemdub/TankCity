-- Run this once in the Supabase SQL Editor for project xiixeznkfzhntwdaxosz
-- Creates the global Top 10 scoreboard table, RLS policies, and upsert RPC for TankCity.

create table if not exists public.tankcity_scores (
  name text primary key check (char_length(name) between 1 and 12),
  score integer not null check (score > 0 and score % 100 = 0),
  stage integer not null default 1 check (stage >= 1),
  cheated boolean not null default false,
  updated_at timestamptz not null default now()
);

alter table public.tankcity_scores enable row level security;

drop policy if exists "Public read clean tankcity scores" on public.tankcity_scores;
create policy "Public read clean tankcity scores"
  on public.tankcity_scores
  for select
  to anon, authenticated
  using (cheated = false);

create or replace function public.submit_tankcity_score(
  p_name text,
  p_score integer,
  p_stage integer default 1,
  p_cheated boolean default false
)
returns table (
  name text,
  score integer,
  stage integer,
  updated_at timestamptz
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_name text;
begin
  if p_cheated then
    return query
      select s.name, s.score, s.stage, s.updated_at
      from public.tankcity_scores s
      where s.cheated = false
      order by s.score desc, s.updated_at asc
      limit 10;
    return;
  end if;

  v_name := upper(left(trim(coalesce(p_name, '')), 12));
  if char_length(v_name) = 0 or p_score is null or p_score <= 0 or (p_score % 100) <> 0 then
    return query
      select s.name, s.score, s.stage, s.updated_at
      from public.tankcity_scores s
      where s.cheated = false
      order by s.score desc, s.updated_at asc
      limit 10;
    return;
  end if;

  insert into public.tankcity_scores (name, score, stage, cheated, updated_at)
  values (v_name, p_score, greatest(1, coalesce(p_stage, 1)), false, now())
  on conflict (name) do update
    set score = excluded.score,
        stage = excluded.stage,
        updated_at = now()
    where excluded.score > public.tankcity_scores.score;

  return query
    select s.name, s.score, s.stage, s.updated_at
    from public.tankcity_scores s
    where s.cheated = false
    order by s.score desc, s.updated_at asc
    limit 10;
end;
$$;

grant execute on function public.submit_tankcity_score(text, integer, integer, boolean) to anon, authenticated;
