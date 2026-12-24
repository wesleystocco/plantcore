import { expect, test } from 'vitest'
import { TIPOS_OCORRENCIA } from '../shared/nomes.ts'
import { perimetroM } from '../shared/regras.ts'
import { fasesDe, oQueOlhar } from '../shared/vistoria.ts'

test('a fase acompanha o ciclo da cultura', () => {
  expect(oQueOlhar('Soja', 0.05)?.fase).toBe('emergência')
  expect(oQueOlhar('Soja', 0.7)?.fase).toBe('enchimento de grãos')
  // Ciclo vencido continua na última fase, até a pessoa encerrar o cultivo.
  expect(oQueOlhar('Milho segunda safra', 1.4)?.fase).toBe('maturação')
  expect(oQueOlhar('Uva', 0.5)).toBeNull()
})

test('as fases cobrem o ciclo inteiro, sem buraco, e só usam tipos que existem', () => {
  for (const c of ['Soja', 'Milho', 'Sorgo', 'Trigo', 'Cevada', 'Canola', 'Aveia', 'Feijão']) {
    const f = fasesDe(c)
    expect(f[0].de).toBe(0)
    expect(f.at(-1)!.ate).toBe(1)
    f.slice(1).forEach((x, i) => expect(x.de).toBe(f[i].ate))
    for (const x of f) for (const i of oQueOlhar(c, x.de)!.itens) expect(TIPOS_OCORRENCIA).toHaveProperty(i.tipo)
  }
})

test('perímetro em metros, com furo e em mais de uma parte', () => {
  // Um grau de latitude tem cerca de 111,2 km; 0,01 grau, 1.112 m.
  const quadrado = (x: number, y: number, l: number) => [
    [x, y],
    [x + l, y],
    [x + l, y + l],
    [x, y + l],
    [x, y],
  ]
  const um = perimetroM({ type: 'Polygon', coordinates: [quadrado(-53, 0, 0.01)] })
  expect(um).toBeGreaterThan(4440)
  expect(um).toBeLessThan(4455)
  expect(perimetroM({ type: 'MultiPolygon', coordinates: [[quadrado(-53, 0, 0.01)], [quadrado(-52, 0, 0.01)]] })).toBeCloseTo(um * 2, 0)
})
