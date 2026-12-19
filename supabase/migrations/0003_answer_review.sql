-- Tippek részletes visszanézése a játék végén
-- admin: minden játékos minden tippje; játékos: a saját tippjei a helyes válaszokkal (megosztás után)

create or replace function public.admin_answers(p_code text, p_token uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g games;
begin
  g := _admin_game(p_code, p_token);
  return (select coalesce(jsonb_agg(jsonb_build_object(
            'player_id', a.player_id, 'round', a.round,
            'country', a.country, 'brand', a.brand, 'type', a.type, 'flavor', a.flavor)
          order by a.round), '[]'::jsonb)
          from answers a where a.game_id = g.id);
end $$;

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
                                         'type', coalesce(a.type, ''), 'flavor', coalesce(a.flavor, '')))
          order by b.idx), '[]'::jsonb)
          from beers b left join answers a on a.player_id = p_player and a.round = b.idx
          where b.game_id = g.id);
end $$;

revoke execute on function public.admin_answers(text, uuid) from public;
revoke execute on function public.my_review(uuid, uuid) from public;
grant execute on function public.admin_answers(text, uuid) to anon, authenticated;
grant execute on function public.my_review(uuid, uuid) to anon, authenticated;
