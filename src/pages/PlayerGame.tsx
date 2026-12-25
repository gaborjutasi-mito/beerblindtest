import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, errorText, store } from '../lib/api'
import type { PlayerAuth } from '../lib/api'
import { useGame } from '../lib/useGame'
import { PROPS, ROUND_COLORS, isComplete, propOn, propText } from '../lib/data'
import type { Answer, Beer, Game, RankRow } from '../lib/data'
import { BeerCan, Confetti, Loading, Medal, Mug } from '../components/ui'
import { MyReview } from '../components/Review'
import { Questions } from '../components/Questions'
import { LateEdit } from '../components/LateEdit'

export default function PlayerGame() {
  const code = (useParams().code ?? '').toUpperCase()
  const { game, players, loading, missing, refresh } = useGame(code)
  const [me, setMe] = useState(() => store.player(code))

  if (loading) return <Loading />
  if (missing || !game) return (
    <div className="screen center">
      <h1 className="h1" style={{ fontSize: 26 }}>Nem található ez a játék</h1>
      <p className="lead">Ellenőrizd a linket vagy a kódot ({code}).</p>
    </div>
  )
  if (!me) {
    if (game.status === 'closed') return <div className="screen center"><h1 className="h1" style={{ fontSize: 26 }}>Ez a játék már véget ért</h1></div>
    return <Join code={code} onJoined={(p) => { store.setPlayer(code, p); setMe(p) }} />
  }
  if (game.status === 'lobby') return (
    <div className="screen center">
      <img src="/img/mystery.png" alt="Címke nélküli sörök kérdőjelekkel" style={{ width: '80%', maxWidth: 300 }} />
      <h1 className="h1" style={{ fontSize: 28 }}>Szia, {me.name}!</h1>
      <p className="lead">Hamarosan kezdünk. Amint a szervező elindítja az első sört, itt megjelenik.</p>
      <div style={{ marginTop: 8 }}><Mug /></div>
    </div>
  )
  if (game.status === 'playing') return <Round key={game.current_round} game={game} me={me} />
  if (!game.published && game.config.lateEdit && players.some((p) => p.id === me.player_id && p.editing))
    return <LateEdit game={game} me={me} onDone={refresh} />
  return <End code={code} game={game} me={me} refresh={refresh} />
}

function Join({ code, onJoined }: { code: string; onJoined: (p: PlayerAuth) => void }) {
  const [name, setName] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function join(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('Add meg a neved a csatlakozáshoz.')
    setBusy(true); setError('')
    try { onJoined(await api.join(code, name)) } catch (err) { setError(errorText(err)) } finally { setBusy(false) }
  }
  return (
    <form className="screen" onSubmit={join}>
      <img src="/img/mystery.png" alt="Címke nélküli sörök kérdőjelekkel" style={{ width: '72%', maxWidth: 280, alignSelf: 'center' }} />
      <div>
        <h1 className="h1" style={{ fontSize: 34 }}>Sör vakteszt</h1>
        <p className="lead" style={{ marginTop: 6 }}>Kóstolj, tippelj, nyerj. Add meg a neved, ezzel jelensz meg az eredménytáblán.</p>
      </div>
      <label className="lbl" style={{ fontSize: 13, fontWeight: 600, color: 'var(--ink)' }}>A neved
        <input className="fld lg" value={name} maxLength={30} onChange={(e) => { setName(e.target.value); setError('') }} placeholder="pl. Gábor" autoComplete="nickname" />
      </label>
      {error && <div className="err" role="alert">{error}</div>}
      <div className="spacer" />
      <button className="btn" type="submit" disabled={busy}>{busy ? 'Csatlakozás…' : 'Csatlakozom'}</button>
    </form>
  )
}

function Round({ game, me }: { game: Game; me: PlayerAuth }) {
  const r = game.current_round
  const col = ROUND_COLORS[(r - 1) % ROUND_COLORS.length]
  const [ans, setAns] = useState<Answer>({})
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  const [msg, setMsg] = useState('')
  const seq = useRef(0)

  useEffect(() => {
    api.myAnswer(me.player_id, me.secret, r).then((a) => setAns(a ?? {})).catch(() => {})
  }, [me, r])

  async function update(patch: Answer) {
    const next = { ...ans, ...patch }
    setAns(next)
    const my = ++seq.current
    setState('saving')
    try {
      await api.submit(me.player_id, me.secret, r, next)
      if (my === seq.current) setState('saved')
    } catch (e) {
      if (my === seq.current) { setState('error'); setMsg(errorText(e)) }
    }
  }

  const complete = isComplete(game, r, ans)

  return (
    <div className="screen" style={{ gap: 18 }}>
      <div className="between" style={{ alignItems: 'center' }}>
        <div style={{ fontWeight: 600, fontSize: 14 }}>{me.name}</div>
        <span className="pill" style={{ background: '#fff', borderColor: '#fff', color: 'var(--ink)', padding: '0 12px' }}>{r} / {game.beer_count}. sör</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', padding: '4px 0' }}>
        <BeerCan num={r} bg={col.bg} fg={col.fg} height={250} />
      </div>

      <Questions game={game} round={r} ans={ans} onChange={update} />

      <div role="status" style={{ borderRadius: 18, padding: '14px 16px', fontSize: 14, fontWeight: 500, lineHeight: 1.45,
        background: state === 'error' ? '#FFE1D8' : complete && state !== 'saving' ? 'var(--ok-bg)' : 'var(--soft)',
        color: state === 'error' ? '#8A2A10' : complete && state !== 'saving' ? 'var(--ok-ink)' : 'var(--ink)' }}>
        {state === 'error' ? msg : state === 'saving' ? 'Mentés…' : complete ? 'Tipp elmentve. A következő sörig még módosíthatod.' : 'Válassz minden kérdésnél. A tipped automatikusan mentődik.'}
      </div>
    </div>
  )
}

