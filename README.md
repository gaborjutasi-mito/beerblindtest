# Sör vakteszt

Mobilra optimalizált böngészős játék sörök vakteszteléséhez. Az admin összeállítja a söröket
(2–10 db) és a kitalálandó tulajdonságokat (ország, márka, típus, íz) pontszámokkal, a játékosok
egy linken vagy QR-kóddal csatlakoznak, és körönként tippelnek. A végén eredménytábla, érmek, konfetti.

**Technológia:** React + Vite (TypeScript), Supabase (Postgres + Realtime), Vercel hosting.

## Útvonalak

| URL | Mire való |
| --- | --- |
| `/` | Főoldal: új játék szervezése vagy csatlakozás kóddal |
| `/admin` | Új játék beállítása (az előző beállításokat megjegyzi) |
| `/admin/KÓD` | Admin vezérlő: váróterem QR-kóddal, körök léptetése, eredmény, megosztás |
| `/j/KÓD` | Játékos nézet |

Az admin jogosultság a játékot létrehozó eszköz böngészőjében tárolódik (localStorage).

## Telepítés (egyszeri, ingyenes)

### 1. Supabase
1. Regisztrálj a https://supabase.com oldalon, és hozz létre egy új projektet (Free plan, régió: pl. Frankfurt).
2. A projektben nyisd meg az **SQL Editor**t, és sorban futtasd (**Run**) a `supabase/migrations` mappa fájljait (0001, 0002, 0003, …).
3. **Project Settings → API** alatt jegyezd fel a **Project URL**-t és az **anon public** kulcsot.

### 2. Vercel
1. A https://vercel.com oldalon **Add New → Project**, és importáld ezt a GitHub repót.
2. A **Framework Preset** legyen *Vite* (automatikusan felismeri).
3. **Environment Variables**:
   - `VITE_SUPABASE_URL` = a Supabase Project URL
   - `VITE_SUPABASE_ANON_KEY` = az anon public kulcs
4. **Deploy**. Kész, a kapott `*.vercel.app` címen fut az app.

### Helyi fejlesztés
```bash
cp .env.example .env.local   # töltsd ki a Supabase adataival
npm install
npm run dev
```

## Biztonság röviden
- Minden írás szerveroldali (security definer) függvényeken keresztül történik.
- A helyes válaszok (`beers`) és a tippek (`answers`) közvetlenül nem olvashatók; a játékosok
  csak az admin által megosztott eredményt látják.
- A Supabase ingyenes projektje egy hét inaktivitás után alvó módba kerül; ilyenkor a
  Supabase felületén egy kattintással újraindítható.

## Sörlista és ízek
A beépített ország/márka, típus és íz lista a `src/lib/data.ts` fájlban van (az Excel tisztított változata:
`COUNTRIES`, `TYPES`, `FLAVORS`).

## Ízek pontozása
Az admin sörönként egy vagy több ízt jelöl ki a listából. A játékos látja, hány íze van az adott sörnek
(pl. „Melyik 2 íz?”), és legfeljebb ennyit jelölhet be. Minden eltalált íz annyi pontot ér, amennyit az
admin az „Ízek”-hez beállított (alapból 1), és egy találatnak számít. Mivel nem lehet több ízt jelölni,
mint ahány a sörnek van, a „mindent bejelölök” stratégia nem működik.

## Választható országok és típusok
Az országnál és a típusnál az admin beállíthatja, hogy a játékosok a teljes listából vagy csak a játékban
szereplő értékekből választhassanak.

## Utólagos módosítás
Ha az admin a beállításoknál bekapcsolja, a játékosok a verseny lezárása után, az eredmény megosztásáig
átrendezhetik (húzással) és javíthatják a tippjeiket. Az admin látja, ki módosít éppen. Megosztáskor mindig a
legutóbb elmentett tippek számítanak; a félbehagyott, nem mentett módosítás elvész.

> Frissítéskor futtasd le a Supabase SQL Editorban a `0004_multi_flavor.sql`, majd a
> `0005_type_scope_late_edit.sql` migrációt is.
