import turfCentroid from '@turf/centroid'
import { useQuery } from '@tanstack/react-query'
import { Cloud, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSun, Moon, Sun } from 'lucide-react'
import { type Clima, condicaoPulverizar, type HoraClima } from '../../../shared/regras.ts'
import { api, useDados } from '../dados.tsx'
import { n0, quando } from '../formato.ts'
import { daquiEmDiante } from '../previsao.ts'
import { useDica } from './base.tsx'

export function useClima() {
  const { r } = useDados(),
    a = r.areas.find(a => a.tipo === 'talhao') ?? r.areas[0]
  const [lng, lat] = a ? turfCentroid(a.geometria).geometry.coordinates.map(v => v.toFixed(2)) : []
  return useQuery<Clima, Error, Clima | undefined>({
    queryKey: ['clima', lat, lng],
    enabled: !!a,
    staleTime: 30 * 60_000,
    queryFn: () => api(`/clima?${new URLSearchParams({ lat, lng, fuso: Intl.DateTimeFormat().resolvedOptions().timeZone })}`),
    select: daquiEmDiante,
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
  [61, 'Chuva fraca'],
  [63, 'Chuva'],
  [67, 'Chuva forte'],
  [77, 'Neve'],
  [80, 'Pancadas fracas'],
  [81, 'Pancadas de chuva'],
  [82, 'Pancadas fortes'],
  [99, 'Trovoada'],
]
export const textoTempo = (codigo: number, noite?: boolean) =>
  noite && codigo === 2 ? 'Algumas nuvens' : (TEMPO.find(([ate]) => codigo <= ate)?.[1] ?? 'Nublado')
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
