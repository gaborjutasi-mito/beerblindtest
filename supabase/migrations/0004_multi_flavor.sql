-- Ízek: szabad szöveg helyett előre megadott listából, soronként több íz.
-- Az admin több ízt rendel egy sörhöz, a játékos ugyanennyit választhat a listából.
-- Pontozás: minden eltalált íz annyi pontot ér, amennyit az admin az „Ízek”-hez beállított,
-- és egy találatnak számít. A játékos legfeljebb annyi ízt jelölhet, ahány íze a sörnek van,
-- így a „mindent bejelölök” nem éri meg (és nem is lehetséges).

-- ---------------------------------------------------------------- oszlopok: text -> text[]
-- Csak akkor alakít át, ha az oszlop még szöveg, így a fájl többször is biztonságosan futtatható.
do $$
declare t text;
begin
  foreach t in array array['beers', 'answers'] loop
    if (select data_type from information_schema.columns
         where table_schema = 'public' and table_name = t and column_name = 'flavor') = 'text' then
      execute format('alter table public.%I alter column flavor drop default', t);
      execute format($f$alter table public.%I alter column flavor type text[]
        using case when btrim(flavor) = '' then '{}'::text[] else array[btrim(flavor)] end$f$, t);
    end if;
    execute format($f$alter table public.%I alter column flavor set default '{}'$f$, t);
  end loop;
end $$;

-- ---------------------------------------------------------------- segédfüggvények
-- jsonb tömb (vagy régi szöveg) -> tisztított, ismétlés nélküli íz lista (max. 12 db, egyenként max. 60 karakter)
create or replace function public._flavors(j jsonb) returns text[]
language sql immutable as $$
  select coalesce(array_agg(f order by ord), '{}'::text[])
  from (
    select distinct on (lower(f)) f, ord
    from (
      select left(btrim(x), 60) as f, ord
      from jsonb_array_elements_text(case jsonb_typeof(j)
                                       when 'array'  then j
                                       when 'string' then jsonb_build_array(j)
                                       else '[]'::jsonb end) with ordinality as t(x, ord)
    ) s
    where f <> ''
    order by lower(f), ord
    limit 12
  ) d
$$;

-- hány tippelt íz szerepel a helyes ízek között
create or replace function public._flavor_hits(tip text[], correct text[]) returns int
language sql immutable as $$
  select count(distinct lower(btrim(t)))::int
  from unnest(coalesce(tip, '{}'::text[])) t
  where btrim(t) <> '' and lower(btrim(t)) in (select lower(btrim(c)) from unnest(coalesce(correct, '{}'::text[])) c)
$$;