function End({ code, game, me, refresh }: { code: string; game: Game; me: PlayerAuth; refresh: () => Promise<void> }) {
  const [res, setRes] = useState<{ ranking: RankRow[]; beers: (Beer & { idx: number })[] } | null>(null)
  const [review, setReview] = useState<{ round: number; beer: Beer; answer: Beer }[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function startEdit() {
    setBusy(true); setError('')
    try { await api.setEditing(me.player_id, me.secret, true); await refresh() } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  useEffect(() => {
    if (!game.published) return
    api.results(code).then(setRes).catch(() => {})
    api.myReview(me.player_id, me.secret).then(setReview).catch(() => {})
  }, [code, game.published, me.player_id, me.secret])
  const mine = res?.ranking.find((p) => p.player_id === me.player_id)
  const titles = ['Aranyérem! Te vagy a sörmester', 'Ezüstérem, szép munka!', 'Bronzérem, dobogós lettél!']

  return (
    <div className="screen" style={{ gap: 16 }}>
      {mine?.rank === 1 && <Confetti />}
      <h1 className="h1" style={{ fontSize: 34 }}>Köszönjük, hogy játszottál!</h1>
      <p className="lead">Vége a vaktesztnek, {me.name}. Reméljük, ízlettek a sörök.</p>
      {!game.published || !res ? (
        <div className="screen center" style={{ padding: 0 }}>
          <BeerCan num="…" bg="#F6C453" fg="#2A1A10" height={200} />
          <div className="h2">Az eredményre várunk</div>
          <p className="lead" style={{ fontSize: 14 }}>A szervező hamarosan megosztja a helyezéseket.</p>
          {game.config.lateEdit && !game.published && (
            <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
              <button type="button" className="btn" disabled={busy} onClick={startEdit}>Utólag módosítok</button>
              <p className="small" style={{ margin: 0 }}>Az eredmény megosztásáig javíthatod és átrendezheted a tippjeidet.</p>
              {error && <div className="err" role="alert">{error}</div>}
            </div>
          )}
        </div>
      ) : (
        <>
          {store.draft(code) && <div className="err" role="status">A szervező közben megosztotta az eredményt, ezért a nem mentett módosításaid nem számítanak bele.</div>}
          {mine && (
            <div className="pop row" style={{ background: mine.rank === 1 ? '#FCE3B0' : '#fff', borderRadius: 30, padding: 22, gap: 16 }}>
              <Medal rank={mine.rank} size={96} />
              <div>
                <div style={{ fontSize: 13, fontWeight: 600 }}>{titles[mine.rank - 1] ?? 'Köszönjük a részvételt!'}</div>
                <div className="display" style={{ fontWeight: 700, fontSize: 30, lineHeight: 1 }}>{mine.rank}. hely</div>
                <div style={{ fontSize: 14 }}>{mine.score} pont · {mine.hits} / {mine.possible} találat</div>
              </div>
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {res.ranking.map((p) => (
              <div key={p.player_id} className={'rank-row' + (p.player_id === me.player_id ? ' me' : '')}>
                <Medal rank={p.rank} size={40} />
                <div style={{ flex: 1, fontWeight: 600, fontSize: 15 }}>{p.name}</div>
                <div className="score" style={{ fontSize: 18 }}>{p.score} p</div>
              </div>
            ))}
          </div>
          {review ? <MyReview config={game.config} rows={review} /> : (
          <div className="card">
            <div className="h2" style={{ fontSize: 17 }}>Ezeket kóstoltad</div>
            {res.beers.map((b) => {
              const col = ROUND_COLORS[(b.idx - 1) % ROUND_COLORS.length]
              const parts = PROPS.filter((p) => propOn(game.config, p.key)).map((p) => propText(b, p.key))
              return (
                <div key={b.idx} className="row" style={{ alignItems: 'flex-start' }}>
                  <div className="display" style={{ width: 32, height: 32, flex: 'none', borderRadius: 10, background: col.bg, color: col.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>{b.idx}</div>
                  <div style={{ fontSize: 14, lineHeight: 1.45, paddingTop: 5 }}>{parts.join(' · ')}</div>
                </div>
              )
            })}
          </div>
          )}
        </>
      )}
    </div>
  )
}
