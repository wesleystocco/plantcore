import { useMemo } from 'react'
import { alqueires, perimetroM } from '../../../shared/regras.ts'
import { corArea, useDados, useIndice } from '../dados.tsx'
import { fino, n1 } from '../formato.ts'
import type { Area } from '../tipos.ts'
import { useDica } from './base.tsx'

/** Todas as áreas no lugar certo, na proporção real. Funciona sem internet, ao contrário do mapa. */
export function DesenhoFazenda({
  areas,
  cor,
  detalhe,
  tocar,
  marcada,
}: {
  areas: Area[]
  cor(a: Area): string
  detalhe?(a: Area): string
  tocar?(a: Area): void
  marcada?: string
}) {
  const dica = useDica()
  const { formas, W, H } = useMemo(() => {
    const polis = (a: Area) => (a.geometria.type === 'Polygon' ? [a.geometria.coordinates] : a.geometria.coordinates)
    const pts = areas.flatMap(a => polis(a).flatMap(p => p[0])),
      kx = Math.cos(((pts[0]?.[1] ?? 0) * Math.PI) / 180)
    const xs = pts.map(p => p[0] * kx),
      ys = pts.map(p => -p[1]),
      x0 = Math.min(...xs),
      y0 = Math.min(...ys),
      w = Math.max(...xs) - x0 || 1,
      h = Math.max(...ys) - y0 || 1
    const e = Math.min(480 / w, 400 / h)
    return {
      W: w * e + 12,
      H: h * e + 12,
      // Matas e açudes por baixo, para não cobrirem um talhão vizinho.
      formas: [...areas]
        .sort((a, b) => Number(a.tipo === 'talhao') - Number(b.tipo === 'talhao'))
        .map(a => ({
          a,
          d: polis(a)
            .map(p =>
              p
                .map(
                  anel =>
                    'M' + anel.map(c => `${((c[0] * kx - x0) * e + 6).toFixed(1)} ${((-c[1] - y0) * e + 6).toFixed(1)}`).join('L') + 'Z',
                )
                .join(''),
            )
            .join(''),
        })),
    }
  }, [areas])
  if (!areas.length) return null
  return (
    <svg
      className="desenho-fazenda"
      viewBox={`0 0 ${W.toFixed(0)} ${H.toFixed(0)}`}
      role="img"
      aria-label={`Desenho de ${areas.length} áreas da fazenda`}
    >
      {formas.map(({ a, d }) => (
        <path
          key={a.id}
          d={d}
          fill={cor(a)}
          fillRule="evenodd"
          className={marcada === a.id ? 'marcada' : undefined}
          {...dica(`${a.nome}, ${fino(a.areaHa)} ha${detalhe ? `\n${detalhe(a)}` : ''}`)}
          style={tocar && a.tipo === 'talhao' ? { cursor: 'pointer' } : undefined}
          onClick={tocar && a.tipo === 'talhao' ? () => tocar(a) : undefined}
        />
      ))}
    </svg>
  )
}

/** A mesma área em alqueires, nos estados que usam essa medida. */
export function EmAlqueires({ ha, fazendaId }: { ha: number; fazendaId?: string }) {
  const { r, fazenda } = useDados(),
    a = alqueires(ha, (r.fazendas.find(f => f.id === fazendaId) ?? fazenda)?.uf)
  return a ? (
    <div>
      <dt>
        Alqueire {a.nome}, de {String(a.ha).replace('.', ',')} ha
      </dt>
      <dd>{n1(a.v)}</dd>
    </div>
  ) : null
}

/** A área recém-desenhada no lugar dela, junto das vizinhas, com as medidas. */
export function MedidasArea({ nova }: { nova: Pick<Area, 'geometria' | 'areaHa' | 'nome' | 'tipo'> }) {
  const { r, fazenda } = useDados(),
    ix = useIndice()
  const outras = r.areas.filter(a => !fazenda || a.fazendaId === fazenda.id),
    total = outras.reduce((s, a) => s + a.areaHa, 0)
  const areas = useMemo(() => [...outras, { ...nova, id: 'nova' } as Area], [outras.length, nova.geometria, nova.nome, nova.tipo])
  return (
    <div className="medidas-area">
      <DesenhoFazenda
        areas={areas}
        cor={a => (a.id === 'nova' ? '#f2cf3a' : `color-mix(in srgb, ${corArea(a, ix)} 55%, transparent)`)}
        marcada="nova"
      />
      <dl className="pares">
        <div>
          <dt>Área</dt>
          <dd>{fino(nova.areaHa)} ha</dd>
        </div>
        <div>
          <dt>Volta completa</dt>
          <dd>{n1(perimetroM(nova.geometria) / 1000)} km</dd>
        </div>
        <EmAlqueires ha={nova.areaHa} />
        {total > 0 && (
          <div>
            <dt>Fazenda com esta área</dt>
            <dd>{fino(total + nova.areaHa)} ha</dd>
          </div>
        )}
      </dl>
    </div>
  )
}
