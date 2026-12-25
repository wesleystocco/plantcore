// O tempo vem de três serviços públicos com uso comercial liberado: MET Norway (previsão), NOAA (chuva dos pluviômetros)
// e NASA POWER (calor, sol, umidade e vento). Aqui a internet é trocada por respostas no formato de cada um.
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { clima } from '../server/clima.ts'
import { et0 } from '../shared/agua.ts'
import { somarDias } from '../shared/regras.ts'
import { montar, type Pessoa } from './apoio.ts'

const H = 3_600_000
const AGORA = Date.parse('2026-12-24T23:20:00Z') // 20h20 em Brasília, 19h20 em Cuiabá
interface Ponto {
  temp: number
  umidade: number
  vento: number
  rumo: number
  chuva: number
  simbolo: string
}
type Muda = (hora: string) => Partial<Ponto> | undefined

/** Previsão como a MET Norway manda: sessenta horas de hora em hora, depois blocos de seis horas, sempre em UTC. */
function previsao(muda: Muda = () => undefined) {
  const inicio = Math.floor(Date.now() / H) * H,
    virada = Date.parse('2026-12-27T12:00:00Z'),
    timeseries = []
  for (let em = inicio; em <= inicio + 225 * H; em += em < virada ? H : 6 * H) {
    const time = new Date(em).toISOString().replace('.000', ''),
      p: Ponto = { temp: 25, umidade: 70, vento: 2, rumo: 90, chuva: 0, simbolo: 'cloudy', ...muda(time) }
    const seis = {
      summary: { symbol_code: p.simbolo },
      details: { precipitation_amount: p.chuva, air_temperature_max: p.temp + 3, air_temperature_min: p.temp - 3 },
    }
    timeseries.push({
      time,
      data: {
        instant: {
          details: { air_temperature: p.temp, relative_humidity: p.umidade, wind_speed: p.vento, wind_from_direction: p.rumo },
        },
        ...(em < virada && { next_1_hours: { summary: { symbol_code: p.simbolo }, details: { precipitation_amount: p.chuva } } }),
        next_6_hours: seis,
      },
    })
  }
  return { geometry: { type: 'Point', coordinates: [-53.61, -28.64, 400] }, properties: { timeseries } }
}
/** Médias diárias da NASA. Os três últimos dias ainda não chegaram e o sol atrasa mais dois. */
function nasa(url: URL) {
  const parameter: Record<string, Record<string, number>> = {}
  for (const n of url.searchParams.get('parameters')!.split(',')) parameter[n] = {}
  const dia = (n: string) => url.searchParams.get(n)!.replace(/(....)(..)(..)/, '$1-$2-$3')
  for (let d = dia('start'); d <= dia('end'); d = somarDias(d, 1))
    for (const [n, v] of Object.entries({
      T2M_MAX: 30,
      T2M_MIN: 18,
      RH2M: 72,
      WS2M: 1.4,
      ALLSKY_SFC_SW_DWN: 24,
      PRECTOTCORR: 3,
    }))
      if (parameter[n]) parameter[n][d.replaceAll('-', '')] = d > '2026-12-21' || (n.startsWith('ALLSKY') && d > '2026-12-19') ? -999 : v
  return { geometry: { coordinates: [-53.61, -28.64, 412] }, properties: { parameter } }
}
/** Um ponto da grade da NOAA: quatro bytes, em décimos de milímetro. */
const quatroBytes = (v: number) => {
  const b = Buffer.alloc(4)
  b.writeFloatLE(v)
  return new Response(b, { status: 206 })
}
const negado = (status = 503) => new Response('indisponível', { status })

interface Pedido {
  url: URL
  dia?: string
  cabecalhos: Headers
}
let pedidos: Pedido[] = []
const para = (host: string) => pedidos.filter(p => p.url.host === host)
const MET = 'api.met.no',
  NASA = 'power.larc.nasa.gov',
  NOAA = 'ftp.cpc.ncep.noaa.gov'
function internet({
  met = () => Response.json(previsao(), { headers: { expires: new Date(Date.now() + 31 * 60_000).toUTCString() } }),
  sol = (u: URL) => Response.json(nasa(u)),
  chuva = () => quatroBytes(0),
}: {
  met?: () => Response
  sol?: (u: URL) => Response
  chuva?: (dia: string) => Response
} = {}) {
  pedidos = []
  vi.stubGlobal('fetch', async (u: string | URL, init?: RequestInit) => {
    const url = new URL(String(u)),
      dia = url.pathname
        .match(/\.(\d{4})(\d\d)(\d\d)\.RT$/)
        ?.slice(1)
        .join('-')
    pedidos.push({ url, dia, cabecalhos: new Headers(init?.headers) })
    return url.host === MET ? met() : url.host === NASA ? sol(url) : url.host === NOAA ? chuva(dia!) : negado(404)
  })
}
const comPrevisao = (muda: Muda) => internet({ met: () => Response.json(previsao(muda)) })
// O servidor guarda as respostas por lugar: cada teste usa um lugar só dele.
let lat = -10
const lugar = () => (lat -= 0.5)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: AGORA })
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  delete process.env.CLIMA_CONTATO
})

