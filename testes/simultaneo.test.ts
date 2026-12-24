// Várias pessoas gravando ao mesmo tempo. O banco embutido põe tudo em fila; quem prova as travas é o PostgreSQL (TESTE_DATABASE_URL).
import { randomUUID } from 'node:crypto'
import { beforeAll, expect, it } from 'vitest'
import { montar, type Pessoa, quad } from './apoio.ts'

let dono: Pessoa, safraId: string, soja: string, areas: string[]
const novaOperacao = async (areaId: string, extra: object = {}) =>
  (await dono.feito('operacao', { areaIds: [areaId], safraId, tipo: 'outro', titulo: 'Serviço', dataPrevista: '2026-11-01', ...extra }))
    .ids[0]
const concluir = (id: string, insumos: object[], chave?: string) =>
  dono.acao('concluirOperacao', { id, em: '2026-11-01T15:00:00.000Z', areaFeitaHa: 10, horas: 1, combustivelL: 0, insumos }, chave)
const contar = (rs: { status: number }[]) => rs.reduce<Record<number, number>>((s, r) => ({ ...s, [r.status]: (s[r.status] ?? 0) + 1 }), {})
const produto = async (nome: string, lotes: [string, number][]) => {
  const { id } = await dono.feito('produto', { nome, categoria: 'Fertilizantes', unidade: 'kg', estoqueMinimo: 0 })
  for (const [codigo, quantidade] of lotes) await dono.feito('entrada', { produtoId: id, quantidade, custoUnit: 2, codigo })
  return id as string
}

beforeAll(async () => {
  dono = await (await montar()).comConta('dono@teste.test')
  const { id: fazendaId } = await dono.feito('fazenda', { nome: 'Sítio' })
  areas = (
    await dono.feito('areas', {
      fazendaId,
      areas: [0, 1, 2].map(i => ({ nome: `T${i}`, tipo: 'talhao', posse: 'propria', geometria: quad(-53 + i * 0.02) })),
    })
  ).ids
  safraId = (await dono.feito('safra', { nome: '26/27', inicio: '2026-05-01', fim: '2027-04-30' })).id
  soja = (await dono.retrato()).culturas.find((c: any) => c.nome === 'Soja').id
}, 60_000)

it('duas pessoas concluem o mesmo serviço: vale uma vez só', async () => {
  const p = await produto('Ureia', [['A', 1000]]),
    id = await novaOperacao(areas[0])
  expect(contar(await Promise.all([1, 2, 3, 4].map(() => concluir(id, [{ produtoId: p, quantidade: 100 }], randomUUID()))))).toEqual({
    200: 1,
    409: 3,
  })
  expect((await dono.retrato()).produtos.find((x: any) => x.id === p).saldo).toBe(900)
})
it('o celular reenvia o mesmo registro várias vezes: grava um só e responde igual', async () => {
  const p = await produto('Calcário', [['A', 1000]]),
    id = await novaOperacao(areas[0]),
    chave = randomUUID()
  const rs = await Promise.all([1, 2, 3, 4].map(() => concluir(id, [{ produtoId: p, quantidade: 100 }], chave)))
  expect(contar(rs)).toEqual({ 200: 4 })
  for (const r of rs) expect(r.d).toEqual(rs[0].d)
  expect((await dono.retrato()).produtos.find((x: any) => x.id === p).saldo).toBe(900)
})
it('vários serviços tiram do mesmo produto: nenhum lote fica negativo e a conta fecha', async () => {
  const p = await produto('Potássio', [
    ['A', 150],
    ['B', 150],
    ['C', 700],
  ])
  const ids = await Promise.all(Array.from({ length: 8 }, (_, i) => novaOperacao(areas[i % 3])))
  expect(contar(await Promise.all(ids.map(id => concluir(id, [{ produtoId: p, quantidade: 120 }]))))).toEqual({ 200: 8 })
  const r = await dono.retrato()
  expect(r.produtos.find((x: any) => x.id === p).saldo).toBe(40)
  for (const l of r.lotes.filter((l: any) => l.produtoId === p)) expect(l.saldo, l.codigo).toBeGreaterThanOrEqual(0)
})
it('dois planejamentos para o mesmo talhão e a mesma época: entra um', async () => {
  const c = { safraId, culturaId: soja, plantioPrevisto: '2026-10-20', colheitaPrevista: '2027-03-01', metaScHa: 60, orcamentoHa: 3000 }
  expect(contar(await Promise.all([1, 2, 3].map(() => dono.acao('cultivos', { ...c, areaIds: [areas[0]] }))))).toEqual({ 200: 1, 409: 2 })
  // Os mesmos talhões em ordem contrária fazem uma gravação esperar pela outra; ninguém pode receber erro do servidor.
  expect(
    contar(
      await Promise.all(
        [0, 1, 2, 3].map(i => dono.acao('cultivos', { ...c, areaIds: i % 2 ? [areas[1], areas[2]] : [areas[2], areas[1]] })),
      ),
    ),
  ).toEqual({ 200: 1, 409: 3 })
  expect((await dono.retrato()).cultivos).toHaveLength(3)
})
it('entregas ao mesmo tempo nunca tiram do silo mais do que ele tem', async () => {
  const cultivoId = (await dono.retrato()).cultivos.find((c: any) => c.areaId === areas[0]).id
  await dono.feito('concluirOperacao', {
    id: await novaOperacao(areas[0], { tipo: 'plantio', dataPrevista: '2026-10-20' }),
    em: '2026-10-20T15:00:00.000Z',
    areaFeitaHa: 100,
    horas: 1,
    combustivelL: 0,
    insumos: [],
  })
  const { id: siloId } = await dono.feito('silo', { nome: 'S1', capacidadeT: 500 })
  const cargas = await Promise.all(
    [1, 2, 3].map(() =>
      dono.feito('carga', { cultivoId, siloId, data: '2027-03-01', pesoBruto: 30000, tara: 10000, umidade: 14, impureza: 1 }),
    ),
  )
  expect(cargas.map(c => c.numero).sort()).toEqual([1, 2, 3])
  const { id: contratoId } = await dono.feito('contrato', {
    safraId,
    culturaId: soja,
    comprador: 'Coop',
    sacas: 5000,
    precoSc: 100,
    entregaAte: '2027-05-01',
  })
  // 60 t no silo são 1.000 sacas: cabem três entregas de 300.
  expect(
    contar(
      await Promise.all(
        [1, 2, 3, 4, 5, 6].map(() => dono.acao('entrega', { contratoId, siloId, data: '2027-03-10', receberEm: '2027-04-01', sacas: 300 })),
      ),
    ),
  ).toEqual({ 200: 3, 422: 3 })
  expect((await dono.retrato()).silos[0].graos).toEqual([{ culturaId: soja, kg: 6000 }])
})
