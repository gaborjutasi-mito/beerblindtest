export type PropKey = 'country' | 'brand' | 'type' | 'flavor'

export const PROPS: { key: PropKey; label: string; question: string }[] = [
  { key: 'country', label: 'Ország', question: 'Melyik ország?' },
  { key: 'brand', label: 'Márka', question: 'Melyik márka?' },
  { key: 'type', label: 'Típus', question: 'Milyen típus?' },
  { key: 'flavor', label: 'Ízek', question: 'Milyen ízek?' },
]

export const COUNTRIES: { name: string; flag: string; brands: string[] }[] = [
  { name: 'Magyarország', flag: '🇭🇺', brands: ['Soproni', 'Borsodi', 'Kőbányai', 'Arany Ászok', 'Dreher', 'Szalon', 'Rákóczi'] },
  { name: 'Csehország', flag: '🇨🇿', brands: ['Krušovice', 'Pilsner Urquell', 'Kozel', 'Primátor', 'Staropramen', 'Bakalář', 'Budweiser Budvar'] },
  { name: 'Szlovákia', flag: '🇸🇰', brands: ['Šariš', 'Zlatý Bažant', 'Topvar', 'Urpiner', 'Kelt'] },
  { name: 'Németország', flag: '🇩🇪', brands: ['Paulaner', 'Augustiner', 'Löwenbräu', 'Hofbräu', 'Spaten', 'Erdinger'] },
  { name: 'Spanyolország', flag: '🇪🇸', brands: ['Estrella', 'Moritz', 'Alhambra', 'Cruzcampo', 'San Miguel'] },
  { name: 'Olaszország', flag: '🇮🇹', brands: ['Birra Moretti', 'Peroni', 'Ichnusa', 'Birra Messina', 'Poretti'] },
  { name: 'Japán', flag: '🇯🇵', brands: ['Asahi', 'Sapporo', 'Kirin Ichiban'] },
  { name: 'Hollandia', flag: '🇳🇱', brands: ['Heineken', 'Bavaria', 'La Trappe', 'Amstel', 'Zundert'] },
  { name: 'Belgium', flag: '🇧🇪', brands: ['Leffe', 'Jupiler', 'Duvel', 'Westmalle', 'Barbar', 'Bush', 'Chimay', 'Kasteel'] },
  { name: 'USA', flag: '🇺🇸', brands: ['Budweiser', 'Miller', 'Coors', 'Bud Light', 'Michelob Ultra'] },
  { name: 'Egyesült Királyság', flag: '🇬🇧', brands: ['Hobgoblin', "Fuller's", 'Newcastle', 'Guinness', 'BrewDog', "Tennent's", 'Belhaven', 'Iron Maiden'] },
]

export const TYPES = ['Lager', 'Pils', 'Ale', 'IPA', 'Double IPA', 'APA', 'Stout', 'Porter', 'Bock', 'Double Bock', 'Sour', 'Brown lager', 'Belga', 'Märzen', 'Helles', 'Barleywine']

/** Választható ízek (az Excel „Ízek” lapja). Az admin ezekből rendel többet egy sörhöz, a játékos ezekből tippel. */
export const FLAVORS = [
  'Csokoládé', 'Narancs', 'Méz', 'Karamell', 'Kókusz', 'Keksz', 'Szilva', 'Meggy', 'Mangó', 'Kávé', 'Fahéj',
  'Chili', 'Vanília', 'Tonkabab', 'Barack', 'Málna', 'Gyömbér', 'Mogyoró', 'Mák', 'Lime', 'Mogyoróvaj',
  'Makadámdió', 'Juharszirup', 'Trópusi gyümölcsök', 'Alma', 'Dió', 'Chai latte', 'Kardamom', 'Banán', 'Eper',
  'Áfonya', 'Füge','Sajttorta','Mandula',
]

