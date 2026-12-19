import { BrowserRouter, Route, Routes } from 'react-router-dom'
import { configured } from './lib/supabase'
import Home from './pages/Home'
import AdminSetup from './pages/AdminSetup'
import AdminGame from './pages/AdminGame'
import PlayerGame from './pages/PlayerGame'

export default function App() {
  return (
    <div className="shell">
      {!configured ? (
        <div className="screen center">
          <h1 className="h1" style={{ fontSize: 26 }}>Hiányzó beállítás</h1>
          <p className="lead">Add meg a VITE_SUPABASE_URL és VITE_SUPABASE_ANON_KEY környezeti változókat.</p>
        </div>
      ) : (
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/admin" element={<AdminSetup />} />
            <Route path="/admin/:code" element={<AdminGame />} />
            <Route path="/j/:code" element={<PlayerGame />} />
            <Route path="*" element={<Home />} />
          </Routes>
        </BrowserRouter>
      )}
    </div>
  )
}
