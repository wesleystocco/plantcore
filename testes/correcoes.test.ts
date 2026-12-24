// Quem errou precisa conseguir corrigir, e a correção não pode deixar saldo, custo ou silo errado.
import { beforeAll, describe, expect, it } from 'vitest'
import { montar, type Pessoa, quad, SENHA } from './apoio.ts'

let ana: Pessoa, bia: Pessoa, T: Awaited<ReturnType<typeof montar>>
let areaId: string, area2: string, safraId: string, soja: any, milho: any, produtoId: string, maquinaId: string
const plano = (extra = {}) => ({
  safraId,
  culturaId: soja.id,
  areaIds: [areaId],
  plantioPrevisto: '2026-10-20',
  colheitaPrevista: '2027-03-01',
  metaScHa: 60,
  orcamentoHa: 3000,
  ...extra,
})

beforeAll(async () => {
  T = await montar()
  ;[ana, bia] = [await T.comConta('ana@teste.test'), await T.comConta('bia@teste.test')]
  const fazendaId = (await ana.feito('fazenda', { nome: 'Sítio' })).id
  ;[areaId, area2] = (
    await ana.feito('areas', {
      fazendaId,
      areas: [quad(-53), quad(-52)].map((geometria, i) => ({ nome: `T${i + 1}`, tipo: 'talhao', posse: 'propria', geometria })),
    })
  ).ids
  safraId = (await ana.feito('safra', { nome: '26/27', inicio: '2026-05-01', fim: '2027-04-30' })).id
  const r = await ana.retrato()
  ;[soja, milho] = ['Soja', 'Milho'].map(n => r.culturas.find((c: any) => c.nome === n))
  produtoId = (await ana.feito('produto', { nome: 'Semente', categoria: 'Sementes', unidade: 'kg', estoqueMinimo: 0 })).id
  await ana.feito('entrada', { produtoId, quantidade: 1000, custoUnit: 10, codigo: 'LOTE-A' })
  maquinaId = (
    await ana.feito('maquina', { nome: 'Trator', tipo: 'Trator', horimetro: 100, custoHora: 50, revisaoIntervalo: 250, revisaoUltima: 0 })
  ).id
}, 60_000)

describe('cultivo planejado', () => {
  it('pode trocar de cultura, mas não invadir outro ciclo', async () => {
    const id = (await ana.feito('cultivos', plano())).ids[0]
    await ana.feito('cultivos', plano({ culturaId: milho.id, plantioPrevisto: '2027-03-05', colheitaPrevista: '2027-04-20' }))
    const e = { id, culturaId: milho.id, variedade: 'X', plantioPrevisto: '2026-10-20', metaScHa: 170, orcamentoHa: 5000 }
    expect((await ana.acao('cultivoEditar', { ...e, colheitaPrevista: '2027-03-20' })).status).toBe(409)
    await ana.feito('cultivoEditar', { ...e, colheitaPrevista: '2027-03-01' })
    expect((await ana.retrato()).cultivos.find((k: any) => k.id === id)).toMatchObject({ culturaId: milho.id, metaScHa: 170 })
  })
  it('é excluído junto com as operações que ainda não foram feitas', async () => {
    const [id] = (await ana.feito('cultivos', plano({ areaIds: [area2] }))).ids
    await ana.feito('operacao', {
      areaIds: [area2],
      safraId,
      tipo: 'plantio',
      titulo: 'Plantio',
      dataPrevista: '2026-10-20',
      insumos: [{ produtoId, doseHa: 5 }],
    })
    await ana.feito('cultivoExcluir', { id })
    const r = await ana.retrato()
    expect(r.cultivos.some((k: any) => k.id === id)).toBe(false)
    expect(r.operacoes.some((o: any) => o.areaId === area2)).toBe(false)
  })
  it('repete o manejo de um cultivo anterior com as datas deslocadas', async () => {
    const [de] = (await ana.feito('cultivos', plano({ areaIds: [area2] }))).ids
    await ana.feito('operacao', {
      areaIds: [area2],
      safraId,
      tipo: 'pulverizacao',
      titulo: 'Dessecação',
      dataPrevista: '2026-10-10',
      insumos: [{ produtoId, doseHa: 3 }],
    })
    const s2 = (await ana.feito('safra', { nome: '27/28', inicio: '2027-05-01', fim: '2028-04-30' })).id
    await ana.feito(
      'cultivos',
      plano({ safraId: s2, areaIds: [areaId], plantioPrevisto: '2027-10-30', colheitaPrevista: '2028-03-10', copiarDe: de }),
    )
    const r = (await ana.pedir('GET', `/retrato?safra=${s2}`)).d
    expect(r.operacoes).toMatchObject([{ titulo: 'Dessecação', dataPrevista: '2027-10-20', insumos: [{ produtoId, doseHa: 3 }] }])
    expect(r.operacoes[0].areaPrevistaHa).toBeCloseTo(r.areas.find((a: any) => a.id === areaId).areaHa)
  })
})

