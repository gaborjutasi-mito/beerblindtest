-- Sör vakteszt: adatbázis séma és szerveroldali logika (Supabase / Postgres)
-- Futtasd le egyszer a Supabase SQL Editorban.
-- Minden írás security definer függvényeken keresztül megy; a kliens (anon kulcs)
-- csak a nyilvános táblákat olvashatja: games, players, submissions.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- táblák
create table if not exists public.games (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique,
  status        text not null default 'lobby' check (status in ('lobby', 'playing', 'closed')),
  current_round int  not null default 0,          -- 1-től számozva, 0 = még nem indult
  beer_count    int  not null check (beer_count between 2 and 10),
  published     boolean not null default false,
  config        jsonb not null,                    -- {country:{on,pts}, brand:{…}, type:{…}, flavor:{…}, countryScope:'game'|'all'}
  options       jsonb not null,                    -- játékosoknak: {countries:[…]|null, flavors:[…]}
  created_at    timestamptz not null default now()
);

create table if not exists public.game_secrets (
  game_id     uuid primary key references public.games(id) on delete cascade,
  admin_token uuid not null default gen_random_uuid()
);

create table if not exists public.beers (
  game_id uuid not null references public.games(id) on delete cascade,
  idx     int  not null,
  country text not null default '',
  brand   text not null default '',
  type    text not null default '',
  flavor  text not null default '',
  primary key (game_id, idx)
);

create table if not exists public.players (
  id         uuid primary key default gen_random_uuid(),
  game_id    uuid not null references public.games(id) on delete cascade,
  name       text not null check (char_length(name) between 1 and 30),
  created_at timestamptz not null default now()
);
create unique index if not exists players_name_uq on public.players (game_id, lower(name));

create table if not exists public.player_secrets (
  player_id uuid primary key references public.players(id) on delete cascade,
  secret    uuid not null default gen_random_uuid()
);

create table if not exists public.answers (
  player_id  uuid not null references public.players(id) on delete cascade,
  game_id    uuid not null references public.games(id) on delete cascade,
  round      int  not null,
  country    text not null default '',
  brand      text not null default '',
  type       text not null default '',
  flavor     text not null default '',
  updated_at timestamptz not null default now(),
  primary key (player_id, round)
);

-- Nyilvános jelzés, hogy ki adta le a tippjét az adott körben (a tipp tartalma nélkül)
create table if not exists public.submissions (
  player_id uuid not null references public.players(id) on delete cascade,
  game_id   uuid not null references public.games(id) on delete cascade,
  round     int  not null,
  primary key (player_id, round)
);

-- ---------------------------------------------------------------- jogosultságok
alter table public.games          enable row level security;
alter table public.game_secrets   enable row level security;
alter table public.beers          enable row level security;
alter table public.players        enable row level security;
alter table public.player_secrets enable row level security;
alter table public.answers        enable row level security;
alter table public.submissions    enable row level security;

drop policy if exists games_read on public.games;
create policy games_read on public.games for select using (true);
drop policy if exists players_read on public.players;
create policy players_read on public.players for select using (true);
drop policy if exists submissions_read on public.submissions;
create policy submissions_read on public.submissions for select using (true);

revoke all on public.game_secrets, public.beers, public.player_secrets, public.answers from anon, authenticated;
revoke insert, update, delete on public.games, public.players, public.submissions from anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on public.games, public.players, public.submissions to anon, authenticated;

-- Valós idejű értesítések (a törlések szűréséhez teljes replica identity kell)
alter table public.submissions replica identity full;
do $$
begin
  begin alter publication supabase_realtime add table public.games;       exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.players;     exception when duplicate_object then null; end;
  begin alter publication supabase_realtime add table public.submissions; exception when duplicate_object then null; end;
end $$;

-- ---------------------------------------------------------------- segédfüggvények
create or replace function public._norm(t text) returns text
language sql immutable as $$ select lower(btrim(coalesce(t, ''))) $$;

create or replace function public._admin_game(p_code text, p_token uuid) returns public.games
language plpgsql security definer set search_path = public as $$
declare g public.games;
begin
  select gm.* into g from games gm join game_secrets s on s.game_id = gm.id
   where gm.code = upper(p_code) and s.admin_token = p_token;
  if not found then raise exception 'not_admin'; end if;
  return g;
end $$;

create or replace function public._prop_on(cfg jsonb, k text) returns boolean
language sql immutable as $$
  select case
    when k = 'brand' then coalesce((cfg->'country'->>'on')::boolean, false) and coalesce((cfg->'brand'->>'on')::boolean, false)
    else coalesce((cfg->k->>'on')::boolean, false) end
$$;

create or replace function public._prop_pts(cfg jsonb, k text) returns int
language sql immutable as $$ select case when public._prop_on(cfg, k) then coalesce((cfg->k->>'pts')::int, 0) else 0 end $$;

