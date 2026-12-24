import turfCentroid from '@turf/centroid'
import { useQuery } from '@tanstack/react-query'
import { Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSun, Moon, Sun } from 'lucide-react'
import type { DiaAgua } from '../../../shared/agua.ts'
import { condicaoPulverizar, type HoraClima } from '../../../shared/regras.ts'
import { api, useDados } from '../dados.tsx'
import { hojeISO } from '../../../shared/regras.ts'
import { n0, n1, quando, semana } from '../formato.ts'
import { useDica } from './base.tsx'

export interface Clima {
  agua?: DiaAgua[]
  horas: HoraClima[]
  dias: { data: string; max: number; min: number; chuva: number; prob: number; codigo: number; vento: number }[]
}
export function useClima() {
  const { r } = useDados(),
    a = r.areas.find(a => a.tipo === 'talhao') ?? r.areas[0]
  const p = a ? turfCentroid(a.geometria).geometry.coordinates : null
  return useQuery<Clima>({
    queryKey: ['clima', p?.map(v => v.toFixed(2)).join()],
    enabled: !!p,
    staleTime: 30 * 60_000,
    queryFn: () => api(`/clima?lat=${p![1]}&lng=${p![0]}`),
  })
}
export function IconeTempo({ codigo, noite, tam = 24 }: { codigo: number; noite?: boolean; tam?: number }) {
  const [ceu, nuvens] = noite ? [Moon, CloudMoon] : [Sun, CloudSun]
  const I =
    codigo === 0 ? ceu : codigo <= 2 ? nuvens : codigo === 3 ? Cloud : codigo <= 48 ? CloudFog : codigo >= 95 ? CloudLightning : CloudRain
  return <I size={tam} strokeWidth={1.5} aria-hidden />
}
const TEMPO: [number, string][] = [
  [0, 'Céu limpo'],
  [1, 'Quase limpo'],
  [2, 'Sol entre nuvens'],
  [3, 'Nublado'],
  [48, 'Neblina'],
  [57, 'Garoa'],
  [67, 'Chuva'],
  [77, 'Neve'],
  [82, 'Pancadas de chuva'],
  [86, 'Neve'],
  [99, 'Trovoada'],
]
export const textoTempo = (codigo: number, noite?: boolean) =>
  noite && codigo === 2 ? 'Algumas nuvens' : (TEMPO.find(([ate]) => codigo <= ate)?.[1] ?? 'Nublado')
const agoraISO = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 13)
}
export const proximas = (c: Clima, n: number) => {
  const i = c.horas.findIndex(h => h.hora.slice(0, 13) >= agoraISO())
  return c.horas.slice(Math.max(0, i), Math.max(0, i) + n)
}
/** Maior sequência de horas boas para pulverizar, com pelo menos duas horas. */
function janela(hs: HoraClima[]) {
  let m: HoraClima[] = [],
    a: HoraClima[] = []
  for (const h of hs) {
    if (condicaoPulverizar(h).condicao === 'boa') {
      a.push(h)
      if (a.length > m.length) m = [...a]
    } else a = []
  }
  if (m.length < 2) return null
  return { dia: m[0].hora, horario: `das ${Number(m[0].hora.slice(11, 13))}h às ${(Number(m.at(-1)!.hora.slice(11, 13)) + 1) % 24}h` }
}
export function melhorJanela(hs: HoraClima[]) {
  const j = janela(hs)
  return j && `${quando(j.dia)}, ${j.horario}`
}
const lista = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0])
/** Melhor horário para pulverizar em um dia da previsão. Fora dos sete dias previstos, não diz nada. */
export function janelaDoDia(c: Clima, dia: string): { bom: boolean; texto: string; curto: string } | null {
  const hs = c.horas.filter(h => h.hora.startsWith(dia) && (dia !== hojeISO() || h.hora.slice(0, 13) >= agoraISO()))
  if (!hs.length) return null
  const j = janela(hs),
    soltas = hs.filter(h => condicaoPulverizar(h).condicao === 'boa').map(h => `${Number(h.hora.slice(11, 13))}h`)
  if (j) return { bom: true, texto: `melhor ${j.horario}`, curto: j.horario }
  // Uma hora boa sozinha é pouco para o serviço, mas quem olha a grade vê o verde: diz qual é.
  return soltas.length
    ? { bom: false, texto: `condição boa só às ${lista(soltas)}`, curto: `só às ${lista(soltas)}` }
    : { bom: false, texto: 'sem horário bom para pulverizar', curto: 'nenhum' }
}
export function Horas({ hs, claro }: { hs: HoraClima[]; claro?: boolean }) {
  const dica = useDica()
  return (
    <div
      className={`horas ${claro ? 'claro-horas' : ''}`}
      role="img"
      aria-label={`Condição para pulverizar nas próximas ${hs.length} horas`}
    >
      {hs.map(h => {
        const c = condicaoPulverizar(h)
        return (
          <i
            key={h.hora}
            className={c.condicao}
            {...dica(
              `${quando(h.hora)}, ${Number(h.hora.slice(11, 13))}h: ${c.motivo}\nVento ${n0(h.vento)} km/h, ${n0(h.temp)} °C, umidade ${n0(h.umidade)} %`,
            )}
          />
        )
      })}
    </div>
  )
}
export function Dias({ c }: { c: Clima }) {
  return (
    <div className="dias">
      {c.dias.map((d, i) => (
        <div key={d.data}>
          <span>{i ? semana(d.data) : 'hoje'}</span>
          <IconeTempo codigo={d.codigo} />
          <b>{n0(d.max)}°</b>
          <span className="fraco">{n0(d.min)}°</span>
          <span className="fraco">{d.chuva >= 0.5 ? `${n1(Math.round(d.chuva))} mm` : 'seco'}</span>
        </div>
      ))}
    </div>
  )
}