describe('operação concluída', () => {
  let opId: string, cultivoId: string
  const concluir = (em: string) => ({
    id: opId,
    em,
    areaFeitaHa: 100,
    horas: 10,
    combustivelL: 0,
    insumos: [{ produtoId, quantidade: 600 }],
  })
  it('concluída às 22h fica no dia certo, com o lote rastreado', async () => {
    cultivoId = (await ana.retrato()).cultivos.find((k: any) => k.areaId === area2).id
    opId = (
      await ana.feito('operacao', {
        areaIds: [area2],
        safraId,
        tipo: 'plantio',
        titulo: 'Plantio',
        dataPrevista: '2026-10-20',
        maquinaId,
        insumos: [{ produtoId, doseHa: 5 }],
      })
    ).ids[0]
    await ana.feito('concluirOperacao', concluir('2026-10-22T01:00:00.000Z')) // 22h do dia 21 em Brasília
    const r = await ana.retrato()
    expect(r.cultivos.find((k: any) => k.id === cultivoId)).toMatchObject({
      situacao: 'em_campo',
      plantioReal: '2026-10-21',
      areaHa: 100,
      custoInsumos: 6000,
      custoMaquinas: 500,
    })
    expect(r.operacoes.find((o: any) => o.id === opId).insumos[0]).toMatchObject({ usado: 600, lotes: 'LOTE-A' })
  })
  it('reaberta devolve estoque, horas, custos e o cultivo ao planejado', async () => {
    await ana.feito('reabrirOperacao', { id: opId })
    const r = await ana.retrato()
    expect(r.produtos[0].saldo).toBe(1000)
    expect(r.maquinas[0].horimetro).toBe(100)
    expect(r.cultivos.find((k: any) => k.id === cultivoId)).toMatchObject({ situacao: 'planejado', plantioReal: null, custoInsumos: 0 })
    expect(r.operacoes.find((o: any) => o.id === opId)).toMatchObject({ situacao: 'em_andamento', areaFeitaHa: null })
  })
  it('dois plantios parciais somam a área, sem passar do talhão', async () => {
    await ana.feito('concluirOperacao', { ...concluir('2026-10-21T15:00:00.000Z'), areaFeitaHa: 60, insumos: [] })
    const outra = (
      await ana.feito('operacao', { areaIds: [area2], safraId, tipo: 'plantio', titulo: 'Plantio, 2ª parte', dataPrevista: '2026-10-23' })
    ).ids[0]
    await ana.feito('concluirOperacao', {
      id: outra,
      em: '2026-10-23T15:00:00.000Z',
      areaFeitaHa: 30,
      horas: 3,
      combustivelL: 0,
      insumos: [],
    })
    expect((await ana.retrato()).cultivos.find((k: any) => k.id === cultivoId)).toMatchObject({ areaHa: 90, plantioReal: '2026-10-21' })
  })
  it('validada não reabre', async () => {
    await ana.feito('validarOperacao', { id: opId })
    expect((await ana.acao('reabrirOperacao', { id: opId })).status).toBe(409)
  })
  it('lavoura perdida encerra sem carga; colheita sem carga é recusada', async () => {
    expect((await ana.acao('encerrarCultivo', { id: cultivoId, data: '2027-03-01' })).status).toBe(409)
    await ana.feito('encerrarCultivo', { id: cultivoId, data: '2027-01-15', perdido: true })
    expect((await ana.retrato()).cultivos.find((k: any) => k.id === cultivoId).situacao).toBe('perdido')
  })
})