describe('previsão', () => {
  it('chega na hora do aparelho, em km/h, com o tempo e a noite de cada hora', async () => {
    comPrevisao(h =>
      h === '2026-12-24T23:00:00Z'
        ? { temp: 26.4, umidade: 71.6, vento: 3.5, rumo: 90, simbolo: 'clearsky_night' }
        : h === '2026-12-25T15:00:00Z'
          ? { chuva: 1.2, simbolo: 'heavyrainshowers_day' }
          : undefined,
    )
    const c = await clima(-28.64, -53.61, 'America/Sao_Paulo')
    expect(c.horas[0]).toEqual({
      hora: '2026-12-24T20:00',
      temp: 26.4,
      umidade: 72,
      vento: 12.6,
      rumo: 90,
      chuva: 0,
      chuvaDepois: 0,
      codigo: 0,
      noite: true,
    })
    expect(c.horas.find(h => h.hora === '2026-12-25T12:00')).toMatchObject({ chuva: 1.2, codigo: 82, noite: false })
    expect((await clima(-28.64, -53.61, 'America/Cuiaba')).horas[0].hora).toBe('2026-12-24T19:00')
    expect((await clima(-28.64, -53.61, 'Lugar/Nenhum')).horas[0].hora).toBe('2026-12-24T20:00')
  })
  it('cobre sete dias inteiros, hora a hora, e marca as horas que vieram de um bloco de seis', async () => {
    comPrevisao(h =>
      h === '2026-12-28T12:00:00Z'
        ? { temp: 20, umidade: 90, vento: 1, rumo: 350, chuva: 3 }
        : h === '2026-12-28T18:00:00Z'
          ? { temp: 32, umidade: 60, vento: 4, rumo: 10 }
          : undefined,
    )
    const { horas, dias } = await clima(lugar(), -53, 'America/Sao_Paulo')
    expect(dias.map(d => d.data)).toEqual(Array.from({ length: 7 }, (_, i) => somarDias('2026-12-24', i)))
    expect(horas).toHaveLength(4 + 6 * 24)
    expect(horas.at(-1)!.hora).toBe('2026-12-30T23:00')
    expect(horas.filter(h => h.estimada)[0].hora).toBe('2026-12-27T09:00')
    // Meio do caminho entre as 9h e as 15h, com o vento cruzando o norte.
    expect(horas.find(h => h.hora === '2026-12-28T12:00')).toMatchObject({
      temp: 26,
      umidade: 75,
      vento: 9,
      rumo: 0,
      chuva: 0.5,
      estimada: true,
    })
  })
  it('soma a chuva das seis horas seguintes a cada hora', async () => {
    comPrevisao(h => (h === '2026-12-25T18:00:00Z' ? { chuva: 4 } : h === '2026-12-25T21:00:00Z' ? { chuva: 2 } : undefined))
    const { horas } = await clima(lugar(), -53, 'America/Sao_Paulo'),
      depois = (h: string) => horas.find(x => x.hora === `2026-12-25T${h}:00`)!.chuvaDepois
    expect([depois('08'), depois('09'), depois('12'), depois('14'), depois('15'), depois('18')]).toEqual([0, 4, 6, 6, 2, 0])
  })
  it('resume o dia: mínima, máxima, vento mais forte e chuva', async () => {
    comPrevisao(h =>
      h === '2026-12-25T18:00:00Z'
        ? { temp: 34.2, vento: 8, chuva: 5, simbolo: 'rainshowersandthunder_day' }
        : h === '2026-12-25T09:00:00Z'
          ? { temp: 17.1 }
          : undefined,
    )
    const { dias } = await clima(lugar(), -53, 'America/Sao_Paulo')
    expect(dias[1]).toEqual({ data: '2026-12-25', max: 34.2, min: 17.1, chuva: 5, codigo: 95, vento: 28.8 })
    // Nos blocos de seis horas valem a mínima e a máxima do bloco.
    expect(dias[5]).toMatchObject({ max: 28, min: 22 })
  })
  it('o desenho do dia combina com os milímetros: chuva só quando chove, senão o céu da parte clara', async () => {
    comPrevisao(h => {
      const [dia, hora] = [h.slice(0, 10), +h.slice(11, 13)]
      if (h < '2026-12-25T03') return { simbolo: 'fair_night' }
      // Dia 25: chove de madrugada e abre depois. Dia 26: nem meio milímetro. Hoje, o que falta do dia é limpo.
      if (dia === '2026-12-25') return hora === 6 ? { chuva: 4, simbolo: 'heavyrain' } : { simbolo: 'clearsky_day' }
      if (dia === '2026-12-26') return hora === 18 ? { chuva: 0.2, simbolo: 'lightrainshowers_day' } : { simbolo: 'partlycloudy_day' }
      return undefined
    })
    const { dias } = await clima(lugar(), -53, 'America/Sao_Paulo')
    expect(dias.map(d => [d.chuva, d.codigo]).slice(1, 4)).toEqual([
      [4, 65],
      [0.2, 2],
      [0, 3],
    ])
    expect(dias[0].codigo).toBe(1)
  })
  it('só pergunta de novo depois da hora marcada pela MET Norway', async () => {
    internet()
    const l = lugar()
    await Promise.all([clima(l, -53), clima(l, -53)])
    vi.setSystemTime(AGORA + 30 * 60_000)
    await clima(l, -53)
    expect(para(MET)).toHaveLength(1)
    vi.setSystemTime(AGORA + 32 * 60_000)
    await clima(l, -53)
    expect(para(MET)).toHaveLength(2)
  })
  it('se identifica com o contato configurado e não manda a posição exata da fazenda', async () => {
    internet()
    process.env.CLIMA_CONTATO = 'fazendas.exemplo contato@fazendas.exemplo'
    await clima(-28.641234, -50.609876)
    const [p] = para(MET)
    expect(p.cabecalhos.get('user-agent')).toContain('fazendas.exemplo contato@fazendas.exemplo')
    expect([p.url.searchParams.get('lat'), p.url.searchParams.get('lon')]).toEqual(['-28.64', '-50.61'])
  })
})

