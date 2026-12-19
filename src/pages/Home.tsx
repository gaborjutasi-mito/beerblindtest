import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Mug } from '../components/ui'

export default function Home() {
  const nav = useNavigate()
  const [code, setCode] = useState('')
  const myGames = Object.keys(localStorage).filter((k) => k.startsWith('admin:')).map((k) => k.slice(6)).slice(-5).reverse()
  return (
    <div className="screen">
      <img src="/img/mystery.png" alt="Címke nélküli sörök kérdőjelekkel" style={{ width: '78%', maxWidth: 300, alignSelf: 'center', marginTop: 8 }} />
      <h1 className="h1">Sör vakteszt</h1>
      <p className="lead">Kóstolj, tippelj, nyerj. Szervezőként állítsd össze a söröket, a játékosok pedig a telefonjukon tippelnek.</p>
      <form className="card" onSubmit={(e) => { e.preventDefault(); if (code.trim()) nav('/j/' + code.trim().toUpperCase()) }}>
        <label className="lbl">Van játékkódod?
          <input className="fld lg" value={code} onChange={(e) => setCode(e.target.value)} placeholder="pl. K7X2P" autoCapitalize="characters" autoComplete="off" />
        </label>
        <button className="btn ghost" type="submit" disabled={!code.trim()}>Csatlakozom</button>
      </form>
      {myGames.length > 0 && (
        <div className="card">
          <div className="h2" style={{ fontSize: 16 }}>Saját játékaim ezen az eszközön</div>
          <div className="chips">{myGames.map((c) => <Link key={c} className="chip" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }} to={'/admin/' + c}>{c}</Link>)}</div>
        </div>
      )}
      <div className="spacer" />
      <div style={{ display: 'flex', justifyContent: 'center' }}><Mug /></div>
      <Link className="btn" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', textDecoration: 'none' }} to="/admin">Új vakteszt szervezése</Link>
    </div>
  )
}
