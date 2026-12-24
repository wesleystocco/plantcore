import { describe, expect, it } from 'vitest'
import { encaixar, projetar, type Quadro } from '../web/src/comp/camera.ts'

type P = [number, number]
const base = { w: 1440, h: 900, margem: { left: 370, right: 400, top: 105, bottom: 120 }, maxZoom: 17 }
const vistas: Pick<Quadro, 'pitch' | 'bearing'>[] = [
  { pitch: 0, bearing: 0 },
  { pitch: 54, bearing: -18 },
  { pitch: 60, bearing: 140 },
]
/** Retângulo de lados em metros em volta de um ponto do Rio Grande do Sul. */
const retangulo = (largura: number, altura: number): P[] => {
  const dx = largura / 2 / (111_320 * Math.cos((28.6 * Math.PI) / 180)),
    dy = altura / 2 / 110_800
  return [
    [-53.6 - dx, -28.6 - dy],
    [-53.6 + dx, -28.6 - dy],
    [-53.6 + dx, -28.6 + dy],
    [-53.6 - dx, -28.6 + dy],
  ]
}
describe('enquadramento do mapa', () => {
  it('encaixa sítio, fazenda comprida e fazenda grande no espaço livre, de cima e em 3D', () => {
    for (const [l, a] of [
      [740, 430],
      [300, 5200],
      [9000, 6000],
      [21_000, 4000],
    ])
      for (const v of vistas) {
        const q = { ...base, ...v },
          pts = retangulo(l, a),
          c = encaixar(pts, q),
          tela = projetar(pts, c.center, c.zoom, q)
        const xs = tela.map(p => p[0] + q.w / 2),
          ys = tela.map(p => p[1] + q.h / 2),
          nome = `${l}x${a} pitch ${v.pitch}`
        expect(Math.min(...xs), nome).toBeGreaterThanOrEqual(q.margem.left - 1)
        expect(Math.max(...xs), nome).toBeLessThanOrEqual(q.w - q.margem.right + 1)
        expect(Math.min(...ys), nome).toBeGreaterThanOrEqual(q.margem.top - 1)
        expect(Math.max(...ys), nome).toBeLessThanOrEqual(q.h - q.margem.bottom + 1)
        // Usa o espaço: a forma encosta na largura ou na altura livre, a não ser no limite de aproximação.
        if (c.zoom < q.maxZoom)
          expect(
            Math.max((Math.max(...xs) - Math.min(...xs)) / (q.w - 770), (Math.max(...ys) - Math.min(...ys)) / (q.h - 225)),
            nome,
          ).toBeGreaterThan(0.97)
      }
  })
  it('não aproxima além da imagem nítida', () => {
    expect(encaixar(retangulo(60, 40), { ...base, pitch: 54, bearing: -18 }).zoom).toBe(17)
  })
  it('gira para o lado certo: com o leste para cima, o que está a leste aparece no alto', () => {
    const [[x, y]] = projetar([[-53.59, -28.6]], [-53.6, -28.6], 14, { h: 900, pitch: 0, bearing: 90 })
    expect(Math.abs(x)).toBeLessThan(1)
    expect(y).toBeLessThan(-100)
  })
})
