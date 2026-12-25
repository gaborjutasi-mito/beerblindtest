import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { api, errorText, store } from '../lib/api'
import { COUNTRIES, DEFAULT_BEERS, DEFAULT_CONFIG, FLAVORS, PROPS, ROUND_COLORS, TYPES, asFlavors, propOn } from '../lib/data'
import type { Beer, GameConfig, PropKey } from '../lib/data'
import { Toggle } from '../components/ui'

export default function AdminSetup() {
  const nav = useNavigate()
  const last = store.lastSetup()
  const [config, setConfig] = useState<GameConfig>({ ...DEFAULT_CONFIG, ...last?.config })
  // a korábban mentett beállításban az íz még szöveg lehetett: csak a listában szereplő ízeket tartjuk meg
  const [beers, setBeers] = useState<Beer[]>(() =>
    last?.beers?.map((b) => ({ ...b, flavor: asFlavors(b.flavor).filter((f) => FLAVORS.includes(f)) })) ?? DEFAULT_BEERS)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const setProp = (k: PropKey, patch: Partial<{ on: boolean; pts: number }>) =>
    setConfig((c) => {
      const next = { ...c, [k]: { ...c[k], ...patch } }
      if (k === 'country' && patch.on === false) next.brand = { ...next.brand, on: false }
      return next
    })
  const setBeer = (i: number, patch: Partial<Beer>) => setBeers((bs) => bs.map((b, j) => (j === i ? { ...b, ...patch } : b)))
  const toggleFlavor = (i: number, f: string) => setBeers((bs) => bs.map((b, j) => (j !== i ? b
    : { ...b, flavor: b.flavor.includes(f) ? b.flavor.filter((x) => x !== f) : [...b.flavor, f] })))

  async function start() {
    setError('')
    const active = PROPS.filter((p) => propOn(config, p.key))
    if (active.length === 0) return setError('Kapcsolj be legalább egy tulajdonságot, amit ki kell találni.')
    const missing = beers.findIndex((b) => active.some((p) => (p.key === 'flavor' ? b.flavor.length === 0 : !b[p.key].trim())))
    if (missing >= 0) return setError(`A(z) ${missing + 1}. sörnél tölts ki minden bekapcsolt mezőt.`)
    setBusy(true)
    try {
      const clean = beers.map((b) => ({
        country: config.country.on ? b.country : '', brand: propOn(config, 'brand') ? b.brand : '',
        type: config.type.on ? b.type : '', flavor: config.flavor.on ? b.flavor : [],
      }))
      const res = await api.createGame(config, clean)
      store.setAdminToken(res.code, res.admin_token)
      store.setLastSetup({ config, beers })
      nav('/admin/' + res.code)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="screen" style={{ paddingBottom: 0 }}>
      <div>
        <div className="eyebrow">Admin</div>
        <h1 className="h1">Új vakteszt beállítása</h1>
      </div>

      <div className="panel" style={{ background: 'var(--honey)' }}>
        <div className="between">
          <div className="h2" style={{ fontSize: 17 }}>Mit kell kitalálni?</div>
          <div className="small" style={{ color: '#5A3B12' }}>pont / helyes tipp</div>
        </div>
        {PROPS.map((p) => {
          const c = config[p.key]
          const locked = p.key === 'brand' && !config.country.on
          return (
            <div key={p.key} className="proprow" style={{ opacity: locked ? 0.5 : c.on ? 1 : 0.75 }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600, fontSize: 15 }}>{p.label}</div>
                {locked && <div style={{ fontSize: 11, color: '#5A4A3A' }}>Az ország bekapcsolásával érhető el</div>}
              </div>
              <button type="button" className="round-btn" aria-label={`${p.label}: kevesebb pont`} onClick={() => setProp(p.key, { pts: Math.max(1, c.pts - 1) })}>−</button>
              <div className="display" style={{ minWidth: 22, textAlign: 'center', fontWeight: 700, fontSize: 18 }}>{c.pts}</div>
              <button type="button" className="round-btn" aria-label={`${p.label}: több pont`} onClick={() => setProp(p.key, { pts: Math.min(10, c.pts + 1) })}>+</button>
              <Toggle on={c.on && !locked} label={p.label} disabled={locked} onChange={(v) => setProp(p.key, { on: v })} />
              {p.key === 'country' && c.on && (
                <div className="seg" role="group" aria-label="Választható országok a játékosoknak">
                  <button type="button" aria-pressed={config.countryScope === 'game'} onClick={() => setConfig({ ...config, countryScope: 'game' })}>Csak a játék országai</button>
                  <button type="button" aria-pressed={config.countryScope === 'all'} onClick={() => setConfig({ ...config, countryScope: 'all' })}>Teljes lista</button>
                </div>
              )}
              {p.key === 'type' && c.on && (
                <div className="seg" role="group" aria-label="Választható típusok a játékosoknak">
                  <button type="button" aria-pressed={config.typeScope === 'game'} onClick={() => setConfig({ ...config, typeScope: 'game' })}>Csak a játék típusai</button>
                  <button type="button" aria-pressed={config.typeScope === 'all'} onClick={() => setConfig({ ...config, typeScope: 'all' })}>Teljes lista</button>
                </div>
              )}
            </div>
          )
        })}
      </div>

      <div className="card" style={{ flexDirection: 'row', alignItems: 'center' }}>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: 15 }}>Utólagos módosítás</div>
          <div className="small" style={{ lineHeight: 1.4 }}>Az utolsó kör lezárása után, az eredmény megosztásáig a játékosok átrendezhetik és javíthatják a tippjeiket.</div>
        </div>
        <Toggle on={config.lateEdit} label="Utólagos módosítás" onChange={(v) => setConfig({ ...config, lateEdit: v })} />
      </div>

      <div className="between" style={{ padding: '4px 4px 0' }}>
        <div className="h2">Sörök</div>
        <div className="small">{beers.length} / 10 · min. 2</div>
      </div>

      {beers.map((b, i) => {
        const cObj = COUNTRIES.find((c) => c.name === b.country)
        const col = ROUND_COLORS[i]
        return (
          <div key={i} className="card" style={{ gap: 10, padding: 14 }}>
            <div className="row">
              <div className="display" style={{ width: 40, height: 40, borderRadius: 12, background: col.bg, color: col.fg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700, fontSize: 20 }}>{i + 1}</div>
              <div style={{ flex: 1, fontWeight: 600 }}>{b.brand || `${i + 1}. sör`}</div>
              {beers.length > 2 && (
                <button type="button" className="chip" style={{ minHeight: 36, background: 'var(--soft)', border: 0, fontWeight: 500, fontSize: 13, color: 'var(--muted)' }} onClick={() => setBeers(beers.filter((_, j) => j !== i))}>Törlés</button>
              )}
            </div>
            <div className="grid2">
              {config.country.on && (
                <label className="lbl">Ország
                  <select className="fld" value={b.country} onChange={(e) => setBeer(i, { country: e.target.value, brand: '' })}>
                    <option value="">– válassz –</option>
                    {COUNTRIES.map((c) => <option key={c.name} value={c.name}>{c.flag} {c.name}</option>)}
                  </select>
                </label>
              )}
              {propOn(config, 'brand') && (
                <label className="lbl">Márka
                  <select className="fld" value={b.brand} onChange={(e) => setBeer(i, { brand: e.target.value })} disabled={!cObj}>
                    <option value="">{cObj ? '– válassz –' : '– előbb ország –'}</option>
                    {cObj?.brands.map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                </label>
              )}
              {config.type.on && (
                <label className="lbl">Típus
                  <select className="fld" value={b.type} onChange={(e) => setBeer(i, { type: e.target.value })}>
                    <option value="">– válassz –</option>
                    {TYPES.map((t) => <option key={t} value={t}>{t}</option>)}
                  </select>
                </label>
              )}
            </div>
            {config.flavor.on && (
              <div className="lbl">
                <div className="between"><span>Ízek</span><span>{b.flavor.length ? `${b.flavor.length} kiválasztva` : 'válassz egyet vagy többet'}</span></div>
                <div className="chips" role="group" aria-label={`${i + 1}. sör ízei`}>
                  {FLAVORS.map((f) => (
                    <button key={f} type="button" className="chip sm" aria-pressed={b.flavor.includes(f)} onClick={() => toggleFlavor(i, f)}>{f}</button>
                  ))}
                </div>
              </div>
            )}
          </div>
        )
      })}

      {beers.length < 10 && (
        <button type="button" className="btn dashed" onClick={() => setBeers([...beers, { country: '', brand: '', type: '', flavor: [] }])}>+ Sör hozzáadása</button>
      )}
      {error && <div className="err" role="alert">{error}</div>}
      <div className="sticky">
        <button type="button" className="btn" onClick={start} disabled={busy}>{busy ? 'Indítás…' : 'Játék indítása'}</button>
      </div>
    </div>
  )
}
