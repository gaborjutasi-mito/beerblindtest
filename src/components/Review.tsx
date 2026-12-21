import { PROPS, ROUND_COLORS, asFlavors, flavorHits, propOn, propText } from '../lib/data'
import type { Beer, GameConfig, PropKey } from '../lib/data'

const norm = (s?: string) => (s ?? '').trim().toLowerCase()
const isHit = (a?: string, b?: string) => norm(a) !== '' && norm(a) === norm(b)
const show = (b: Partial<Beer> | undefined, k: PropKey) => propText(b, k) || '–'

function Num({ n }: { n: number }) {
  const col = ROUND_COLORS[(n - 1) % ROUND_COLORS.length]
  return <span className="tbl-num" style={{ background: col.bg, color: col.fg }}>{n}</span>
}

function Cell({ k, tip, right, showRight }: { k: PropKey; tip?: Partial<Beer>; right?: Partial<Beer>; showRight: boolean }) {
  if (k === 'flavor') {
    const n = asFlavors(right?.flavor).length
    const hits = flavorHits(tip?.flavor, right?.flavor)
    const cls = hits === 0 ? 'miss' : hits >= n ? 'hit' : 'part'
    return (
      <td className={cls}>
        <span className="mark" aria-label={`${hits} / ${n} íz talált`}>{hits === 0 ? '✗' : '✓'} {hits}/{n}</span> {show(tip, k)}
        {hits < n && showRight && <div className="right">helyes: {show(right, k)}</div>}
      </td>
    )
  }
  const ok = isHit(tip?.[k], right?.[k])
  return (
    <td className={ok ? 'hit' : 'miss'}>
      <span className="mark" aria-label={ok ? 'talált' : 'nem talált'}>{ok ? '✓' : '✗'}</span> {show(tip, k)}
      {!ok && showRight && <div className="right">helyes: {show(right, k)}</div>}
    </td>
  )
}

/** Player's own tips vs. the correct answers, one row per beer. */
export function MyReview({ config, rows }: { config: GameConfig; rows: { round: number; beer: Beer; answer: Beer }[] }) {
  const props = PROPS.filter((p) => propOn(config, p.key))
  return (
    <details className="review">
      <summary>Mit találtam el? <span className="small">tippjeim sörönként</span></summary>
      <div className="tbl-wrap">
        <table className="tbl">
          <thead><tr><th>Sör</th>{props.map((p) => <th key={p.key}>{p.label}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.round}>
                <td><Num n={r.round} /></td>
                {props.map((p) => <Cell key={p.key} k={p.key} tip={r.answer} right={r.beer} showRight />)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}

/** Admin: every player's tips, grouped by beer. */
export function AllReview({ config, beers, players, answers }: {
  config: GameConfig
  beers: (Beer & { idx: number })[]
  players: { id: string; name: string }[]
  answers: (Partial<Beer> & { player_id: string; round: number })[]
}) {
  const props = PROPS.filter((p) => propOn(config, p.key))
  return (
    <details className="review">
      <summary>Összes tipp és találat <span className="small">játékosonként, sörönként</span></summary>
      {beers.map((b) => (
        <div key={b.idx} style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
          <div className="row" style={{ gap: 8, alignItems: 'flex-start' }}>
            <Num n={b.idx} />
            <div style={{ fontSize: 13, lineHeight: 1.4, paddingTop: 3 }}>{props.map((p) => show(b, p.key)).join(' · ')}</div>
          </div>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead><tr><th>Játékos</th>{props.map((p) => <th key={p.key}>{p.label}</th>)}</tr></thead>
              <tbody>
                {players.map((pl) => {
                  const a = answers.find((x) => x.player_id === pl.id && x.round === b.idx)
                  return (
                    <tr key={pl.id}>
                      <td className="who">{pl.name}</td>
                      {props.map((p) => <Cell key={p.key} k={p.key} tip={a} right={b} showRight={false} />)}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </details>
  )
}