-- ---------------------------------------------------------------- eredménylista
create or replace function public._ranking(p_game uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  with g as (select * from games where id = p_game),
  possible as (
    select (select count(*) from unnest(array['country','brand','type']) k where _prop_on(g.config, k)) * g.beer_count
         + case when _prop_on(g.config, 'flavor')
                then (select coalesce(sum(cardinality(b.flavor)), 0) from beers b where b.game_id = g.id) else 0 end as n
    from g
  ),
  per as (
    select p.id, p.name, p.created_at,
      coalesce(sum(
          case when _norm(a.country) <> '' and _norm(a.country) = _norm(b.country) then _prop_pts(g.config, 'country') else 0 end
        + case when _norm(a.brand)   <> '' and _norm(a.brand)   = _norm(b.brand)   then _prop_pts(g.config, 'brand')   else 0 end
        + case when _norm(a.type)    <> '' and _norm(a.type)    = _norm(b.type)    then _prop_pts(g.config, 'type')    else 0 end
        + _flavor_hits(a.flavor, b.flavor) * _prop_pts(g.config, 'flavor')
      ), 0)::int as score,
      coalesce(sum(
          (case when _prop_on(g.config,'country') and _norm(a.country) <> '' and _norm(a.country) = _norm(b.country) then 1 else 0 end)
        + (case when _prop_on(g.config,'brand')   and _norm(a.brand)   <> '' and _norm(a.brand)   = _norm(b.brand)   then 1 else 0 end)
        + (case when _prop_on(g.config,'type')    and _norm(a.type)    <> '' and _norm(a.type)    = _norm(b.type)    then 1 else 0 end)
        + (case when _prop_on(g.config,'flavor')  then _flavor_hits(a.flavor, b.flavor) else 0 end)
      ), 0)::int as hits
    from players p
    cross join g
    left join answers a on a.player_id = p.id
    left join beers b on b.game_id = p.game_id and b.idx = a.round
    where p.game_id = p_game
    group by p.id, p.name, p.created_at
  ),
  ranked as (
    select per.*, rank() over (order by score desc) as rank, (select n from possible) as possible
    from per
  )
  select coalesce(jsonb_agg(jsonb_build_object(
           'player_id', id, 'name', name, 'score', score, 'hits', hits, 'possible', possible, 'rank', rank)
         order by rank, lower(name)), '[]'::jsonb)
  from ranked
$$;

-- ---------------------------------------------------------------- játék létrehozása
create or replace function public.create_game(p_config jsonb, p_beers jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  n int := jsonb_array_length(p_beers);
  v_code text;
  v_game uuid;
  v_token uuid;
  v_countries jsonb;
  v_counts jsonb;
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
  -- a játékos csak azt látja, hány ízt kell eltalálnia sörönként, magukat az ízeket nem
  select coalesce(jsonb_agg(cardinality(_flavors(e->'flavor')) order by ord), '[]'::jsonb) into v_counts
    from jsonb_array_elements(p_beers) with ordinality as t(e, ord);

  insert into games (code, beer_count, config, options)
  values (v_code, n, p_config, jsonb_build_object('countries', v_countries, 'flavorCounts', v_counts))
  returning id into v_game;
  insert into game_secrets (game_id) values (v_game) returning admin_token into v_token;
  insert into beers (game_id, idx, country, brand, type, flavor)
  select v_game, ord::int,
         btrim(coalesce(e->>'country','')), btrim(coalesce(e->>'brand','')),
         btrim(coalesce(e->>'type','')), _flavors(e->'flavor')
    from jsonb_array_elements(p_beers) with ordinality as t(e, ord);

  return jsonb_build_object('code', v_code, 'admin_token', v_token);
end $$;

-- ---------------------------------------------------------------- tipp leadása
create or replace function public.submit_answer(p_player uuid, p_secret uuid, p_round int, p_answer jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g games; a answers; v_complete boolean; v_flavors text[]; v_need int;
begin
  g := _player_game(p_player, p_secret);
  if g.status <> 'playing' or g.current_round <> p_round then raise exception 'round_closed'; end if;
  select cardinality(flavor) into v_need from beers where game_id = g.id and idx = p_round;
  v_flavors := _flavors(p_answer->'flavor');
  if cardinality(v_flavors) > coalesce(v_need, 0) then raise exception 'too_many_flavors'; end if;

  insert into answers (player_id, game_id, round, country, brand, type, flavor, updated_at)
  values (p_player, g.id, p_round,
          left(btrim(coalesce(p_answer->>'country','')), 80), left(btrim(coalesce(p_answer->>'brand','')), 80),
          left(btrim(coalesce(p_answer->>'type','')), 80),    v_flavors, now())
  on conflict (player_id, round) do update set
    country = excluded.country, brand = excluded.brand, type = excluded.type, flavor = excluded.flavor, updated_at = now()
  returning * into a;

  v_complete := (not _prop_on(g.config,'country') or a.country <> '')
            and (not _prop_on(g.config,'brand')   or a.brand   <> '')
            and (not _prop_on(g.config,'type')    or a.type    <> '')
            and (not _prop_on(g.config,'flavor')  or cardinality(a.flavor) >= greatest(coalesce(v_need, 0), 1));
  if v_complete then
    insert into submissions (player_id, game_id, round) values (p_player, g.id, p_round) on conflict do nothing;
  else
    delete from submissions where player_id = p_player and round = p_round;
  end if;
  return jsonb_build_object('complete', v_complete);
end $$;

-- ---------------------------------------------------------------- visszanézés (üres íz = üres tömb)
create or replace function public.my_review(p_player uuid, p_secret uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g games;
begin
  g := _player_game(p_player, p_secret);
  if not g.published then raise exception 'not_published'; end if;
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'round', b.idx,
            'beer', jsonb_build_object('country', b.country, 'brand', b.brand, 'type', b.type, 'flavor', b.flavor),
            'answer', jsonb_build_object('country', coalesce(a.country, ''), 'brand', coalesce(a.brand, ''),
                                         'type', coalesce(a.type, ''), 'flavor', coalesce(a.flavor, '{}'::text[])))
          order by b.idx), '[]'::jsonb)
          from beers b left join answers a on a.player_id = p_player and a.round = b.idx
          where b.game_id = g.id);
end $$;

revoke execute on function public._flavors(jsonb) from public, anon, authenticated;
revoke execute on function public._flavor_hits(text[], text[]) from public, anon, authenticated;
