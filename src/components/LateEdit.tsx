import { useEffect, useState } from 'react'
import { DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors } from '@dnd-kit/core'
import type { DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { api, errorText, store } from '../lib/api'
import type { DraftItem, PlayerAuth } from '../lib/api'
import { PROPS, ROUND_COLORS, asFlavors, flavorNeed, isComplete, propOn, propText } from '../lib/data'
import type { Answer, Game } from '../lib/data'
import { Questions } from './Questions'
import { Loading } from './ui'

const tooMany = (game: Game, round: number, ans: Answer) =>
  propOn(game.config, 'flavor') && asFlavors(ans.flavor).length > flavorNeed(game, round)

/** A verseny lezárása után: a játékos átrendezi és javítja az összes tippjét, majd egyben elmenti. */
export function LateEdit({ game, me, onDone }: { game: Game; me: PlayerAuth; onDone: () => Promise<void> }) {
  // a lista sorrendje a sörök sorrendje: az i-edik kártya az (i+1). sör tippje
  const [items, setItems] = useState<DraftItem[] | null>(() => store.draft(game.code))
  const [open, setOpen] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const loaded = items !== null

  useEffect(() => { window.scrollTo(0, 0) }, [])
  useEffect(() => {
    if (loaded) return
    let alive = true
    const load = () => api.myAnswers(me.player_id, me.secret)
      .then((as) => { if (alive) { setItems(as.map((ans, i) => ({ id: i + 1, ans }))); setError('') } })
      .catch((e) => { if (alive) { setError(errorText(e)); window.setTimeout(() => alive && load(), 3000) } })
    void load()
    return () => { alive = false }
  }, [loaded, me])

  if (!items) return error ? <div className="screen center"><div className="err" role="alert">{error}</div></div> : <Loading />

  const change = (next: DraftItem[]) => { setItems(next); store.setDraft(game.code, next); setError('') }

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    change(arrayMove(items!, items!.findIndex((x) => x.id === active.id), items!.findIndex((x) => x.id === over.id)))
  }

  async function finish(fn: () => Promise<void>) {
    setBusy(true); setError('')
    try {
      await fn()
      store.setDraft(game.code, null)
      await onDone()
    } catch (e) { setError(errorText(e)) } finally { setBusy(false) }
  }

  function save() {
    const bad = items!.findIndex((x, i) => tooMany(game, i + 1, x.ans))
    if (bad >= 0) {
      setOpen(items![bad].id)
      return setError(`A(z) ${bad + 1}. sörnek csak ${flavorNeed(game, bad + 1)} íze van. Vedd ki a felesleges ízt a mentéshez.`)
    }
    void finish(() => api.saveEdit(me.player_id, me.secret, items!.map((x) => x.ans)))
  }

  function cancel() {
    if (store.draft(game.code) && !window.confirm('Elveted a módosításaidat? Az eredeti tippjeid maradnak meg.')) return
    void finish(() => api.setEditing(me.player_id, me.secret, false))
  }

  const pos = (id: string | number) => items.findIndex((x) => x.id === id) + 1

  return (
    <div className="screen" style={{ paddingBottom: 0 }}>
      <div className="between" style={{ alignItems: 'center' }}>
        <div style={{ fontWeight: 600, fontSize: 14 }}>{me.name}</div>
        <button type="button" className="chip sm" disabled={busy} onClick={cancel}>Mégse</button>
      </div>
      <h1 className="h1">Tippjeid módosítása</h1>
      <p className="lead">Felcseréltél két sört? A jobb oldali fogantyúnál fogva húzd a tippet a megfelelő sorszámhoz. Ha egy tippen javítanál, koppints rá.</p>

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}
        accessibility={{
          screenReaderInstructions: { draggable: 'Szóközzel vedd fel a tippet, a fel és le nyíllal mozgasd, szóközzel tedd le, Esc a mégse.' },
          announcements: {
            onDragStart: ({ active }) => `Felvetted a(z) ${pos(active.id)}. sör tippjét.`,
            onDragOver: ({ over }) => (over ? `Most a(z) ${pos(over.id)}. sörnél van.` : undefined),
            onDragEnd: ({ over }) => (over ? `Letetted a(z) ${pos(over.id)}. sörhöz.` : 'Letetted.'),
            onDragCancel: () => 'Az áthelyezés elvetve.',
          },
        }}>
        <SortableContext items={items} strategy={verticalListSortingStrategy}>
          {items.map((x) => (
            <TipCard key={x.id} item={x} game={game} open={open === x.id}
              onToggle={() => setOpen(open === x.id ? null : x.id)}
              onChange={(patch) => change(items.map((y) => (y.id === x.id ? { ...y, ans: { ...y.ans, ...patch } } : y)))} />
          ))}
        </SortableContext>
      </DndContext>

      <div className="sticky" style={{ zIndex: 5 }}>
        {error && <div className="err" role="alert" style={{ marginBottom: 8 }}>{error}</div>}
        <button type="button" className="btn" disabled={busy} onClick={save}>{busy ? 'Mentés…' : 'Elmentem a módosításokat'}</button>
      </div>
    </div>
  )
}

function TipCard({ item, game, open, onToggle, onChange }: {
  item: DraftItem; game: Game; open: boolean; onToggle: () => void; onChange: (patch: Answer) => void
}) {
  const { setNodeRef, setActivatorNodeRef, attributes, listeners, transform, transition, isDragging, newIndex } = useSortable({ id: item.id })
  // húzás közben is azt a sorszámot mutatja, ahová a tipp kerülne
  const round = newIndex + 1
  const col = ROUND_COLORS[(round - 1) % ROUND_COLORS.length]
  const props = PROPS.filter((p) => propOn(game.config, p.key))
  const over = tooMany(game, round, item.ans)
  return (
    <div ref={setNodeRef} className={'card tip' + (isDragging ? ' dragging' : '')} style={{ transform: CSS.Translate.toString(transform), transition }}>
      <div className="row" style={{ alignItems: 'stretch' }}>
        <button type="button" className="tip-main" aria-expanded={open} onClick={onToggle}>
          <span className="tip-num" style={{ background: col.bg, color: col.fg }}>{round}</span>
          <span className="tip-props">
            {props.map((p) => (
              <span key={p.key}><span className="small">{p.label}: </span>{propText(item.ans, p.key) || '–'}</span>
            ))}
            {over
              ? <span className="tip-warn">Ennek a sörnek csak {flavorNeed(game, round)} íze van, vegyél ki a tippből.</span>
              : !isComplete(game, round, item.ans) && <span className="tip-warn">Hiányos tipp</span>}
            <span className="tip-edit">{open ? 'Bezárás' : 'Módosítás'}</span>
          </span>
        </button>
        <button type="button" ref={setActivatorNodeRef} className="grip" {...attributes} {...listeners} aria-label={`${round}. sör tippjének áthúzása`}>
          <svg width="14" height="22" viewBox="0 0 14 22" aria-hidden="true" fill="currentColor">
            {[3, 11, 19].map((y) => <g key={y}><circle cx="3" cy={y} r="2" /><circle cx="11" cy={y} r="2" /></g>)}
          </svg>
        </button>
      </div>
      {open && <>
        <Questions game={game} round={round} ans={item.ans} onChange={onChange} />
        <button type="button" className="btn ghost" onClick={onToggle}>Kész</button>
      </>}
    </div>
  )
}
