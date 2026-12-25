import { supabase } from './supabase'
import type { Answer, Beer, Game, GameConfig, Player, RankRow } from './data'

const MESSAGES: Record<string, string> = {
  name_taken: 'Ez a név már foglalt ebben a játékban. Kérlek, válassz másikat.',
  bad_name: 'Adj meg egy legfeljebb 30 karakteres nevet.',
  no_game: 'Nem található ilyen játék. Ellenőrizd a linket vagy a kódot.',
  closed: 'Ez a játék már véget ért.',
  round_closed: 'Ez a kör már lezárult.',
  not_admin: 'Ehhez a játékhoz nincs admin jogosultságod ezen az eszközön.',
  not_published: 'Az eredmény még nincs megosztva.',
  last_round: 'Ez volt az utolsó sör.',
  beer_count: '2 és 10 közötti számú sört adj meg.',
  too_many_flavors: 'Ennél a sörnél ennyi ízt nem jelölhetsz be.',
  edit_locked: 'A tippeket már nem lehet módosítani.',
}

export function errorText(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e)
  const key = Object.keys(MESSAGES).find((k) => msg.includes(k))
  return key ? MESSAGES[key] : 'Hiba történt, próbáld újra. (' + msg + ')'
}

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) throw error
  return data as T
}

export const api = {
  createGame: (config: GameConfig, beers: Beer[]) =>
    rpc<{ code: string; admin_token: string }>('create_game', { p_config: config, p_beers: beers }),
  adminGet: (code: string, token: string) =>
    rpc<{ beers: (Beer & { idx: number })[]; ranking: RankRow[] }>('admin_get', { p_code: code, p_token: token }),
  nextRound: (code: string, token: string) => rpc<void>('admin_next_round', { p_code: code, p_token: token }),
  close: (code: string, token: string) => rpc<void>('admin_close', { p_code: code, p_token: token }),
  publish: (code: string, token: string) => rpc<void>('admin_publish', { p_code: code, p_token: token }),
  join: (code: string, name: string) =>
    rpc<{ player_id: string; secret: string; name: string }>('join_game', { p_code: code, p_name: name }),
  submit: (player: string, secret: string, round: number, answer: Answer) =>
    rpc<{ complete: boolean }>('submit_answer', { p_player: player, p_secret: secret, p_round: round, p_answer: answer }),
  myAnswer: (player: string, secret: string, round: number) =>
    rpc<Answer>('my_answer', { p_player: player, p_secret: secret, p_round: round }),
  myAnswers: (player: string, secret: string) =>
    rpc<Beer[]>('my_answers', { p_player: player, p_secret: secret }),
  setEditing: (player: string, secret: string, on: boolean) =>
    rpc<void>('set_editing', { p_player: player, p_secret: secret, p_on: on }),
  saveEdit: (player: string, secret: string, answers: Answer[]) =>
    rpc<void>('save_edit', { p_player: player, p_secret: secret, p_answers: answers }),
  adminAnswers: (code: string, token: string) =>
    rpc<(Answer & { player_id: string; round: number })[]>('admin_answers', { p_code: code, p_token: token }),
  myReview: (player: string, secret: string) =>
    rpc<{ round: number; beer: Beer; answer: Beer }[]>('my_review', { p_player: player, p_secret: secret }),
  results: (code: string) =>
    rpc<{ ranking: RankRow[]; beers: (Beer & { idx: number })[] }>('public_results', { p_code: code }),

  async game(code: string): Promise<Game | null> {
    const { data, error } = await supabase.from('games').select('*').eq('code', code.toUpperCase()).maybeSingle()
    if (error) throw error
    return data as Game | null
  },
  async players(gameId: string): Promise<Player[]> {
    const { data, error } = await supabase.from('players').select('*').eq('game_id', gameId).order('created_at')
    if (error) throw error
    return (data ?? []) as Player[]
  },
  async submissions(gameId: string, round: number): Promise<string[]> {
    const { data, error } = await supabase.from('submissions').select('player_id').eq('game_id', gameId).eq('round', round)
    if (error) throw error
    return (data ?? []).map((r: { player_id: string }) => r.player_id)
  },
}

export type PlayerAuth = { player_id: string; secret: string; name: string }
/** Utólagos módosítás közben egy tipp; az id csak a kártyát azonosítja, a sör sorszáma a listabeli hely. */
export type DraftItem = { id: number; ans: Answer }

export const store = {
  adminToken: (code: string) => localStorage.getItem('admin:' + code.toUpperCase()),
  setAdminToken: (code: string, token: string) => localStorage.setItem('admin:' + code.toUpperCase(), token),
  player: (code: string): PlayerAuth | null => {
    try { return JSON.parse(localStorage.getItem('player:' + code.toUpperCase()) || 'null') } catch { return null }
  },
  setPlayer: (code: string, p: PlayerAuth) =>
    localStorage.setItem('player:' + code.toUpperCase(), JSON.stringify(p)),
  /** Még el nem mentett utólagos módosítás, hogy egy oldalfrissítés ne dobja el. */
  draft: (code: string): DraftItem[] | null => {
    try { return JSON.parse(localStorage.getItem('draft:' + code.toUpperCase()) || 'null') } catch { return null }
  },
  setDraft: (code: string, d: DraftItem[] | null) =>
    d ? localStorage.setItem('draft:' + code.toUpperCase(), JSON.stringify(d)) : localStorage.removeItem('draft:' + code.toUpperCase()),
  lastSetup: (): { config: GameConfig; beers: Beer[] } | null => {
    try { return JSON.parse(localStorage.getItem('lastSetup') || 'null') } catch { return null }
  },
  setLastSetup: (s: { config: GameConfig; beers: Beer[] }) => localStorage.setItem('lastSetup', JSON.stringify(s)),
}
