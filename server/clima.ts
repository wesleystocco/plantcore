// Previsão e água no solo sem sensor nem assinatura, só com dados públicos liberados para uso comercial:
// a previsão é da MET Norway, a chuva que já caiu é a dos pluviômetros reunidos pela NOAA, e a temperatura, a umidade,
// o vento e o sol de cada dia, que dizem quanta água a lavoura consumiu, são da NASA POWER.
import { type DiaAgua, et0 } from '../shared/agua.ts'
import { type Clima, diasEntre, FUSO, type HoraClima, somarDias } from '../shared/regras.ts'
import { guardar, pedir } from './externo.ts'

const H = 3_600_000
const r1 = (v: number) => Math.round(v * 10) / 10
const media = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length

// ───────────── MET Norway ─────────────
interface Trecho {
  summary: { symbol_code: string }
  details: { precipitation_amount?: number; air_temperature_max?: number; air_temperature_min?: number }
}
interface Ponto {
  time: string
  data: {
    instant: { details: { air_temperature: number; relative_humidity: number; wind_speed: number; wind_from_direction?: number } }
    next_1_hours?: Trecho
    next_6_hours?: Trecho
  }
}
/** As regras deles: dizer quem pergunta e não repetir a pergunta antes da hora marcada na resposta. */
const previsao = (lat: string, lng: string) =>
  guardar(
    `previsao${lat},${lng}`,
    30,
    async () => {
      const r = await pedir(`https://api.met.no/weatherapi/locationforecast/2.0/complete?lat=${lat}&lon=${lng}`, {
          headers: { 'user-agent': process.env.CLIMA_CONTATO || 'sistema-agricola/1.0' },
        }),
        j = (await r.json()) as { geometry: { coordinates: number[] }; properties: { timeseries: Ponto[] } }
      return {
        ate: Date.parse(r.headers.get('expires') ?? ''),
        altitude: j.geometry.coordinates[2] ?? 0,
        pontos: j.properties.timeseries,
      }
    },
    v => v.ate,
  )

/** Do nome do tempo na MET Norway para o código da OMM que as telas usam. */
const CODIGOS: [RegExp, number][] = [
  [/thunder/, 95],
  [/^clearsky/, 0],
  [/^fair/, 1],
  [/^partlycloudy/, 2],
  [/^cloudy/, 3],
  [/^fog/, 45],
  [/snow|sleet/, 71],
  [/^light.*showers/, 80],
  [/^heavy.*showers/, 82],
  [/showers/, 81],
  [/^light/, 61],
  [/^heavy/, 65],
]
const codigo = (nome: string) => CODIGOS.find(([r]) => r.test(nome))?.[1] ?? 63

interface Hora {
  em: number
  temp: number
  umidade: number
  vento: number
  rumo: number
  chuva: number
  codigo: number
  estimada?: true
}
/** A previsão vem de hora em hora nos primeiros dias e depois de seis em seis: ali as horas do meio são preenchidas. */
function horaAHora(pontos: Ponto[]): Hora[] {
  return pontos.flatMap((p, i): Hora[] => {
    const { next_1_hours: uma, next_6_hours: seis, instant } = p.data,
      a = instant.details,
      b = pontos[i + 1]?.data.instant.details,
      em = Date.parse(p.time),
      rumo = a.wind_from_direction ?? 0
    if (uma)
      return [
        {
          em,
          temp: a.air_temperature,
          umidade: a.relative_humidity,
          vento: a.wind_speed * 3.6,
          rumo,
          chuva: uma.details.precipitation_amount ?? 0,
          codigo: codigo(uma.summary.symbol_code),
        },
      ]
    if (!seis || !b) return []
    const n = (Date.parse(pontos[i + 1].time) - em) / H,
      // O vento gira pelo lado mais curto: de 350° a 10° passa pelo norte.
      giro = (((b.wind_from_direction ?? rumo) - rumo + 540) % 360) - 180
    return Array.from({ length: n }, (_, k) => {
      const entre = (x: number, y: number) => x + ((y - x) * k) / n
      return {
        em: em + k * H,
        temp: entre(a.air_temperature, b.air_temperature),
        umidade: entre(a.relative_humidity, b.relative_humidity),
        vento: entre(a.wind_speed, b.wind_speed) * 3.6,
        rumo: (rumo + (giro * k) / n + 360) % 360,
        chuva: (seis.details.precipitation_amount ?? 0) / 6,
        codigo: codigo(seis.summary.symbol_code),
        estimada: true,
      }
    })
  })
}
/** O tempo do dia combina com os milímetros: a pior hora quando chove de verdade; senão, o céu mais comum da parte clara. */
function tempoDoDia(hs: (Hora & { hora: string })[], chuva: number) {
  if (chuva >= 0.5) return Math.max(...hs.map(h => h.codigo))
  const claras = hs.filter(h => h.hora.slice(11) >= '07' && h.hora.slice(11) < '19'),
    vezes = new Map<number, number>()
  for (const h of claras.length ? claras : hs) if (h.codigo < 50) vezes.set(h.codigo, (vezes.get(h.codigo) ?? 0) + 1)
  return [...vezes].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0]?.[0] ?? 3
}
/** Altura do sol acima do horizonte, em graus. */
function alturaDoSol(em: number, lat: number, lng: number) {
  const g = Math.PI / 180,
    d = em / 86_400_000 - 10_957.5, // dias desde o ano 2000
    anomalia = (357.529 + 0.98560028 * d) * g,
    longitude = (280.459 + 0.98564736 * d + 1.915 * Math.sin(anomalia) + 0.02 * Math.sin(2 * anomalia)) * g,
    eixo = 23.439 * g,
    declinacao = Math.asin(Math.sin(eixo) * Math.sin(longitude)),
    ascensao = Math.atan2(Math.cos(eixo) * Math.sin(longitude), Math.cos(longitude)),
    angulo = (280.46062 + 360.98564737 * d + lng) * g - ascensao
  return Math.asin(Math.sin(lat * g) * Math.sin(declinacao) + Math.cos(lat * g) * Math.cos(declinacao) * Math.cos(angulo)) / g
}
function relogio(fuso: string) {
  try {
    return new Intl.DateTimeFormat('sv-SE', { timeZone: fuso, dateStyle: 'short', timeStyle: 'short' })
  } catch {
    return relogio(FUSO)
  }
}

