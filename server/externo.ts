// Dados de fora: previsão do tempo (Open-Meteo) e satélite Sentinel-2 (Planetary Computer).
import turfBbox from '@turf/bbox'
import type { DiaAgua } from '../shared/agua.ts'
import type { HoraClima } from '../shared/regras.ts'
import type { Banco } from './db/banco.ts'

const cache = new Map<string, { ate: number; v: Promise<unknown> }>()
function guardar<T>(chave: string, min: number, f: () => Promise<T>): Promise<T> {
  const c = cache.get(chave)
  if (c && c.ate > Date.now()) return c.v as Promise<T>
  if (cache.size > 2000) cache.clear()
  const v = f()
  cache.set(chave, { ate: Date.now() + min * 60_000, v })
  v.catch(() => cache.delete(chave))
  return v
}
async function pedir(url: string, init?: RequestInit) {
  const r = await fetch(url, { ...init, signal: AbortSignal.timeout(25_000) })
  if (!r.ok) throw new Error(`${new URL(url).host} respondeu ${r.status}`)
  return r
}

export async function clima(lat: number, lng: number) {
  const la = lat.toFixed(2),
    ln = lng.toFixed(2)
  return guardar(`clima${la},${ln}`, 30, async () => {
    const chave = process.env.OPENMETEO_CHAVE
    const base = `${chave ? 'https://customer-api.open-meteo.com' : 'https://api.open-meteo.com'}/v1/forecast?latitude=${la}&longitude=${ln}&timezone=auto&forecast_days=7${chave ? `&apikey=${chave}` : ''}`
    const [j, a] = await Promise.all([
      pedir(
        `${base}&hourly=temperature_2m,relative_humidity_2m,precipitation,precipitation_probability,wind_speed_10m,wind_direction_10m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,precipitation_probability_max,weather_code,wind_speed_10m_max`,
      ).then(r => r.json() as any),
      // Chuva e evapotranspiração dos últimos três meses, para o balanço de água. Se falhar, a previsão segue sem ele.
      pedir(`${base}&past_days=92&daily=precipitation_sum,et0_fao_evapotranspiration`)
        .then(r => r.json() as any)
        .catch(e => void console.warn('Balanço de água:', e.message)),
    ])
    const h = j.hourly,
      d = j.daily,
      agua: DiaAgua[] = (a?.daily?.time ?? []).map((data: string, i: number) => ({
        data,
        chuva: a.daily.precipitation_sum[i] ?? 0,
        et0: a.daily.et0_fao_evapotranspiration[i] ?? 0,
      }))
    return {
      agua,
      horas: h.time.map((hora: string, i: number): HoraClima => ({
        hora,
        temp: h.temperature_2m[i],
        umidade: h.relative_humidity_2m[i],
        vento: h.wind_speed_10m[i],
        rumo: h.wind_direction_10m[i] ?? 0,
        chuva: h.precipitation[i],
        probChuva: h.precipitation_probability[i] ?? 0,
        codigo: h.weather_code[i] ?? 3,
        noite: h.is_day?.[i] === 0,
      })),
      dias: d.time.map((data: string, i: number) => ({
        data,
        max: d.temperature_2m_max[i],
        min: d.temperature_2m_min[i],
        chuva: d.precipitation_sum[i],
        prob: d.precipitation_probability_max[i],
        codigo: d.weather_code[i],
        vento: d.wind_speed_10m_max[i],
      })),
    }
  })
}

const ESTADOS: Record<string, string> = {
  Acre: 'AC',
  Alagoas: 'AL',
  Amapá: 'AP',
  Amazonas: 'AM',
  Bahia: 'BA',
  Ceará: 'CE',
  'Distrito Federal': 'DF',
  'Espírito Santo': 'ES',
  Goiás: 'GO',
  Maranhão: 'MA',
  'Mato Grosso': 'MT',
  'Mato Grosso do Sul': 'MS',
  'Minas Gerais': 'MG',
  Pará: 'PA',
  Paraíba: 'PB',
  Paraná: 'PR',
  Pernambuco: 'PE',
  Piauí: 'PI',
  'Rio de Janeiro': 'RJ',
  'Rio Grande do Norte': 'RN',
  'Rio Grande do Sul': 'RS',
  Rondônia: 'RO',
  Roraima: 'RR',
  'Santa Catarina': 'SC',
  'São Paulo': 'SP',
  Sergipe: 'SE',
  Tocantins: 'TO',
}
export interface Lugar {
  nome: string
  uf: string
  municipio: string
  lat: number
  lng: number
}
/** Cidades e localidades do Brasil pelo nome, as maiores primeiro. */
export async function buscarLugar(nome: string) {
  return guardar(`lugar${nome.toLowerCase()}`, 1440, async () => {
    const chave = process.env.OPENMETEO_CHAVE,
      p = new URLSearchParams({
        name: nome,
        count: '12',
        language: 'pt',
        format: 'json',
        countryCode: 'BR',
        ...(chave && { apikey: chave }),
      })
    const j = (await (
      await pedir(`${chave ? 'https://customer-geocoding-api.open-meteo.com' : 'https://geocoding-api.open-meteo.com'}/v1/search?${p}`)
    ).json()) as any
    return ((j.results ?? []) as any[])
      .filter(x => /^(PPL|ADM)/.test(x.feature_code))
      .map((x): Lugar => ({
        nome: x.name,
        uf: ESTADOS[x.admin1] ?? '',
        municipio: x.admin2 && x.admin2 !== x.name ? x.admin2 : '',
        lat: x.latitude,
        lng: x.longitude,
      }))
  })
}

