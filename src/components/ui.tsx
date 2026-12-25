import { useMemo } from 'react'
import { MEDALS } from '../lib/data'

export function BeerCan({ num, bg, fg, height = 260, className = 'bob' }: { num: string | number; bg: string; fg: string; height?: number; className?: string }) {
  const w = Math.round((height * 302) / 640)
  const d = Math.round(w * 0.78)
  const fs = String(num).length > 2 ? Math.round(d * 0.3) : Math.round(d * 0.55)
  return (
    <div className={'can ' + className} style={{ width: w, height }}>
      <img src="/img/can.png" alt="" />
      <div className="num" style={{ width: d, height: d, background: bg, color: fg, fontSize: fs }}>{num}</div>
    </div>
  )
}

export function Medal({ rank, size }: { rank: number; size: number }) {
  if (rank >= 1 && rank <= 3) {
    const d = Math.round(size * 0.44)
    return (
      <div className="medal" style={{ width: size, height: size }} aria-label={`${rank}. hely`}>
        <img src={MEDALS[rank - 1]} alt="" />
        <span style={{ width: d, height: d, fontSize: Math.round(size * 0.26) }}>{rank}</span>
      </div>
    )
  }
  return (
    <div className="medal-plain" style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }} aria-label={`${rank}. hely`}>
      {rank}
    </div>
  )
}

export function Mug() {
  return (
    <svg width="56" height="56" viewBox="0 0 64 64" role="img" aria-label="Töltődő söröskorsó">
      <defs><clipPath id="mugIn"><rect x="13" y="14" width="28" height="40" rx="3" /></clipPath></defs>
      <g clipPath="url(#mugIn)">
        <g className="pour">
          <rect x="13" y="20" width="28" height="40" fill="#F2A93B" />
          <rect x="13" y="14" width="28" height="7" rx="3" fill="#FFF6E2" />
          <circle cx="20" cy="40" r="1.4" fill="#FFE2A8" />
          <circle cx="31" cy="46" r="1.2" fill="#FFE2A8" />
          <circle cx="26" cy="32" r="1" fill="#FFE2A8" />
        </g>
      </g>
      <rect x="11" y="12" width="32" height="44" rx="5" fill="none" stroke="#2A1A10" strokeWidth="3.5" />
      <path d="M43 22h6a6 6 0 0 1 6 6v10a6 6 0 0 1-6 6h-6" fill="none" stroke="#2A1A10" strokeWidth="3.5" />
    </svg>
  )
}

export function Confetti() {
  const pieces = useMemo(() => {
    const cols = ['#F5C542', '#F2A93B', '#C8553D', '#FFF3D6', '#8DB255', '#5A3A22']
    return Array.from({ length: 60 }, (_, i) => ({
      left: `${(i * 37) % 100}%`, background: cols[i % cols.length],
      animationDelay: `${((i * 0.13) % 2.6).toFixed(2)}s`, animationDuration: `${(2.4 + (i % 5) * 0.4).toFixed(2)}s`,
    }))
  }, [])
  return <div className="confetti" aria-hidden="true">{pieces.map((s, i) => <i key={i} style={s} />)}</div>
}

export function Toggle({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} className="toggle" disabled={disabled} onClick={() => onChange(!on)}>
      <span />
    </button>
  )
}

export function Check({ done }: { done: boolean }) {
  return done ? (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="8" fill="#3E7B27" /><path d="M4.5 8.2l2.3 2.3 4.7-4.9" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="8" r="7" fill="none" stroke="#B5A58C" strokeWidth="2" strokeDasharray="3 3" /></svg>
  )
}

export function EditMark() {
  return <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2.5 13.5l.7-3 7.6-7.6a1.4 1.4 0 0 1 2 0l.3.3a1.4 1.4 0 0 1 0 2l-7.6 7.6z" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" /></svg>
}

export function Loading({ text = 'Betöltés…' }: { text?: string }) {
  return <div className="screen center"><Mug /><p className="lead">{text}</p></div>
}