// ───────────── NOAA ─────────────
const chuvas = new Map<string, number | null>()
/**
 * Chuva medida em cada dia, em mm. O arquivo de um dia é uma grade do mundo todo; só os quatro bytes do ponto são baixados.
 * Os três últimos dias ainda podem ser corrigidos por eles; os outros ficam guardados.
 */
async function chuvaMedida(lat: number, lng: number, dias: string[]) {
  if (chuvas.size > 60_000) chuvas.clear()
  const linha = Math.min(359, Math.floor((lat + 90) / 0.5)),
    coluna = Math.floor(((lng + 360) % 360) / 0.5),
    de = (linha * 720 + coluna) * 4,
    chave = (d: string) => `${de} ${d}`,
    fila = dias.filter(d => !chuvas.has(chave(d))),
    recentes = new Map<string, number | null>(),
    firme = somarDias(dias.at(-1)!, -2)
  let falhas = 0
  await Promise.all(
    Array.from({ length: 8 }, async () => {
      for (let d = fila.pop(); d; d = fila.pop()) {
        try {
          const r = await fetch(
            `https://ftp.cpc.ncep.noaa.gov/precip/CPC_UNI_PRCP/GAUGE_GLB/RT/${d.slice(0, 4)}/PRCP_CU_GAUGE_V1.0GLB_0.50deg.lnx.${d.replaceAll('-', '')}.RT`,
            { headers: { range: `bytes=${de}-${de + 3}` }, signal: AbortSignal.timeout(8_000) },
          )
          if (r.status !== 206) {
            await r.body?.cancel()
            if (r.status === 404) continue // o dia ainda não saiu
            throw new Error(`respondeu ${r.status}`)
          }
          const v = Buffer.from(await r.arrayBuffer()).readFloatLE(0),
            mm = v >= 0 ? r1(v / 10) : null
          if (d < firme) chuvas.set(chave(d), mm)
          else recentes.set(d, mm)
        } catch (e) {
          console.warn('Chuva da NOAA:', d, (e as Error).message)
          if (++falhas >= 3) fila.length = 0 // fora do ar: não insiste
        }
      }
    }),
  )
  return new Map(dias.map(d => [d, chuvas.get(chave(d)) ?? recentes.get(d)]))
}

// ───────────── NASA POWER ─────────────
const CAMPOS = { max: 'T2M_MAX', min: 'T2M_MIN', umidade: 'RH2M', vento: 'WS2M', sol: 'ALLSKY_SFC_SW_DWN', chuva: 'PRECTOTCORR' }
type DiaNasa = { data: string } & Partial<Record<keyof typeof CAMPOS, number>>
async function diasDaNasa(lat: string, lng: string, de: string, ate: string) {
  const r = await pedir(
      `https://power.larc.nasa.gov/api/temporal/daily/point?parameters=${Object.values(CAMPOS)}&community=AG&longitude=${lng}&latitude=${lat}&start=${de.replaceAll('-', '')}&end=${ate.replaceAll('-', '')}&format=JSON`,
      { signal: AbortSignal.timeout(12_000) },
    ),
    j = (await r.json()) as { geometry: { coordinates: number[] }; properties: { parameter: Record<string, Record<string, number>> } },
    p = j.properties.parameter
  return {
    altitude: j.geometry.coordinates[2] ?? 0,
    dias: Object.keys(p.T2M_MAX).map((d): DiaNasa => ({
      data: `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}`,
      // O que ainda não foi publicado vem como -999.
      ...Object.fromEntries(Object.entries(CAMPOS).flatMap(([n, c]) => (p[c]?.[d] > -900 ? [[n, p[c][d]]] : []))),
    })),
  }
}

