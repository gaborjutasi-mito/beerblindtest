-- 1) Típus: az admin eldöntheti, hogy a játékosok a teljes típuslistából vagy csak a játékban szereplő
--    típusokból választhatnak (config.typeScope: 'game' | 'all'; ha hiányzik, a teljes lista él).
-- 2) Utólagos módosítás (config.lateEdit): a verseny lezárása után, az eredmény megosztásáig a játékos
--    átrendezheti és javíthatja a tippjeit. A players.editing jelzi az adminnak, hogy ki módosít éppen.
-- A fájl többször is biztonságosan futtatható.

alter table public.players add column if not exists editing boolean not null default false;

-- ---------------------------------------------------------------- játék létrehozása (új: options.types)
create or replace function public.create_game(p_config jsonb, p_beers jsonb)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  n int := jsonb_array_length(p_beers);
  v_code text;
  v_game uuid;
  v_token uuid;
  v_countries jsonb;
  v_types jsonb;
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
  if coalesce(p_config->>'typeScope', 'all') = 'game' then
    select coalesce(jsonb_agg(t order by t), '[]'::jsonb) into v_types
      from (select distinct btrim(e->>'type') t from jsonb_array_elements(p_beers) e where btrim(coalesce(e->>'type','')) <> '') x;
  else
    v_types := null;
  end if;
  -- a játékos csak azt látja, hány ízt kell eltalálnia sörönként, magukat az ízeket nem
  select coalesce(jsonb_agg(cardinality(_flavors(e->'flavor')) order by ord), '[]'::jsonb) into v_counts
    from jsonb_array_elements(p_beers) with ordinality as t(e, ord);

  insert into games (code, beer_count, config, options)
  values (v_code, n, p_config, jsonb_build_object('countries', v_countries, 'types', v_types, 'flavorCounts', v_counts))
  returning id into v_game;
  insert into game_secrets (game_id) values (v_game) returning admin_token into v_token;
  insert into beers (game_id, idx, country, brand, type, flavor)
  select v_game, ord::int,
         btrim(coalesce(e->>'country','')), btrim(coalesce(e->>'brand','')),
         btrim(coalesce(e->>'type','')), _flavors(e->'flavor')
    from jsonb_array_elements(p_beers) with ordinality as t(e, ord);

  return jsonb_build_object('code', v_code, 'admin_token', v_token);
end $$;

-- ---------------------------------------------------------------- utólagos módosítás
-- A játékos játéka, ha most módosíthat. A zárolás miatt mentés és megosztás nem csúszhat egymásba.
create or replace function public._editable_game(p_player uuid, p_secret uuid) returns games
language plpgsql security definer set search_path = public as $$
declare g games;
begin
  g := _player_game(p_player, p_secret);
  select * into g from games where id = g.id for share;
  if g.status <> 'closed' or g.published or not coalesce((g.config->>'lateEdit')::boolean, false) then
    raise exception 'edit_locked';
  end if;
  return g;
end $$;

-- A játékos összes saját tippje sörönként (a kihagyott kör üres)
create or replace function public.my_answers(p_player uuid, p_secret uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g games;
begin
  g := _player_game(p_player, p_secret);
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'country', coalesce(a.country, ''), 'brand', coalesce(a.brand, ''),
            'type', coalesce(a.type, ''), 'flavor', coalesce(a.flavor, '{}'::text[]))
          order by r), '[]'::jsonb)
          from generate_series(1, g.beer_count) r
          left join answers a on a.player_id = p_player and a.round = r);
end $$;

-- Módosítás megkezdése / elvetése
create or replace function public.set_editing(p_player uuid, p_secret uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform _editable_game(p_player, p_secret);
  update players set editing = p_on where id = p_player;
end $$;

-- Az összes tipp mentése egyszerre: p_answers i-edik eleme az i-edik sör tippje
create or replace function public.save_edit(p_player uuid, p_secret uuid, p_answers jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare g games;
begin
  g := _editable_game(p_player, p_secret);
  if jsonb_typeof(p_answers) is distinct from 'array' or jsonb_array_length(p_answers) <> g.beer_count then
    raise exception 'bad_answers';
  end if;
  if exists (select 1 from jsonb_array_elements(p_answers) with ordinality as t(e, ord)
               join beers b on b.game_id = g.id and b.idx = ord
              where cardinality(_flavors(e->'flavor')) > cardinality(b.flavor)) then
    raise exception 'too_many_flavors';
  end if;

  insert into answers (player_id, game_id, round, country, brand, type, flavor, updated_at)
  select p_player, g.id, ord::int,
         left(btrim(coalesce(e->>'country','')), 80), left(btrim(coalesce(e->>'brand','')), 80),
         left(btrim(coalesce(e->>'type','')), 80),    _flavors(e->'flavor'), now()
    from jsonb_array_elements(p_answers) with ordinality as t(e, ord)
  on conflict (player_id, round) do update set
    country = excluded.country, brand = excluded.brand, type = excluded.type, flavor = excluded.flavor, updated_at = now();
  update players set editing = false where id = p_player;
end $$;

-- Megosztáskor a még nyitva lévő módosítások lezárulnak: a legutóbb mentett tippek számítanak
create or replace function public.admin_publish(p_code text, p_token uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g games;
begin
  g := _admin_game(p_code, p_token);
  if g.status <> 'closed' then raise exception 'not_closed'; end if;
  update games set published = true where id = g.id;
  update players set editing = false where game_id = g.id and editing;
end $$;

-- ---------------------------------------------------------------- függvényjogok
revoke execute on function public._editable_game(uuid, uuid)       from public, anon, authenticated;
revoke execute on function public.my_answers(uuid, uuid)           from public;
revoke execute on function public.set_editing(uuid, uuid, boolean) from public;
revoke execute on function public.save_edit(uuid, uuid, jsonb)     from public;
grant execute on function public.my_answers(uuid, uuid)            to anon, authenticated;
grant execute on function public.set_editing(uuid, uuid, boolean)  to anon, authenticated;
grant execute on function public.save_edit(uuid, uuid, jsonb)      to anon, authenticated;
