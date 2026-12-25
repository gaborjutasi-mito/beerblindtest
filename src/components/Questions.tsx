import { COUNTRIES, FLAVORS, TYPES, asFlavors, flavorNeed, propOn } from '../lib/data'
import type { Answer, Beer, Game } from '../lib/data'

/** Egy sör összes kérdése (ország, márka, típus, ízek) a játékosnak. */
export function Questions({ game, round, ans, onChange }: { game: Game; round: number; ans: Answer; onChange: (patch: Answer) => void }) {
  const cfg = game.config
  const countries = game.options.countries ? COUNTRIES.filter((c) => game.options.countries!.includes(c.name)) : COUNTRIES
  const types = game.options.types ? TYPES.filter((t) => game.options.types!.includes(t)) : TYPES
  const cSel = COUNTRIES.find((c) => c.name === ans.country)
  const need = flavorNeed(game, round)
  const myFlavors = asFlavors(ans.flavor)
  const pts = (k: keyof Beer) => `${cfg[k].pts} pont`

  function toggleFlavor(f: string) {
    if (myFlavors.includes(f)) return onChange({ flavor: myFlavors.filter((x) => x !== f) })
    // ha már megvan a keret, egy új íz kiválasztásakor a legelső választás esik ki
    onChange({ flavor: [...myFlavors.slice(Math.max(0, myFlavors.length - need + 1)), f] })
  }

  return (
    <>
      {cfg.country.on && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="between"><h2 className="h2" style={{ fontSize: 18 }}>Melyik ország?</h2><span className="small">{pts('country')}</span></div>
          <div className="grid2">
            {countries.map((c) => (
              <button key={c.name} type="button" className="chip country" aria-pressed={ans.country === c.name}
                onClick={() => onChange({ country: c.name, brand: ans.country === c.name ? ans.brand : '' })}>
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
            : <div className="chips">{cSel.brands.map((b) => <button key={b} type="button" className="chip" aria-pressed={ans.brand === b} onClick={() => onChange({ brand: b })}>{b}</button>)}</div>}
        </section>
      )}

      {cfg.type.on && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="between"><h2 className="h2" style={{ fontSize: 18 }}>Milyen típus?</h2><span className="small">{pts('type')}</span></div>
          <div className="chips">{types.map((t) => <button key={t} type="button" className="chip" aria-pressed={ans.type === t} onClick={() => onChange({ type: t })}>{t}</button>)}</div>
        </section>
      )}

      {cfg.flavor.on && (
        <section style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="between"><h2 className="h2" style={{ fontSize: 18 }}>{need > 1 ? `Melyik ${need} íz?` : 'Melyik íz?'}</h2><span className="small">{cfg.flavor.pts} pont / íz</span></div>
          <div className="small" style={{ marginTop: -4 }}>{need > 1 ? `Ennek a sörnek ${need} íze van. Válassz ki ${need}-t (${myFlavors.length} / ${need}).` : 'Ennek a sörnek 1 íze van.'}</div>
          <div className="chips">{FLAVORS.map((f) => <button key={f} type="button" className="chip" aria-pressed={myFlavors.includes(f)} onClick={() => toggleFlavor(f)}>{f}</button>)}</div>
        </section>
      )}
    </>
  )
}
