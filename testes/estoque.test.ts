// A ordem em que os lotes saem decide o custo do talhão e o rastreio do que foi aplicado nele.
import { expect, it } from 'vitest'
import { montar, quad } from './apoio.ts'

it('entre lotes com a mesma validade, ou sem validade, sai primeiro o que entrou primeiro', async () => {
  const ana = await (await montar()).comConta('ana@teste.test')
  const { id: fazendaId } = await ana.feito('fazenda', { nome: 'Sítio' })
  const areaIds = (await ana.feito('areas', { fazendaId, areas: [{ nome: 'T1', tipo: 'talhao', posse: 'propria', geometria: quad(-53) }] }))
    .ids
  const safraId = (await ana.feito('safra', { nome: '26/27', inicio: '2026-05-01', fim: '2027-04-30' })).id

  // Oito produtos, porque com um só a ordem errada acertaria por sorte metade das vezes.
  const produtos: string[] = []
  for (let i = 0; i < 8; i++) {
    const { id } = await ana.feito('produto', { nome: `Adubo ${i}`, categoria: 'Fertilizantes', unidade: 'kg', estoqueMinimo: 0 })
    const validade = i % 2 ? '2027-10-01' : undefined
    for (const [codigo, custoUnit] of [
      ['Z, o primeiro', 2],
      ['A, o segundo', 3],
    ] as const)
      await ana.feito('entrada', { produtoId: id, quantidade: 1000, custoUnit, codigo, validade })
    produtos.push(id)
  }
  const [id] = (
    await ana.feito('operacao', {
      areaIds,
      safraId,
      tipo: 'adubacao',
      titulo: 'Adubação',
      dataPrevista: '2026-10-20',
      insumos: produtos.map(produtoId => ({ produtoId, doseHa: 1 })),
    })
  ).ids
  // Um serviço lançado com data anterior à entrada não pode fazer o lote parecer mais velho do que é.
  await ana.feito('concluirOperacao', {
    id,
    em: '2026-10-20T15:00:00.000Z',
    areaFeitaHa: 100,
    horas: 1,
    combustivelL: 0,
    insumos: produtos.map(produtoId => ({ produtoId, quantidade: 100 })),
  })

  const { lotes } = await ana.retrato()
  for (const p of produtos)
    expect(lotes.filter((l: any) => l.produtoId === p).map((l: any) => [l.codigo, l.saldo])).toEqual([
      ['Z, o primeiro', 900],
      ['A, o segundo', 1000],
    ])
}, 60_000)