const PC = 'https://planetarycomputer.microsoft.com/api'
// Desde 2022 (processamento 04.00) as bandas L2A têm +1000 somados; o −2000 no divisor corrige isso.
const NDVI = '(B08-B04)/(B08+B04-2000)'
const VALIDO = '((SCL==4)|(SCL==5)|(SCL==6)|(SCL==7))' // vegetação, solo, água e não classificado; fora nuvens e sombras
export const CENA = /^S2[A-D]_MSIL2A_\d{8}T\d{6}_R\d{3}_T[0-9A-Z]{5}_\d{8}T\d{6}$/

async function cenas(bbox: number[], dias: number) {
  const de = new Date(Date.now() - dias * 86_400_000).toISOString()
  const j = (await (
    await pedir(`${PC}/stac/v1/search`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        collections: ['sentinel-2-l2a'],
        bbox,
        datetime: `${de}/..`,
        query: { 'eo:cloud_cover': { lt: 45 } },
        sortby: [{ field: 'datetime', direction: 'desc' }],
        limit: 30,
      }),
    })
  ).json()) as any
  const vistos = new Set<string>()
  return (j.features as any[])
    .map(f => ({
      id: f.id as string,
      data: (f.properties.datetime as string).slice(0, 10),
      nuvens: f.properties['eo:cloud_cover'] as number,
    }))
    .filter(f => CENA.test(f.id) && !vistos.has(f.data) && vistos.add(f.data))
}
async function mediaNdvi(cena: string, geometry: unknown) {
  const p = new URLSearchParams([
    ['collection', 'sentinel-2-l2a'],
    ['item', cena],
    ['assets', 'B04'],
    ['assets', 'B08'],
    ['assets', 'SCL'],
    ['asset_as_band', 'true'],
    ['expression', `where(${VALIDO},${NDVI},0);where(${VALIDO},1,0)`],
    ['p', '10'],
    ['p', '90'],
    ['max_size', '512'],
  ])
  const j = (await (
    await pedir(`${PC}/data/v1/item/statistics?${p}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ type: 'Feature', properties: {}, geometry }),
    })
  ).json()) as any
  const [n, v] = Object.values(j.properties.statistics) as any[]
  if (!v || v.mean < 0.7) return null // mais de 30 % do talhão coberto por nuvem ou sombra
  return { media: n.mean / v.mean, p10: v.mean > 0.98 ? n.percentile_10 : null, p90: v.mean > 0.98 ? n.percentile_90 : null }
}

/** Busca passagens novas do satélite e mede o vigor de cada talhão. Sem drone nem sensor. */
export async function atualizarNdvi(b: Banco, orgId: string, fazendaId: string, dias = 120, maxCenas = 8) {
  const areas = await b.q("select id,geometria from areas where org_id=$1 and fazenda_id=$2 and tipo='talhao' and not arquivada", [
    orgId,
    fazendaId,
  ])
  if (!areas.length) return { novas: 0, falhas: 0 }
  const bbox = turfBbox({
    type: 'FeatureCollection',
    features: areas.map(a => ({ type: 'Feature', properties: {}, geometry: a.geometria })),
  } as GeoJSON.FeatureCollection)
  const tem = new Set((await b.q('select area_id,data from ndvi where org_id=$1', [orgId])).map(l => l.area_id + l.data))
  const fila = (await cenas(bbox, dias)).slice(0, maxCenas).flatMap(c => areas.filter(a => !tem.has(a.id + c.data)).map(a => ({ c, a })))
  let novas = 0,
    falhas = 0
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let t = fila.shift(); t; t = fila.shift()) {
        try {
          const m = await mediaNdvi(t.c.id, t.a.geometria)
          if (!m) continue
          await b.q('insert into ndvi (org_id,area_id,data,media,p10,p90,cena) values ($1,$2,$3,$4,$5,$6,$7) on conflict do nothing', [
            orgId,
            t.a.id,
            t.c.data,
            m.media,
            m.p10,
            m.p90,
            t.c.id,
          ])
          novas++
        } catch (e) {
          falhas++
          console.warn('NDVI:', (e as Error).message)
        }
      }
    }),
  )
  if (!novas && falhas) throw new Error('O serviço de satélite não respondeu.')
  return { novas, falhas }
}
export function ladrilhoNdvi(cena: string, z: number, x: number, y: number) {
  return guardar(`t${cena}${z}/${x}/${y}`, 180, async () => {
    const p = new URLSearchParams([
      ['collection', 'sentinel-2-l2a'],
      ['item', cena],
      ['assets', 'B04'],
      ['assets', 'B08'],
      ['asset_as_band', 'true'],
      ['expression', NDVI],
      ['rescale', '0.2,0.95'],
      ['colormap_name', 'rdylgn'],
      ['resampling', 'bilinear'],
    ])
    return new Uint8Array(await (await pedir(`${PC}/data/v1/item/tiles/WebMercatorQuad/${z}/${x}/${y}@2x.png?${p}`)).arrayBuffer())
  })
}