-- Eredménylista: helyezés (holtversenyben megosztott), pont, találatok
create or replace function public._ranking(p_game uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with g as (select * from games where id = p_game),
  props as (
    select (select count(*) from unnest(array['country','brand','type','flavor']) k where _prop_on(g.config, k)) as n from g
  ),
  per as (
    select p.id, p.name, p.created_at,
      coalesce(sum(
          case when _norm(a.country) <> '' and _norm(a.country) = _norm(b.country) then _prop_pts(g.config, 'country') else 0 end
        + case when _norm(a.brand)   <> '' and _norm(a.brand)   = _norm(b.brand)   then _prop_pts(g.config, 'brand')   else 0 end
        + case when _norm(a.type)    <> '' and _norm(a.type)    = _norm(b.type)    then _prop_pts(g.config, 'type')    else 0 end
        + case when _norm(a.flavor)  <> '' and _norm(a.flavor)  = _norm(b.flavor)  then _prop_pts(g.config, 'flavor')  else 0 end
      ), 0)::int as score,
      coalesce(sum(
          (case when _prop_on(g.config,'country') and _norm(a.country) <> '' and _norm(a.country) = _norm(b.country) then 1 else 0 end)
        + (case when _prop_on(g.config,'brand')   and _norm(a.brand)   <> '' and _norm(a.brand)   = _norm(b.brand)   then 1 else 0 end)
        + (case when _prop_on(g.config,'type')    and _norm(a.type)    <> '' and _norm(a.type)    = _norm(b.type)    then 1 else 0 end)
        + (case when _prop_on(g.config,'flavor')  and _norm(a.flavor)  <> '' and _norm(a.flavor)  = _norm(b.flavor)  then 1 else 0 end)
      ), 0)::int as hits
    from players p
    cross join g
    left join answers a on a.player_id = p.id
    left join beers b on b.game_id = p.game_id and b.idx = a.round
    where p.game_id = p_game
    group by p.id, p.name, p.created_at
  ),
  ranked as (
    select per.*, rank() over (order by score desc) as rank,
           (select n from props) * (select beer_count from g) as possible
    from per
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'player_id', id, 'name', name, 'score', score, 'hits', hits, 'possible', possible, 'rank', rank)
         order by rank, lower(name)), '[]'::jsonb)
  from ranked
$$;

