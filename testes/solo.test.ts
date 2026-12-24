import { expect, test } from 'vitest'
import { lerSolo, textura } from '../shared/solo.ts'

const analise = { ph: 5.7, vBases: 70, fosforo: 13, potassio: 121, materiaOrganica: 2.9, argila: 56, ctc: 11.7 }
const ler = (x: Partial<typeof analise>, uf: string) =>
  Object.fromEntries(lerSolo({ ...analise, ...x }, null, uf).leituras.map(l => [l.chave, l.classe]))

test('no RS, fósforo depende da argila e potássio da CTC', () => {
  // Argila de 41 a 60 %: médio vai de 8,1 a 12. CTC de 7,6 a 15: alto vai de 91 a 180.
  expect(ler({}, 'RS')).toMatchObject({ fosforo: 'alto', potassio: 'alto' })
  expect(ler({ fosforo: 12 }, 'RS').fosforo).toBe('médio')
  expect(ler({ fosforo: 4 }, 'SC').fosforo).toBe('muito baixo')
  expect(ler({ fosforo: 12, argila: 18 }, 'RS').fosforo).toBe('baixo')
  expect(ler({ potassio: 60, ctc: 7.5 }, 'RS').potassio).toBe('médio')
  expect(ler({ potassio: 60, ctc: 7.6 }, 'RS').potassio).toBe('baixo')
})
test('no Cerrado, a mesma análise muda de faixa', () => {
  // Argila de 36 a 60 %: adequada vai de 8,1 a 12.
  expect(ler({ fosforo: 9 }, 'MT').fosforo).toBe('alto')
  expect(ler({ fosforo: 9 }, 'RS').fosforo).toBe('médio')
  expect(ler({ fosforo: 5, argila: 70 }, 'GO').fosforo).toBe('alto')
})
test('fora dessas regiões vale a tabela geral', () => {
  expect(ler({ fosforo: 12.5 }, 'PR').fosforo).toBe('alto')
  expect(ler({ potassio: 70 }, 'MG').potassio).toBe('médio')
  expect(ler({ ph: 5.4, vBases: 41, materiaOrganica: 2 }, '')).toMatchObject({ ph: 'baixo', vBases: 'médio', materiaOrganica: 'baixo' })
})
test('aponta o que mais limita e não inventa o que falta no laudo', () => {
  expect(lerSolo({ ...analise, fosforo: 3 }, null, 'RS').limita?.chave).toBe('fosforo')
  expect(lerSolo(analise, null, 'RS').limita).toBeNull()
  const sem = lerSolo({ ...analise, argila: null, ctc: null }, null, 'RS').leituras.map(l => l.chave)
  expect(sem).not.toContain('fosforo')
  expect(sem).not.toContain('potassio')
  for (const l of lerSolo({ ...analise, ph: 14, potassio: 0 }, null, 'RS').leituras) {
    expect(l.pos).toBeGreaterThan(0)
    expect(l.pos).toBeLessThan(1)
  }
})
test('textura pela argila', () => expect([10, 20, 50, 65].map(textura)).toEqual(['arenoso', 'textura média', 'argiloso', 'muito argiloso']))