interface Passado {
  /** Até quando vale; sem isso, três horas. */ ate?: number
  chuva: Map<string, number>
  consumo: { data: string; et0: number }[]
}
/** Chuva e consumo de cada dia dos últimos três meses no ponto. Se a NASA falhar, tenta de novo em dez minutos. */
const passado = (lat: string, lng: string) =>
  guardar<Passado>(
    `passado${lat},${lng}`,
    180,
    async () => {
      const ontem = somarDias(new Date().toISOString().slice(0, 10), -1),
        datas = Array.from({ length: 93 }, (_, i) => somarDias(ontem, i - 92))
      try {
        const [{ altitude, dias }, medida] = await Promise.all([diasDaNasa(lat, lng, datas[0], ontem), chuvaMedida(+lat, +lng, datas)])
        return {
          chuva: new Map(dias.map(d => [d.data, medida.get(d.data) ?? r1(d.chuva ?? 0)])),
          consumo: dias.flatMap(({ data, max, min, umidade, vento, sol }) =>
            max === undefined || min === undefined || umidade === undefined || vento === undefined
              ? []
              : [{ data, et0: et0({ data, lat: +lat, altitude, max, min, umidade, vento, sol }) }],
          ),
        }
      } catch (e) {
        console.warn('Balanço de água:', (e as Error).message)
        return { ate: Date.now() + 10 * 60_000, chuva: new Map(), consumo: [] }
      }
    },
    v => v.ate,
  )

/** Previsão de sete dias no relógio de quem pergunta e o balanço de água dos últimos três meses. */
export async function clima(lat: number, lng: number, fuso = FUSO): Promise<Clima> {
  const la = lat.toFixed(2),
    ln = lng.toFixed(2),
    [{ pontos, altitude }, { chuva, consumo }] = await Promise.all([previsao(la, ln), passado(la, ln)]),
    r = relogio(fuso),
    local = (em: number) => r.format(em).replace(' ', 'T')

  const todas = horaAHora(pontos).map(h => ({ ...h, hora: local(h.em) })),
    datas = [...new Set(todas.map(h => h.hora.slice(0, 10)))].slice(0, 7),
    doDia = (data: string) => todas.filter(h => h.hora.startsWith(data))
  const horas = todas
    .map(({ em, ...h }, i): HoraClima => ({
      ...h,
      temp: r1(h.temp),
      umidade: Math.round(h.umidade),
      vento: r1(h.vento),
      rumo: Math.round(h.rumo) % 360,
      chuva: r1(h.chuva),
      chuvaDepois: r1(todas.slice(i + 1, i + 7).reduce((s, x) => s + x.chuva, 0)),
      noite: alturaDoSol(em + H / 2, lat, lng) < -0.8,
    }))
    .filter(h => h.hora.slice(0, 10) <= datas.at(-1)!)

  // Nos blocos de seis horas a mínima e a máxima já vêm prontas; valem para o dia em que o bloco está no meio.
  const blocos = pontos
    .filter(p => !p.data.next_1_hours && p.data.next_6_hours)
    .map(p => ({ meio: local(Date.parse(p.time) + 3 * H), ...p.data.next_6_hours!.details }))
  const dias = datas.map(data => {
    const hs = doDia(data),
      temps = [
        ...hs.map(h => h.temp),
        ...blocos.filter(b => b.meio.startsWith(data)).flatMap(b => [b.air_temperature_max, b.air_temperature_min]),
      ].filter(t => t !== undefined),
      chuva = r1(hs.reduce((s, h) => s + h.chuva, 0))
    return {
      data,
      max: r1(Math.max(...temps)),
      min: r1(Math.min(...temps)),
      chuva,
      codigo: tempoDoDia(hs, chuva),
      vento: r1(Math.max(...hs.map(h => h.vento))),
    }
  })
  if (!consumo.length) return { agua: [], horas, dias }

  const hoje = datas[0],
    conhecidos = [
      ...consumo,
      ...dias.slice(1).map(({ data, max, min }) => {
        const hs = doDia(data),
          umidade = media(hs.map(h => h.umidade)),
          // Na previsão o vento é medido a 10 m de altura e está em km/h; o cálculo pede m/s a 2 m.
          vento = (media(hs.map(h => h.vento)) / 3.6) * 0.748
        return { data, et0: et0({ data, lat, altitude, max, min, umidade, vento }) }
      }),
    ]
  const agua = Array.from({ length: 92 + dias.length }, (_, i): DiaAgua => {
    const data = somarDias(hoje, i - 92),
      // Os dias que a NASA ainda não publicou ficam entre o último medido e o primeiro previsto.
      perto = [conhecidos.findLast(d => d.data <= data), conhecidos.find(d => d.data >= data)].filter(d => d !== undefined)
    return { data, chuva: dias[diasEntre(hoje, data)]?.chuva ?? chuva.get(data) ?? 0, et0: r1(media(perto.map(d => d.et0))) }
  })
  return { agua, horas, dias }
}
