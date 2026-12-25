import { describe, expect, it } from 'vitest'
import { aguaNoSolo, deltaT, diasDeReserva, et0, kc, reservaDoSolo } from '../shared/agua.ts'
import { vigorAbaixo } from '../shared/regras.ts'
import {
  alqueires,
  areaHa,
  baixarLotes,
  calagem,
  classificarCarga,
  condicaoPulverizar,
  hojeNoBrasil,
  necessidadeInsumos,
  pode,
  resultadoCultivo,
  revisao,
  veValores,
} from '../shared/regras.ts'

describe('área', () => {
  it('mede ~100 ha em um quadrado de 1 km', () => {
    const d = 1 / 111.32
    const ha = areaHa({
      type: 'Polygon',
      coordinates: [
        [
          [0, 0],
          [d, 0],
          [d, d],
          [0, d],
          [0, 0],
        ],
      ],
    })
    expect(ha).toBeGreaterThan(99)
    expect(ha).toBeLessThan(101)
  })
})
describe('alqueire', () => {
  it('muda de tamanho conforme o estado', () => {
    expect(alqueires(242, 'SP')).toEqual({ nome: 'paulista', ha: 2.42, v: 100 })
    expect(alqueires(242, 'PR')!.v).toBe(100)
    expect(alqueires(242, 'MG')).toMatchObject({ nome: 'mineiro', v: 50 })
    expect(alqueires(242, 'GO')).toMatchObject({ nome: 'goiano', v: 50 })
  })
  it('não inventa medida onde ela não é bem definida', () => {
    for (const uf of ['RS', 'BA', '', null, undefined]) expect(alqueires(100, uf)).toBeNull()
  })
})
describe('classificação da carga', () => {
  it('não desconta dentro do padrão', () =>
    expect(classificarCarga({ pesoBruto: 45000, tara: 15000, umidade: 13, impureza: 0.8 })).toEqual({
      liquido: 30000,
      final: 30000,
      desconto: 0,
    }))
  it('desconta umidade por perda de massa', () =>
    expect(classificarCarga({ pesoBruto: 45000, tara: 15000, umidade: 18, impureza: 1 }).final).toBe(Math.round((30000 * 82) / 86)))
  it('desconta só o excesso de impureza', () =>
    expect(classificarCarga({ pesoBruto: 45000, tara: 15000, umidade: 14, impureza: 3 }).final).toBe(29400))
  it('recusa tara maior que o bruto', () => expect(() => classificarCarga({ pesoBruto: 10, tara: 20, umidade: 14, impureza: 1 })).toThrow())
})
describe('estoque', () => {
  const lotes = [
    { id: 'b', saldo: 100, custoUnit: 12, validade: '2027-10-01' },
    { id: 'a', saldo: 50, custoUnit: 10, validade: '2027-01-01' },
  ]
  it('usa primeiro o lote que vence antes', () =>
    expect(baixarLotes(lotes, 80)).toEqual([
      { loteId: 'a', quantidade: 50, custoUnit: 10 },
      { loteId: 'b', quantidade: 30, custoUnit: 12 },
    ]))
  it('resto de conta com vírgula em um lote vazio não vira uma baixa de zero', () => {
    const vazio = { id: 'a', saldo: 0.1 + 0.2 - 0.3, custoUnit: 10, validade: '2027-01-01' }
    expect(vazio.saldo).toBeGreaterThan(0)
    expect(baixarLotes([vazio, lotes[0]], 80)).toEqual([{ loteId: 'b', quantidade: 80, custoUnit: 12 }])
  })
  it('registra a falta sem lote, ao custo médio', () => {
    const b = baixarLotes(lotes, 160)
    expect(b.at(-1)).toMatchObject({ loteId: null, quantidade: 10 })
    expect(b.at(-1)!.custoUnit).toBeCloseTo(1700 / 150)
  })
  it('exemplo do escopo: 500 ha × 200 kg/ha = 100 t', () => {
    const [n] = necessidadeInsumos(
      [{ data: '2026-10-01', areaHa: 500, insumos: [{ produtoId: 'f', doseHa: 200 }] }],
      new Map([['f', 30000]]),
    )
    expect(n).toEqual({ produtoId: 'f', necessario: 100000, saldo: 30000, comprar: 70000, faltaEm: '2026-10-01' })
  })
  it('diz em que dia o estoque acaba, mesmo com operações fora de ordem', () => {
    const op = (data: string) => ({ data, areaHa: 10, insumos: [{ produtoId: 'f', doseHa: 1 }] })
    const uso = [op('2026-12-20'), op('2026-12-01'), op('2026-12-10')]
    expect(necessidadeInsumos(uso, new Map([['f', 20]]))[0].faltaEm).toBe('2026-12-20')
    expect(necessidadeInsumos(uso, new Map([['f', 30]]))[0].faltaEm).toBeNull()
  })
})
describe('resultado', () => {
  const base = { areaHa: 100, producaoKg: 360000, metaScHa: 65, kgSaca: 60, preco: 120, custoDireto: 200000, rateioHa: 500 }
  it('usa a produção real quando colhido', () =>
    expect(resultadoCultivo({ ...base, colhido: true })).toMatchObject({
      scHa: 60,
      receita: 720000,
      custo: 250000,
      margem: 470000,
      custoHa: 2500,
      custoSaca: 41.67,
      projetado: false,
    }))
  it('projeta pela meta antes da colheita', () =>
    expect(resultadoCultivo({ ...base, colhido: false })).toMatchObject({ scHa: 65, projetado: true }))
  it('não divide por zero sem produção', () => expect(resultadoCultivo({ ...base, producaoKg: 0, colhido: true }).custoSaca).toBeNull())
})
describe('água no solo', () => {
  const dia = (i: number) => new Date(Date.UTC(2026, 10, 1 + i)).toISOString().slice(0, 10)
  const serie = (n: number, chuva: (i: number) => number) =>
    Array.from({ length: n }, (_, i) => ({ data: dia(i), chuva: chuva(i), et0: 5 }))
  const base = { plantio: dia(0), colheita: dia(130), hoje: dia(60), argila: 55, cultura: 'Soja' }
  it('sem chuva a reserva acaba; com chuva todo dia ela fica cheia', () => {
    expect(aguaNoSolo({ ...base, dias: serie(67, () => 0) })!.hoje).toBeLessThan(0.2)
    const cheia = aguaNoSolo({ ...base, dias: serie(67, () => 12) })!
    expect(cheia.hoje).toBe(1)
    expect(cheia.lamina).toBe(0)
    expect(cheia.seca).toBeNull()
    expect(cheia.previsao).toHaveLength(6)
  })
  it('avisa o dia em que vai faltar água', () => {
    const a = aguaNoSolo({ ...base, dias: serie(75, i => (i <= 60 ? 12 : 0)) })!
    expect(a.seca! > base.hoje).toBe(true)
    expect(diasDeReserva(a)).toBe(Math.floor(75 / 2 / (5 * 1.15)))
  })
  it('a leitura do pluviômetro vale mais que a chuva estimada', () => {
    const dias = serie(67, () => 12)
    expect(aguaNoSolo({ ...base, dias, medida: new Map([[dia(3), 5]]) })!.hoje).toBeLessThan(0.2)
  })
  it('solo arenoso guarda menos e a cultura pede mais no meio do ciclo', () => {
    expect([10, 20, 60, null].map(reservaDoSolo)).toEqual([35, 55, 75, 75])
    expect(kc(0.05, 'Soja')).toBe(0.4)
    expect(kc(0.6, 'Milho')).toBe(1.2)
    expect(kc(1, 'Soja')).toBeCloseTo(0.5)
  })
  it('Delta T confere com a tabela usada na aplicação', () => {
    expect(deltaT(25, 60)).toBeGreaterThan(5)
    expect(deltaT(25, 60)).toBeLessThan(6)
    expect(deltaT(30, 40)).toBeGreaterThan(9.5)
  })
})
describe('agronomia, clima e máquinas', () => {
  it('calcula calagem por saturação de bases', () => {
    expect(calagem(45, 65, 12, 80)).toBe(3)
    expect(calagem(70, 65, 12)).toBe(0)
  })
  const h = { hora: '', temp: 24, umidade: 70, vento: 7, chuva: 0, chuvaDepois: 0 }
  it('classifica janela de pulverização', () => {
    expect(condicaoPulverizar(h).condicao).toBe('boa')
    expect(condicaoPulverizar({ ...h, vento: 1 }).condicao).toBe('atencao')
    expect(condicaoPulverizar({ ...h, vento: 20 }).condicao).toBe('ruim')
    expect(condicaoPulverizar({ ...h, chuva: 2 }).motivo).toBe('chuva')
  })
  it('com o ar úmido demais (Delta T abaixo de 2), pede cuidado', () => {
    expect(condicaoPulverizar({ ...h, umidade: 98 })).toEqual({ condicao: 'atencao', motivo: 'ar úmido demais, a gota demora a secar' })
  })
  it('chuva logo depois da aplicação lava o produto: pouca pede cuidado, muita não deixa', () => {
    expect(condicaoPulverizar({ ...h, chuvaDepois: 0.6 }).condicao).toBe('boa')
    expect(condicaoPulverizar({ ...h, chuvaDepois: 2 })).toEqual({ condicao: 'atencao', motivo: 'pode chover em até 6 horas' })
    expect(condicaoPulverizar({ ...h, chuvaDepois: 6 })).toEqual({ condicao: 'ruim', motivo: 'chuva em até 6 horas' })
  })
  it('calcula o consumo de água do dia como no exemplo 18 do manual da FAO', () => {
    const bruxelas = { data: '2026-07-06', lat: 50.8, altitude: 100, max: 21.5, min: 12.3, umidade: 70.56, vento: 2.078, sol: 22.07 }
    expect(et0(bruxelas)).toBeCloseTo(3.88, 1)
    // Sem a medida do sol, a diferença entre a máxima e a mínima dá um valor próximo.
    expect(Math.abs(et0({ ...bruxelas, sol: undefined }) - 3.88)).toBeLessThan(0.5)
  })
  it('o dia de hoje é o do Brasil, não o do relógio do servidor', () => {
    expect(hojeNoBrasil(new Date('2026-12-25T01:30:00Z'))).toBe('2026-12-24')
    expect(hojeNoBrasil(new Date('2026-12-25T03:00:00Z'))).toBe('2026-12-25')
  })
  it('avisa revisão', () => {
    expect(revisao(1260, 1000, 250).estado).toBe('vencida')
    expect(revisao(1230, 1000, 250).estado).toBe('proxima')
    expect(revisao(1100, 1000, 250).estado).toBe('em_dia')
  })
})
describe('permissões', () => {
  it('operador executa mas não vê valores', () => {
    expect(pode('operador', 'executar')).toBe(true)
    expect(pode('operador', 'planejar')).toBe(false)
    expect(veValores('operador')).toBe(false)
  })
})

describe('vigor por satélite', () => {
  const l = (areaId: string, media: number, plantio = '2026-10-25', culturaId = 'soja', data = '2026-12-17') => ({
    areaId,
    media,
    plantio,
    culturaId,
    data,
  })
  it('aponta só quem está bem abaixo dos parecidos', () => {
    expect(vigorAbaixo([l('a', 0.8), l('b', 0.76), l('c', 0.6)]).map(x => [x.areaId, x.esperado])).toEqual([['c', 0.78]])
  })
  it('não compara plantios distantes, outra cultura ou outra passagem', () => {
    expect(
      vigorAbaixo([
        l('a', 0.8),
        l('b', 0.8),
        l('c', 0.4, '2026-11-20'),
        l('d', 0.4, '2026-10-25', 'milho'),
        l('e', 0.4, '2026-10-25', 'soja', '2026-12-02'),
      ]),
    ).toEqual([])
  })
})
