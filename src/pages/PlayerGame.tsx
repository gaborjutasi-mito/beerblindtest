import { useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import { api, errorText, store } from '../lib/api'
import { useGame } from '../lib/useGame'
import { COUNTRIES, FLAVORS, PROPS, ROUND_COLORS, TYPES, asFlavors, propOn, propText } from '../lib/data'
import type { Answer, Beer, Game, RankRow } from '../lib/data'
import { BeerCan, Confetti, Loading, Medal, Mug } from '../components/ui'
import { MyReview } from '../components/Review'

export default function PlayerGame() {
  const code = (useParams().code ?? '').toUpperCase()
  const { game, loading, missing } = useGame(code)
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
  return <End code={code} game={game} me={me} />
}

function Join({ code, onJoined }: { code: string; onJoined: (p: { player_id: string; secret: string; name: string }) => void }) {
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

function Round({ game, me }: { game: Game; me: { player_id: string; secret: string; name: string } }) {
  const r = game.current_round
  const cfg = game.config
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

  const countries = game.options.countries ? COUNTRIES.filter((c) => game.options.countries!.includes(c.name)) : COUNTRIES
  const cSel = COUNTRIES.find((c) => c.name === ans.country)
  // ennyi íze van a sörnek: a játékos legfeljebb ennyit jelölhet
  const need = Math.max(1, game.options.flavorCounts?.[r - 1] ?? 1)
  const myFlavors = asFlavors(ans.flavor)
  const complete = PROPS.every((p) => !propOn(cfg, p.key) || (p.key === 'flavor' ? myFlavors.length >= need : !!ans[p.key]))
  const pts = (k: keyof Beer) => `${cfg[k].pts} pont`
  function toggleFlavor(f: string) {
    if (myFlavors.includes(f)) return update({ flavor: myFlavors.filter((x) => x !== f) })
    // ha már megvan a keret, egy íz kiválasztásakor egyesével a legelső választás esik ki
    update({ flavor: need === 1 ? [f] : [...myFlavors.slice(myFlavors.length >= need ? 1 : 0), f] })
  }

  return (
    <div className="screen" style={{ gap: 18 }}>
      <div className="between" style={{ alignItems: 'center' }}>
        <div style={{ fontWeight: 600, fontSize: 14 }}>{me.name}</div>
        <span className="pill" style={{ background: '#fff', borderColor: '#fff', color: 'var(--ink)', padding: '0 12px' }}>{r} / {game.beer_count}. sör</span>
      </div>
      <div style={{ display: 'flex', justifyContent: 'center', padding: '4px 0' }}>
        <BeerCan num={r} bg={col.bg} fg={col.fg} height={250} />
      </div>

      {cfg.country.on && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="between"><h2 className="h2" style={{ fontSize: 18 }}>Melyik ország?</h2><span className="small">{pts('country')}</span></div>
          <div className="grid2">
            {countries.map((c) => (
              <button key={c.name} type="button" className="chip country" aria-pressed={ans.country === c.name}
                onClick={() => update({ country: c.name, brand: ans.country === c.name ? ans.brand : '' })}>
                <span className="flag">{c.flag}</span>{c.name}
              </button>
            ))}
          </div>
        </section>
      )}

      {propOn(cfg, 'brand') && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="between"><h2 className="h2" style={{ fontSize: 18 }}>Melyik márka?</h2><span className="small">{pts('brand')}</span></div>
          {!cSel
            ? <div style={{ background: 'var(--soft)', borderRadius: 16, padding: 14, fontSize: 14, color: 'var(--muted)' }}>Előbb válassz országot, utána megjelennek a márkák.</div>
            : <div className="chips">{cSel.brands.map((b) => <button key={b} type="button" className="chip" aria-pressed={ans.brand === b} onClick={() => update({ brand: b })}>{b}</button>)}</div>}
        </section>
      )}

      {cfg.type.on && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="between"><h2 className="h2" style={{ fontSize: 18 }}>Milyen típus?</h2><span className="small">{pts('type')}</span></div>
          <div className="chips">{TYPES.map((t) => <button key={t} type="button" className="chip" aria-pressed={ans.type === t} onClick={() => update({ type: t })}>{t}</button>)}</div>
        </section>
      )}

      {cfg.flavor.on && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="between"><h2 className="h2" style={{ fontSize: 18 }}>{need > 1 ? `Melyik ${need} íz?` : 'Melyik íz?'}</h2><span className="small">{cfg.flavor.pts} pont / íz</span></div>
          <div className="small" style={{ marginTop: -4 }}>{need > 1 ? `Ennek a sörnek ${need} íze van. Válassz ki ${need}-t (${myFlavors.length} / ${need}).` : 'Ennek a sörnek 1 íze van.'}</div>
          <div className="chips">{FLAVORS.map((f) => <button key={f} type="button" className="chip" aria-pressed={myFlavors.includes(f)} onClick={() => toggleFlavor(f)}>{f}</button>)}</div>
        </section>
      )}

      <div role="status" style={{ borderRadius: 18, padding: '14px 16px', fontSize: 14, fontWeight: 500, lineHeight: 1.45,
        background: state === 'error' ? '#FFE1D8' : complete && state !== 'saving' ? 'var(--ok-bg)' : 'var(--soft)',
        color: state === 'error' ? '#8A2A10' : complete && state !== 'saving' ? 'var(--ok-ink)' : 'var(--ink)' }}>
        {state === 'error' ? msg : state === 'saving' ? 'Mentés…' : complete ? 'Tipp elmentve. A következő sörig még módosíthatod.' : 'Válassz minden kérdésnél. A tipped automatikusan mentődik.'}
      </div>
    </div>
  )
}

function End({ code, game, me }: { code: string; game: Game; me: { player_id: string; secret: string; name: string } }) {
  const [res, setRes] = useState<{ ranking: RankRow[]; beers: (Beer & { idx: number })[] } | null>(null)
  const [review, setReview] = useState<{ round: number; beer: Beer; answer: Beer }[] | null>(null)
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
        </div>
      ) : (
        <>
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
