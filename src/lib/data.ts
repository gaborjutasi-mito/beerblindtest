export type PropKey = 'country' | 'brand' | 'type' | 'flavor'

export const PROPS: { key: PropKey; label: string; question: string }[] = [
  { key: 'country', label: 'Ország', question: 'Melyik ország?' },
  { key: 'brand', label: 'Márka', question: 'Melyik márka?' },
  { key: 'type', label: 'Típus', question: 'Milyen típus?' },
  { key: 'flavor', label: 'Íz', question: 'Milyen az íze?' },
]

export const COUNTRIES: { name: string; flag: string; brands: string[] }[] = [
  { name: 'Magyarország', flag: '🇭🇺', brands: ['Soproni', 'Borsodi', 'Kőbányai', 'Arany Ászok', 'Dreher', 'Szalon', 'Rákóczi'] },
  { name: 'Csehország', flag: '🇨🇿', brands: ['Krušovice', 'Pilsner Urquell', 'Kozel', 'Primátor', 'Staropramen', 'Bakalář', 'Budweiser Budvar'] },
  { name: 'Szlovákia', flag: '🇸🇰', brands: ['Šariš', 'Zlatý Bažant', 'Topvar', 'Urpiner', 'Kelt'] },
  { name: 'Németország', flag: '🇩🇪', brands: ['Paulaner', 'Augustiner', 'Löwenbräu', 'Hofbräu', 'Spaten', 'Erdinger'] },
  { name: 'Spanyolország', flag: '🇪🇸', brands: ['Estrella', 'Moritz', 'Alhambra', 'Cruzcampo', 'San Miguel'] },
  { name: 'Olaszország', flag: '🇮🇹', brands: ['Birra Moretti', 'Peroni', 'Ichnusa', 'Birra Messina', 'Poretti'] },
  { name: 'Japán', flag: '🇯🇵', brands: ['Asahi', 'Sapporo', 'Kirin Ichiban'] },
  { name: 'Hollandia', flag: '🇳🇱', brands: ['Heineken', 'Bavaria', 'La Trappe', 'Amstel'] },
  { name: 'Belgium', flag: '🇧🇪', brands: ['Leffe', 'Jupiler', 'Duvel', 'Westmalle', 'Barbar', 'Bush', 'Chimay', 'Kasteel'] },
  { name: 'USA', flag: '🇺🇸', brands: ['Budweiser', 'Miller', 'Coors'] },
]

export const TYPES = ['Lager', 'Pils', 'Ale', 'IPA', 'APA', 'Stout', 'Porter', 'Sour', 'Brown lager', 'Belga', 'Märzen', 'Helles', 'Tripel']

export const ROUND_COLORS = [
  { bg: '#F2A93B', fg: '#2A1A10' }, { bg: '#5A3A22', fg: '#fff' }, { bg: '#C8553D', fg: '#fff' }, { bg: '#8DB255', fg: '#2A1A10' },
  { bg: '#F6C453', fg: '#2A1A10' }, { bg: '#A8324A', fg: '#fff' }, { bg: '#E8833A', fg: '#2A1A10' }, { bg: '#2E1E14', fg: '#fff' },
  { bg: '#EFD9A7', fg: '#2A1A10' }, { bg: '#E98BA0', fg: '#2A1A10' },
]

export const MEDALS = ['/img/medal-gold.png', '/img/medal-silver.png', '/img/medal-bronze.png']

export type PropCfg = { on: boolean; pts: number }
export type GameConfig = Record<PropKey, PropCfg> & { countryScope: 'game' | 'all' }
export type Beer = { country: string; brand: string; type: string; flavor: string }
export type Answer = Partial<Beer>

export type Game = {
  id: string
  code: string
  status: 'lobby' | 'playing' | 'closed'
  current_round: number
  beer_count: number
  published: boolean
  config: GameConfig
  options: { countries: string[] | null; flavors: string[] }
}
export type Player = { id: string; game_id: string; name: string; created_at: string }
export type RankRow = { player_id: string; name: string; score: number; hits: number; possible: number; rank: number }

export const DEFAULT_CONFIG: GameConfig = {
  country: { on: true, pts: 2 },
  brand: { on: true, pts: 5 },
  type: { on: true, pts: 2 },
  flavor: { on: true, pts: 3 },
  countryScope: 'game',
}

export const DEFAULT_BEERS: Beer[] = [
  { country: '', brand: '', type: '', flavor: '' },
  { country: '', brand: '', type: '', flavor: '' },
]

export function propOn(cfg: GameConfig, k: PropKey) {
  return k === 'brand' ? cfg.country.on && cfg.brand.on : cfg[k].on
}

export function flagOf(country: string) {
  return COUNTRIES.find((c) => c.name === country)?.flag ?? ''
}
