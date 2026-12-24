import { useMemo } from 'react'
import { n1 } from '../formato.ts'
import type { Area } from '../tipos.ts'
import { useDica } from './base.tsx'

/** Todas as áreas no lugar certo, na proporção real. Funciona sem internet, ao contrário do mapa. */
export function DesenhoFazenda({ areas, cor, detalhe, tocar, marcada }: { areas: Area[]; cor(a: Area): string; detalhe?(a: Area): string; tocar?(a: Area): void; marcada?: string }) {
  const dica = useDica()
  const { formas, W, H } = useMemo(() => {
    const polis = (a: Area) => (a.geometria.type === 'Polygon' ? [a.geometria.coordinates] : a.geometria.coordinates)
    const pts = areas.flatMap((a) => polis(a).flatMap((p) => p[0])), kx = Math.cos(((pts[0]?.[1] ?? 0) * Math.PI) / 180)
    const xs = pts.map((p) => p[0] * kx), ys = pts.map((p) => -p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), w = Math.max(...xs) - x0 || 1, h = Math.max(...ys) - y0 || 1
    const e = Math.min(480 / w, 400 / h)
    return {
      W: w * e + 12, H: h * e + 12,
      // Matas e açudes por baixo, para não cobrirem um talhão vizinho.
      formas: [...areas].sort((a, b) => Number(a.tipo === 'talhao') - Number(b.tipo === 'talhao')).map((a) => ({ a, d: polis(a).map((p) => p.map((anel) => 'M' + anel.map((c) => `${((c[0] * kx - x0) * e + 6).toFixed(1)} ${((-c[1] - y0) * e + 6).toFixed(1)}`).join('L') + 'Z').join('')).join('') })),
    }
  }, [areas])
  if (!areas.length) return null
  return (
    <svg className="desenho-fazenda" viewBox={`0 0 ${W.toFixed(0)} ${H.toFixed(0)}`} role="img" aria-label={`Desenho de ${areas.length} áreas da fazenda`}>
      {formas.map(({ a, d }) => (
        <path key={a.id} d={d} fill={cor(a)} fillRule="evenodd" className={marcada === a.id ? 'marcada' : undefined} {...dica(`${a.nome}, ${n1(a.areaHa)} ha${detalhe ? `\n${detalhe(a)}` : ''}`)} style={tocar && a.tipo === 'talhao' ? { cursor: 'pointer' } : undefined} onClick={tocar && a.tipo === 'talhao' ? () => tocar(a) : undefined} />
      ))}
    </svg>
  )
}
