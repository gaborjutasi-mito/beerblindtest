import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from './supabase'
import { api } from './api'
import type { Game, Player } from './data'

/** Live game state: game row, players, and who submitted in the current round. */
export function useGame(code: string) {
  const [game, setGame] = useState<Game | null>(null)
  const [players, setPlayers] = useState<Player[]>([])
  const [submitted, setSubmitted] = useState<string[]>([])
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const gameRef = useRef<Game | null>(null)

  const refresh = useCallback(async () => {
    try {
      const g = await api.game(code)
      gameRef.current = g
      setGame(g)
      setMissing(!g)
      if (g) {
        const [ps, subs] = await Promise.all([api.players(g.id), api.submissions(g.id, g.current_round)])
        setPlayers(ps)
        setSubmitted(subs)
      }
    } catch (e) {
      console.error(e)
    } finally {
      setLoading(false)
    }
  }, [code])

  useEffect(() => {
    void refresh()
  }, [refresh])

  useEffect(() => {
    if (!game?.id) return
    const id = game.id
    const ch = supabase
      .channel('game-' + id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'games', filter: `id=eq.${id}` }, () => void refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players', filter: `game_id=eq.${id}` }, () => void refresh())
      .on('postgres_changes', { event: '*', schema: 'public', table: 'submissions', filter: `game_id=eq.${id}` }, () => void refresh())
      .subscribe()
    // Safety net for flaky mobile connections
    const t = window.setInterval(() => void refresh(), 8000)
    const onVis = () => document.visibilityState === 'visible' && void refresh()
    document.addEventListener('visibilitychange', onVis)
    return () => {
      void supabase.removeChannel(ch)
      window.clearInterval(t)
      document.removeEventListener('visibilitychange', onVis)
    }
  }, [game?.id, refresh])

  return { game, players, submitted, loading, missing, refresh }
}