-- ---------------------------------------------------------------- admin függvények
create or replace function public.create_game(p_config jsonb, p_beers jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  n int := jsonb_array_length(p_beers);
  v_code text;
  v_game uuid;
  v_token uuid;
  v_countries jsonb;
  v_flavors jsonb;
  alphabet text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  i int;
begin
  if n < 2 or n > 10 then raise exception 'beer_count'; end if;
  loop
    v_code := '';
    for i in 1..5 loop
      v_code := v_code || substr(alphabet, 1 + floor(random() * length(alphabet))::int, 1);
    end loop;
    exit when not exists (select 1 from games where code = v_code);
  end loop;

  if coalesce(p_config->>'countryScope', 'game') = 'game' then
    select coalesce(jsonb_agg(c order by c), '[]'::jsonb) into v_countries
      from (select distinct btrim(e->>'country') c from jsonb_array_elements(p_beers) e where btrim(coalesce(e->>'country','')) <> '') x;
  else
    v_countries := null;
  end if;
  select coalesce(jsonb_agg(f order by lower(f)), '[]'::jsonb) into v_flavors
    from (select distinct on (lower(btrim(e->>'flavor'))) btrim(e->>'flavor') f
            from jsonb_array_elements(p_beers) e where btrim(coalesce(e->>'flavor','')) <> '') x;

  insert into games (code, beer_count, config, options)
  values (v_code, n, p_config, jsonb_build_object('countries', v_countries, 'flavors', v_flavors))
  returning id into v_game;
  insert into game_secrets (game_id) values (v_game) returning admin_token into v_token;
  insert into beers (game_id, idx, country, brand, type, flavor)
  select v_game, ord::int,
         btrim(coalesce(e->>'country','')), btrim(coalesce(e->>'brand','')),
         btrim(coalesce(e->>'type','')), btrim(coalesce(e->>'flavor',''))
    from jsonb_array_elements(p_beers) with ordinality as t(e, ord);

  return jsonb_build_object('code', v_code, 'admin_token', v_token);
end $$;

create or replace function public.admin_get(p_code text, p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g games;
begin
  g := _admin_game(p_code, p_token);
  return jsonb_build_object(
    'beers', (select coalesce(jsonb_agg(to_jsonb(b) - 'game_id' order by idx), '[]'::jsonb) from beers b where b.game_id = g.id),
    'ranking', _ranking(g.id));
end $$;

create or replace function public.admin_next_round(p_code text, p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g games;
begin
  g := _admin_game(p_code, p_token);
  if g.status = 'closed' then raise exception 'closed'; end if;
  if g.current_round >= g.beer_count then raise exception 'last_round'; end if;
  update games set status = 'playing', current_round = current_round + 1 where id = g.id;
end $$;

create or replace function public.admin_close(p_code text, p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g games;
begin
  g := _admin_game(p_code, p_token);
  update games set status = 'closed' where id = g.id;
end $$;

create or replace function public.admin_publish(p_code text, p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g games;
begin
  g := _admin_game(p_code, p_token);
  if g.status <> 'closed' then raise exception 'not_closed'; end if;
  update games set published = true where id = g.id;
end $$;

-- ---------------------------------------------------------------- játékos függvények
create or replace function public.join_game(p_code text, p_name text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g games; v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g')); v_player uuid; v_secret uuid;
begin
  select * into g from games where code = upper(p_code);
  if not found then raise exception 'no_game'; end if;
  if g.status = 'closed' then raise exception 'closed'; end if;
  if char_length(v_name) < 1 or char_length(v_name) > 30 then raise exception 'bad_name'; end if;
  if exists (select 1 from players where game_id = g.id and lower(name) = lower(v_name)) then raise exception 'name_taken'; end if;
  insert into players (game_id, name) values (g.id, v_name) returning id into v_player;
  insert into player_secrets (player_id) values (v_player) returning secret into v_secret;
  return jsonb_build_object('player_id', v_player, 'secret', v_secret, 'name', v_name);
exception when unique_violation then raise exception 'name_taken';
end $$;

create or replace function public._player_game(p_player uuid, p_secret uuid) returns games
language plpgsql security definer set search_path = public as $$
declare g games;
begin
  select gm.* into g from players p join player_secrets s on s.player_id = p.id join games gm on gm.id = p.game_id
   where p.id = p_player and s.secret = p_secret;
  if not found then raise exception 'not_player'; end if;
  return g;
end $$;

create or replace function public.submit_answer(p_player uuid, p_secret uuid, p_round int, p_answer jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g games; a answers; v_complete boolean;
begin
  g := _player_game(p_player, p_secret);
  if g.status <> 'playing' or g.current_round <> p_round then raise exception 'round_closed'; end if;
  insert into answers (player_id, game_id, round, country, brand, type, flavor, updated_at)
  values (p_player, g.id, p_round,
          left(btrim(coalesce(p_answer->>'country','')), 80), left(btrim(coalesce(p_answer->>'brand','')), 80),
          left(btrim(coalesce(p_answer->>'type','')), 80),    left(btrim(coalesce(p_answer->>'flavor','')), 80), now())
  on conflict (player_id, round) do update set
    country = excluded.country, brand = excluded.brand, type = excluded.type, flavor = excluded.flavor, updated_at = now()
  returning * into a;

  v_complete := (not _prop_on(g.config,'country') or a.country <> '')
            and (not _prop_on(g.config,'brand')   or a.brand   <> '')
            and (not _prop_on(g.config,'type')    or a.type    <> '')
            and (not _prop_on(g.config,'flavor')  or a.flavor  <> '');
  if v_complete then
    insert into submissions (player_id, game_id, round) values (p_player, g.id, p_round) on conflict do nothing;
  else
    delete from submissions where player_id = p_player and round = p_round;
  end if;
  return jsonb_build_object('complete', v_complete);
end $$;

create or replace function public.my_answer(p_player uuid, p_secret uuid, p_round int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g games; r jsonb;
begin
  g := _player_game(p_player, p_secret);
  select jsonb_build_object('country', country, 'brand', brand, 'type', type, 'flavor', flavor) into r
    from answers where player_id = p_player and round = p_round;
  return coalesce(r, '{}'::jsonb);
end $$;

-- Nyilvános eredmény: csak ha az admin megosztotta
create or replace function public.public_results(p_code text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g games;
begin
  select * into g from games where code = upper(p_code);
  if not found or not g.published then raise exception 'not_published'; end if;
  return jsonb_build_object(
    'ranking', _ranking(g.id),
    'beers', (select coalesce(jsonb_agg(to_jsonb(b) - 'game_id' order by idx), '[]'::jsonb) from beers b where b.game_id = g.id));
end $$;

-- ---------------------------------------------------------------- függvényjogok
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.create_game(jsonb, jsonb)               to anon, authenticated;
grant execute on function public.admin_get(text, uuid)                   to anon, authenticated;
grant execute on function public.admin_next_round(text, uuid)            to anon, authenticated;
grant execute on function public.admin_close(text, uuid)                 to anon, authenticated;
grant execute on function public.admin_publish(text, uuid)               to anon, authenticated;
grant execute on function public.join_game(text, text)                   to anon, authenticated;
grant execute on function public.submit_answer(uuid, uuid, int, jsonb)   to anon, authenticated;
grant execute on function public.my_answer(uuid, uuid, int)              to anon, authenticated;
grant execute on function public.public_results(text)                    to anon, authenticated;
