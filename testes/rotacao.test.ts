import { describe, expect, it } from 'vitest'
import { cobertura, repeticao, trocaBoa, trocaTipo } from '../shared/rotacao.ts'

const safras = ['2024/25', '2025/26', '2026/27'],
  p = (safra: string, culturaId: string) => ({ safra, culturaId })

describe('rotação', () => {
  it('conta safras seguidas a partir da mais nova', () => {
    expect(repeticao([p('2024/25', 'soja'), p('2025/26', 'trigo'), p('2025/26', 'soja'), p('2026/27', 'soja')], safras)).toEqual({
      culturaId: 'soja',
      vezes: 3,
    })
    // A soja parou em 2025/26: não conta mais como repetição.
    expect(repeticao([p('2024/25', 'soja'), p('2025/26', 'soja'), p('2026/27', 'milho')], safras)).toBeNull()
    expect(repeticao([], safras)).toBeNull()
  })
  it('soma os dias com lavoura sem contar duas vezes a mesma época', () => {
    const c = cobertura(
      [
        { inicio: '2026-05-01', fim: '2026-06-30' },
        { inicio: '2026-06-20', fim: '2026-07-10' },
      ],
      '2026-05-01',
      '2026-08-09',
    )
    expect(c).toMatchObject({ dias: 70, total: 100, p: 0.7, parada: { dias: 30, de: '2026-07-10', ate: '2026-08-09' } })
  })
  it('corta o que passa da safra e vê a terra que ficou parada', () => {
    const c = cobertura([{ inicio: '2026-01-01', fim: '2026-05-11' }], '2026-05-01', '2026-08-09')
    expect(c.dias).toBe(10)
    expect(c.parada.dias).toBe(90)
    expect(cobertura([], '2026-05-01', '2026-08-09')).toMatchObject({ dias: 0, parada: { dias: 100 } })
  })
  it('sugere a troca de tipo de planta', () => {
    expect(trocaBoa('Soja')).toContain('milho')
    expect(trocaBoa('Milho')).toContain('folha larga')
    expect(trocaTipo('Soja', 'Trigo')).toBe(true)
    expect(trocaTipo('Milho', 'Aveia branca')).toBe(false)
  })
})