export const ROUND_COLORS = [
  { bg: '#F2A93B', fg: '#2A1A10' }, { bg: '#5A3A22', fg: '#fff' }, { bg: '#C8553D', fg: '#fff' }, { bg: '#8DB255', fg: '#2A1A10' },
  { bg: '#F6C453', fg: '#2A1A10' }, { bg: '#A8324A', fg: '#fff' }, { bg: '#E8833A', fg: '#2A1A10' }, { bg: '#2E1E14', fg: '#fff' },
  { bg: '#EFD9A7', fg: '#2A1A10' }, { bg: '#E98BA0', fg: '#2A1A10' },
]

export const MEDALS = ['/img/medal-gold.png', '/img/medal-silver.png', '/img/medal-bronze.png']

export type PropCfg = { on: boolean; pts: number }
export type GameConfig = Record<PropKey, PropCfg> & {
  countryScope: 'game' | 'all'
  typeScope: 'game' | 'all'
  /** a játékosok a lezárás után, a megosztásig módosíthatják a tippjeiket */
  lateEdit: boolean
}
/** flavor: több íz is tartozhat egy sörhöz (és egy tipphez) */
export type Beer = { country: string; brand: string; type: string; flavor: string[] }
export type Answer = Partial<Beer>

export type Game = {
  id: string
  code: string
  status: 'lobby' | 'playing' | 'closed'
  current_round: number
  beer_count: number
  published: boolean
  config: GameConfig
  /** flavorCounts[i]: az (i+1). sör ízeinek száma, ennyit választhat a játékos */
  options: { countries: string[] | null; types?: string[] | null; flavorCounts?: number[] }
}
export type Player = { id: string; game_id: string; name: string; created_at: string; editing?: boolean }
export type RankRow = { player_id: string; name: string; score: number; hits: number; possible: number; rank: number }

export const DEFAULT_CONFIG: GameConfig = {
  country: { on: true, pts: 2 },
  brand: { on: true, pts: 5 },
  type: { on: true, pts: 2 },
  flavor: { on: true, pts: 1 },
  countryScope: 'game',
  typeScope: 'all',
  lateEdit: false,
}

export const DEFAULT_BEERS: Beer[] = [
  { country: '', brand: '', type: '', flavor: [] },
  { country: '', brand: '', type: '', flavor: [] },
]

export function propOn(cfg: GameConfig, k: PropKey) {
  return k === 'brand' ? cfg.country.on && cfg.brand.on : cfg[k].on
}

export function flagOf(country: string) {
  return COUNTRIES.find((c) => c.name === country)?.flag ?? ''
}

const lc = (s: string) => s.trim().toLowerCase()

/** Régi (szöveges) vagy hiányzó íz mezőből tömböt csinál. */
export function asFlavors(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string' && x.trim() !== '')
  return typeof v === 'string' && v.trim() ? [v.trim()] : []
}

/** Hány tippelt íz szerepel a sör ízei között. */
export function flavorHits(tip: unknown, right: unknown): number {
  const r = new Set(asFlavors(right).map(lc))
  return new Set(asFlavors(tip).map(lc).filter((x) => r.has(x))).size
}

/** Egy tulajdonság értéke megjelenítéshez (az ízeket vesszővel). */
export function propText(b: Partial<Beer> | undefined, k: PropKey): string {
  if (!b) return ''
  if (k === 'flavor') return asFlavors(b.flavor).join(', ')
  const v = b[k] ?? ''
  return k === 'country' && v ? `${flagOf(v)} ${v}` : v
}

/** Ennyi íze van az adott sörnek: a játékos legfeljebb ennyit jelölhet. */
export const flavorNeed = (game: Game, round: number) => Math.max(1, game.options.flavorCounts?.[round - 1] ?? 1)

export function isComplete(game: Game, round: number, ans: Answer) {
  return PROPS.every((p) => !propOn(game.config, p.key)
    || (p.key === 'flavor' ? asFlavors(ans.flavor).length >= flavorNeed(game, round) : !!ans[p.key]))
}