describe('colheita e venda', () => {
  it('carga entregue não some do silo; entrega excluída leva a conta junto', async () => {
    const siloId = (await ana.feito('silo', { nome: 'S1', capacidadeT: 500 })).id
    const [cultivoId] = (
      await ana.feito('cultivos', plano({ areaIds: [area2], plantioPrevisto: '2027-01-20', colheitaPrevista: '2027-04-25' }))
    ).ids
    const op = (
      await ana.feito('operacao', { areaIds: [area2], safraId, tipo: 'plantio', titulo: 'Replantio', dataPrevista: '2027-01-20' })
    ).ids[0]
    const futuro = new Date(Date.now() + 3 * 86_400_000).toISOString()
    expect(
      (await ana.acao('concluirOperacao', { id: op, em: futuro, areaFeitaHa: 100, horas: 5, combustivelL: 0, insumos: [] })).status,
    ).toBe(422)
    await ana.feito('concluirOperacao', {
      id: op,
      em: '2026-12-20T15:00:00.000Z',
      areaFeitaHa: 100,
      horas: 5,
      combustivelL: 0,
      insumos: [],
    })
    const carga = (
      await ana.feito('carga', { cultivoId, siloId, data: '2027-04-20', pesoBruto: 45000, tara: 15000, umidade: 14, impureza: 1 })
    ).id
    const contratoId = (
      await ana.feito('contrato', { safraId, culturaId: soja.id, comprador: 'Coop', sacas: 400, precoSc: 100, entregaAte: '2027-05-01' })
    ).id
    const entrega = (await ana.feito('entrega', { contratoId, siloId, data: '2027-04-22', sacas: 300, receberEm: '2027-05-10' })).id
    expect((await ana.acao('cargaExcluir', { id: carga })).status).toBe(409)
    expect(
      (await ana.acao('contratoEditar', { id: contratoId, comprador: 'Coop', sacas: 200, precoSc: 100, entregaAte: '2027-05-01' })).status,
    ).toBe(422)
    expect((await ana.acao('contratoExcluir', { id: contratoId })).status).toBe(409)
    const conta = (await ana.retrato()).lancamentos[0]
    expect((await ana.acao('lancamentoExcluir', { id: conta.id })).status).toBe(409)
    await ana.feito('pagarLancamento', { id: conta.id, em: '2027-05-10' })
    expect((await ana.acao('entregaExcluir', { id: entrega })).status).toBe(409)
    await ana.feito('pagarLancamento', { id: conta.id, em: null })
    await ana.feito('entregaExcluir', { id: entrega })
    await ana.feito('cargaExcluir', { id: carga })
    const r = await ana.retrato()
    expect([r.lancamentos, r.silos[0].graos, r.contratos[0].entregue]).toEqual([[], [], 0])
  })
})

describe('conta', () => {
  it('só baixa o retrato de novo quando algo mudou', async () => {
    const { versao } = await ana.retrato()
    expect((await ana.pedir('GET', `/retrato?versao=${versao}`)).d).toEqual({ igual: true })
    await ana.feito('silo', { nome: 'S2', capacidadeT: 100 })
    expect((await ana.pedir('GET', `/retrato?versao=${versao}`)).d.silos).toHaveLength(2)
  })
  it('a auditoria guarda quem mudou e o valor anterior', async () => {
    await ana.feito('culturaEditar', { id: soja.id, nome: 'Soja', cor: soja.cor, kgSaca: 60, umidadePadrao: 14, precoRef: 140 })
    const [l] = await T.b.q("select dados from auditoria where acao='culturaEditar' order by id desc limit 1")
    expect(l.dados).toMatchObject({ precoRef: 140, antes: { preco_ref: 128 } })
    expect((await ana.pedir('GET', '/auditoria')).d[0]).toMatchObject({ acao: 'culturaEditar', usuario: 'Teste' })
    expect((await bia.pedir('GET', '/auditoria')).d).toEqual([])
  })
  it('trocar a senha exige a atual e derruba as outras sessões', async () => {
    const outra = T.pessoa(bia.email)
    await outra.pedir('POST', '/entrar', { email: bia.email, senha: SENHA })
    expect((await bia.pedir('POST', '/senha', { atual: 'errada', nova: SENHA + '1' })).status).toBe(422)
    expect((await bia.pedir('POST', '/senha', { atual: SENHA, nova: SENHA + '1' })).status).toBe(200)
    expect([(await bia.pedir('GET', '/retrato')).status, (await outra.pedir('GET', '/retrato')).status]).toEqual([200, 401])
  })
  it('ninguém tira o próprio acesso, e quem é desativado sai na hora', async () => {
    const { usuario } = await ana.retrato()
    expect((await ana.acao('pessoaEditar', { id: usuario.id, nome: 'Ana', papel: 'operador', custoHora: 0, ativo: true })).status).toBe(409)
    const id = (await ana.feito('pessoa', { nome: 'Op', email: 'op@teste.test', papel: 'operador', custoHora: 30, senha: SENHA })).id
    const op = T.pessoa('op@teste.test')
    expect((await op.pedir('POST', '/entrar', { email: op.email, senha: SENHA })).status).toBe(200)
    expect((await op.pedir('GET', '/exportar')).status).toBe(403)
    await ana.feito('pessoaEditar', { id, nome: 'Op', papel: 'operador', custoHora: 30, ativo: false })
    expect((await op.pedir('GET', '/retrato')).status).toBe(401)
  })
  it('exporta tudo sem senha e, ao excluir, apaga só a própria conta', async () => {
    const x = (await ana.pedir('GET', '/exportar')).d
    expect(x.areas).toHaveLength(2)
    expect(JSON.stringify(x)).not.toMatch(/senha_hash|scrypt/)
    const empresa = 'Sítio ' + ana.email
    expect((await ana.pedir('POST', '/conta/excluir', { senha: 'errada', empresa })).status).toBe(422)
    expect((await ana.pedir('POST', '/conta/excluir', { senha: SENHA, empresa })).status).toBe(200)
    expect((await T.b.q('select nome from orgs')).map(o => o.nome)).toEqual(['Sítio ' + bia.email])
    expect((await bia.pedir('GET', '/retrato')).status).toBe(200)
  })
})
