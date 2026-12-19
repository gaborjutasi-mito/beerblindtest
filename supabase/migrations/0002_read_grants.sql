-- Olvasási jog a nyilvános táblákra (az újabb Supabase projektek ezt nem adják meg alapból)
grant usage on schema public to anon, authenticated;
grant select on public.games, public.players, public.submissions to anon, authenticated;