describe('água dos últimos três meses', () => {
  it('junta a chuva dos pluviômetros com o consumo de cada dia, até o fim da previsão', async () => {
    const calor: Muda = h => (h.slice(11, 13) === '18' ? { temp: 31 } : h.slice(11, 13) === '09' ? { temp: 19 } : undefined)
    internet({
      met: () => Response.json(previsao(calor)),
      chuva: dia => (dia === '2026-12-23' ? quatroBytes(185) : quatroBytes(0)),
    })
    const { agua } = await clima(-28.64, -54.11)
    expect(agua.map(d => d.data)).toEqual(Array.from({ length: 99 }, (_, i) => somarDias('2026-09-23', i)))
    expect(agua.find(d => d.data === '2026-12-23')!.chuva).toBe(18.5)
    const nov = { data: '2026-11-10', lat: -28.64, altitude: 412, max: 30, min: 18, umidade: 72, vento: 1.4, sol: 24 }
    expect(agua.find(d => d.data === nov.data)!.et0).toBeCloseTo(et0(nov), 1)
    // Nos dias que a NASA ainda não publicou, o consumo fica entre o último medido e o primeiro previsto.
    for (const d of agua) expect(d.et0, d.data).toBeGreaterThan(2)
    const [p] = para(NOAA)
    expect(p.url.pathname).toMatch(/\/RT\/2026\/PRCP_CU_GAUGE_V1\.0GLB_0\.50deg\.lnx\.2026\d{4}\.RT$/)
    expect(p.cabecalhos.get('range')).toBe('bytes=353804-353807') // linha 122, coluna 611
  })
  it('pluviômetro sem medida não vira chuva negativa: vale a estimativa da NASA', async () => {
    internet({ chuva: dia => (dia === '2026-12-10' ? quatroBytes(-999) : dia === '2026-12-11' ? negado() : quatroBytes(40)) })
    const { agua } = await clima(lugar(), -53),
      chuva = (d: string) => agua.find(x => x.data === d)!.chuva
    expect([chuva('2026-12-09'), chuva('2026-12-10'), chuva('2026-12-11')]).toEqual([4, 3, 3])
  })
  it('não baixa de novo a chuva de dias que já não mudam', async () => {
    internet()
    const l = lugar()
    await clima(l, -53)
    expect(para(NOAA).length).toBeGreaterThan(90)
    pedidos = []
    vi.setSystemTime(AGORA + 5 * H)
    await clima(l, -53)
    expect(para(NOAA).length).toBeGreaterThan(0)
    expect(para(NOAA).length).toBeLessThan(8)
  })
  it('sem a NASA ou sem a NOAA, a previsão continua', async () => {
    internet({ sol: () => negado() })
    const semSol = await clima(lugar(), -53)
    expect(semSol.dias).toHaveLength(7)
    expect(semSol.agua).toEqual([])
    internet({ chuva: () => negado() })
    const semChuva = await clima(lugar(), -53)
    expect(semChuva.agua.find(d => d.data === '2026-12-10')!.chuva).toBe(3)
  })
})

describe('pelo servidor', () => {
  let ana: Pessoa
  beforeAll(async () => {
    ana = await (await montar()).comConta('ana@teste.test')
  }, 60_000)
  beforeEach(() => void vi.useRealTimers())
  it('a tela recebe a previsão no fuso dela', async () => {
    internet()
    const { status, d } = await ana.pedir('GET', '/clima?lat=-28.641&lng=-51.109&fuso=America/Cuiaba')
    expect(status).toBe(200)
    const agora = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Cuiaba', dateStyle: 'short', timeStyle: 'short' }).format()
    expect(d.horas[0].hora.slice(0, 13)).toBe(agora.replace(' ', 'T').slice(0, 13))
  })
  it('sem resposta da MET Norway, vem um aviso claro', async () => {
    internet({ met: () => negado(429) })
    expect(await ana.pedir('GET', '/clima?lat=-20&lng=-50')).toMatchObject({
      status: 502,
      d: { erro: 'A previsão do tempo não respondeu.' },
    })
  })
})
