// Formas em 3D do mapa: a cortina de luz em volta do talhão escolhido e os silos.
type Poli = GeoJSON.Polygon | GeoJSON.MultiPolygon
type Ponto = [number, number]
const METROS_GRAU = 111_320
const forma = (anel: Ponto[], properties: object): GeoJSON.Feature => ({
  type: 'Feature',
  properties,
  geometry: { type: 'Polygon', coordinates: [[...anel, anel[0]]] },
})

/**
 * Paredes finas sobre o contorno, em trechos curtos. Cada trecho é uma forma separada porque o mapa
 * apoia cada uma na altura do terreno embaixo dela, e assim a cortina acompanha o relevo.
 * Em talhão pequeno ela fica mais baixa e mais fina, na mesma proporção.
 */
export function cortina(g: Poli, ha: number): GeoJSON.Feature[] {
  const f = Math.min(1, Math.max(0.1, Math.sqrt(ha * 10_000) / 800)),
    trecho = 34 * f,
    largura = Math.max(1, 5 * f),
    properties = { f }
  const aneis = (g.type === 'Polygon' ? g.coordinates : g.coordinates.flat()) as Ponto[][],
    ky = METROS_GRAU,
    saida: GeoJSON.Feature[] = []
  for (const anel of aneis) {
    const kx = METROS_GRAU * Math.cos((anel[0][1] * Math.PI) / 180)
    for (let i = 1; i < anel.length; i++) {
      const [x0, y0] = anel[i - 1],
        [x1, y1] = anel[i],
        dx = (x1 - x0) * kx,
        dy = (y1 - y0) * ky,
        d = Math.hypot(dx, dy)
      if (d < 0.5) continue
      const n = Math.max(1, Math.round(d / trecho)),
        ox = ((-dy / d) * largura) / 2 / kx,
        oy = ((dx / d) * largura) / 2 / ky
      for (let k = 0; k < n; k++) {
        const p = (t: number): Ponto => [x0 + (x1 - x0) * t, y0 + (y1 - y0) * t],
          a = p(k / n),
          b = p((k + 0.93) / n)
        saida.push(
          forma(
            [
              [a[0] + ox, a[1] + oy],
              [b[0] + ox, b[1] + oy],
              [b[0] - ox, b[1] - oy],
              [a[0] - ox, a[1] - oy],
            ],
            properties,
          ),
        )
      }
    }
  }
  return saida
}

export interface Silo3D {
  id: string
  cheio: number
  cor: string
}
const ALTURA_SILO = 170
/** Silos enfileirados no centro da área de instalações, com o nível real de grão. Em fazenda grande são maiores que os de verdade, para aparecer de longe. */
export function silos3d(centro: Ponto, l: Silo3D[], haFazenda: number): GeoJSON.Feature[] {
  const f = Math.min(1, Math.max(0.12, Math.sqrt(haFazenda * 10_000) / 3000)),
    raio = 50 * f,
    topo = ALTURA_SILO * f
  const kx = METROS_GRAU * Math.cos((centro[1] * Math.PI) / 180),
    passo = raio * 2.5
  return l.flatMap((s, i) => {
    const cx = (i - (l.length - 1) / 2) * passo
    const circulo = (r: number) =>
      Array.from({ length: 28 }, (_, k): Ponto => [
        centro[0] + (cx + Math.cos((k / 28) * 2 * Math.PI) * r) / kx,
        centro[1] + (Math.sin((k / 28) * 2 * Math.PI) * r) / METROS_GRAU,
      ])
    return [
      forma(circulo(raio * 0.86), { parte: 'grao', cor: s.cor, alto: Math.max(1, s.cheio * topo) }),
      forma(circulo(raio), { parte: 'casca', cor: '#e8f2ea', alto: topo }),
    ]
  })
}
