import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import { api, errorText, store } from '../lib/api'
import { useGame } from '../lib/useGame'
import { PROPS, ROUND_COLORS, propOn, propText } from '../lib/data'
import type { Answer, Beer, RankRow } from '../lib/data'
import { Check, EditMark, Loading, Medal } from '../components/ui'
import { AllReview } from '../components/Review'

export default function AdminGame() {
  const code = (useParams().code ?? '').toUpperCase()
  const nav = useNavigate()
  const token = store.adminToken(code)
  const { game, players, submitted, loading, missing } = useGame(code)
  const [beers, setBeers] = useState<(Beer & { idx: number })[]>([])
  const [ranking, setRanking] = useState<RankRow[]>([])
  const [answers, setAnswers] = useState<(Answer & { player_id: string; round: number })[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const status = game?.status
  useEffect(() => {
    if (!token || !game) return
    api.adminGet(code, token).then((r) => { setBeers(r.beers); setRanking(r.ranking) }).catch((e) => setError(errorText(e)))
    if (status === 'closed') api.adminAnswers(code, token).then(setAnswers).catch(() => {})
  }, [code, token, game, status, players.length])

  if (!token) return (
    <div className="screen center">
      <h1 className="h1" style={{ fontSize: 26 }}>Nincs admin jogosultság</h1>
      <p className="lead">Ezt a játékot egy másik eszközről hozták létre. Az admin felület csak azon az eszközön érhető el.</p>
      <Link to="/" className="btn ghost sm" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }}>Főoldal</Link>
    </div>
  )
  if (loading) return <Loading />
  if (missing || !game) return <div className="screen center"><h1 className="h1" style={{ fontSize: 26 }}>Nem található ez a játék</h1></div>

  const joinUrl = `${window.location.origin}/j/${code}`
  const act = async (fn: () => Promise<void>) => {
    setBusy(true); setError('')
    try { await fn() } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }
  const summary = `${game.beer_count} sör · ` + PROPS.filter((p) => propOn(game.config, p.key)).map((p) => `${p.label.toLowerCase()} ${game.config[p.key].pts} p${p.key === 'flavor' ? '/íz' : ''}`).join(', ')

  if (game.status === 'lobby') return (
    <div className="screen">
      <div className="between"><div className="eyebrow">Váróterem</div><div className="small">Kód: <b>{code}</b></div></div>
      <h1 className="h1">Hívd meg a játékosokat</h1>
      <div className="card" style={{ alignItems: 'center', padding: 18 }}>
        <QRCodeSVG value={joinUrl} size={170} fgColor="#2A1A10" bgColor="#ffffff" />
        <div className="row" style={{ width: '100%', background: 'var(--soft)', borderRadius: 16, padding: '6px 6px 6px 14px' }}>
          <div style={{ flex: 1, fontWeight: 600, fontSize: 14, overflowWrap: 'anywhere' }}>{joinUrl.replace(/^https?:\/\//, '')}</div>
          <button type="button" className="btn sm" onClick={async () => {
            try { if (navigator.share) await navigator.share({ title: 'Sör vakteszt', url: joinUrl }); else { await navigator.clipboard.writeText(joinUrl); setCopied(true) } } catch { /* cancelled */ }
          }}>{copied ? 'Másolva' : 'Megosztás'}</button>
        </div>
      </div>
      <div className="panel" style={{ background: 'var(--amber)' }}>
        <div className="between"><div className="h2" style={{ fontSize: 17 }}>Csatlakozott</div><div className="display" style={{ fontWeight: 700, fontSize: 28 }}>{players.length}</div></div>
        <div className="chips">
          {players.length === 0 && <div style={{ fontSize: 14 }}>Még senki. Mutasd meg a QR-kódot!</div>}
          {players.map((p) => <span key={p.id} className="pill" style={{ background: '#fff', borderColor: '#fff', color: 'var(--ink)' }}>{p.name}</span>)}
        </div>
      </div>
      <p className="small" style={{ margin: 0, padding: '0 4px' }}>{summary}</p>
      {error && <div className="err" role="alert">{error}</div>}
      <div className="spacer" />
      <button type="button" className="btn" disabled={busy} onClick={() => act(() => api.nextRound(code, token))}>1. sör indítása</button>
    </div>
  )

  if (game.status === 'playing') {
    const r = game.current_round
    const beer = beers.find((b) => b.idx === r)
    const col = ROUND_COLORS[(r - 1) % ROUND_COLORS.length]
    const done = players.filter((p) => submitted.includes(p.id)).length
    const last = r >= game.beer_count
    return (
      <div className="screen">
        <div className="between" style={{ alignItems: 'center' }}>
          <div className="eyebrow">Játék folyamatban · {code}</div>
          <span className="pill" style={{ background: '#fff', borderColor: '#fff', color: 'var(--ink)', padding: '0 12px' }}>{r} / {game.beer_count}. sör</span>
        </div>
        <div className="panel" style={{ background: col.bg, color: col.fg, gap: 6, borderRadius: 30 }}>
          <div style={{ fontSize: 13, fontWeight: 600, opacity: 0.85 }}>Most kóstolt sör</div>
          <div className="display" style={{ fontWeight: 700, fontSize: 120, lineHeight: 0.95, letterSpacing: -4 }}>{r}</div>
          <div style={{ fontWeight: 600, fontSize: 15 }}>Helyes válasz (csak te látod):</div>
          <div style={{ fontSize: 14, lineHeight: 1.5 }}>
            {beer ? PROPS.filter((p) => propOn(game.config, p.key)).map((p) => `${p.label}: ${propText(beer, p.key) || '—'}`).join(' · ') : '…'}
          </div>
        </div>
        <div className="card" style={{ padding: 18 }}>
          <div className="between"><div className="h2" style={{ fontSize: 17 }}>Leadott tippek</div><div className="display" style={{ fontWeight: 700, fontSize: 22 }}>{done} / {players.length}</div></div>
          <div className="progress"><div style={{ width: `${players.length ? Math.round((done / players.length) * 100) : 0}%` }} /></div>
          <div className="chips">
            {players.map((p) => {
              const ok = submitted.includes(p.id)
              return <span key={p.id} className={'pill' + (ok ? ' ok' : '')}><Check done={ok} />{p.name}</span>
            })}
          </div>
        </div>
        {error && <div className="err" role="alert">{error}</div>}
        <div className="spacer" />
        {last
          ? <button type="button" className="btn red" disabled={busy} onClick={() => act(() => api.close(code, token))}>Verseny lezárása</button>
          : <button type="button" className="btn" disabled={busy} onClick={() => act(() => api.nextRound(code, token))}>Következő sör →</button>}
      </div>
    )
  }

  const canEdit = game.config.lateEdit && !game.published
  const editing = canEdit ? players.filter((p) => p.editing) : []

  return (
    <div className="screen">
      <div className="between" style={{ alignItems: 'center' }}>
        <div className="eyebrow">Verseny lezárva · {code}</div>
        <button type="button" className="btn sm" onClick={() => nav('/admin')}>+ Új játék</button>
      </div>
      <h1 className="h1">Eredmények</h1>
      {canEdit && players.length > 0 && (
        <div className="card" style={{ padding: 18 }}>
          <div className="between"><div className="h2" style={{ fontSize: 17 }}>Utólagos módosítás</div><div className="small" role="status">{editing.length ? `${editing.length} játékos módosít` : 'Senki sem módosít'}</div></div>
          <div className="chips">
            {players.map((p) => <span key={p.id} className={'pill ' + (p.editing ? 'editing' : 'ok')}>{p.editing ? <EditMark /> : <Check done />}{p.name}{p.editing && ' módosít…'}</span>)}
          </div>
          <div className="small">Amíg nem osztod meg az eredményt, a játékosok módosíthatnak, így a sorrend még változhat.</div>
        </div>
      )}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {ranking.map((p) => (
          <div key={p.player_id} className="rank-row">
            <Medal rank={p.rank} size={46} />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 600, fontSize: 15 }}>{p.name}</div>
              <div className="small">{p.hits} / {p.possible} találat</div>
            </div>
            <div className="score">{p.score} p</div>
          </div>
        ))}
        {ranking.length === 0 && <p className="lead">Nem volt játékos.</p>}
      </div>
      {ranking.length > 0 && beers.length > 0 && (
        <AllReview config={game.config} beers={beers} answers={answers}
          players={ranking.map((r) => ({ id: r.player_id, name: r.name }))} />
      )}
      {error && <div className="err" role="alert">{error}</div>}
      <div className="spacer" />
      {game.published
        ? <div className="btn" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--ok-bg)', color: 'var(--ok-ink)' }}>Megosztva a játékosokkal ✓</div>
        : confirming && editing.length > 0
          ? <div className="card" role="alert">
              <div style={{ fontSize: 14, lineHeight: 1.45 }}><b>{editing.map((p) => p.name).join(', ')}</b> még módosít. Ha most megosztod az eredményt, a nem mentett módosítások nem számítanak bele.</div>
              <button type="button" className="btn red" disabled={busy} onClick={() => act(() => api.publish(code, token))}>Megosztom így is</button>
              <button type="button" className="btn ghost" onClick={() => setConfirming(false)}>Megvárom</button>
            </div>
        : <button type="button" className="btn" disabled={busy} onClick={() => (editing.length ? setConfirming(true) : act(() => api.publish(code, token)))}>Eredmény megosztása a játékosokkal</button>}
    </div>
  )
}
