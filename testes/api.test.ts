import { randomUUID } from 'node:crypto'
import { beforeAll, describe, expect, it } from 'vitest'
import { montar, type Pessoa, quad, SENHA } from './apoio.ts'

let ana: Pessoa, bia: Pessoa, pessoa: (email: string) => Pessoa, fazendaId: string, areaId: string, safraId: string
beforeAll(async () => {
  const t = await montar()
  pessoa = t.pessoa
  ;[ana, bia] = [await t.comConta('ana@teste.test'), await t.comConta('bia@teste.test')]
  fazendaId = (await ana.acao('fazenda', { nome: 'Sítio' })).d.id
  areaId = (await ana.acao('areas', { fazendaId, areas: [{ nome: 'T1', tipo: 'talhao', posse: 'propria', geometria: quad(-53) }] })).d
    .ids[0]
  safraId = (await ana.acao('safra', { nome: '26/27', inicio: '2026-05-01', fim: '2027-04-30' })).d.id
}, 60_000)

describe('acesso', () => {
  it('exige sessão', async () => expect((await pessoa('x').pedir('GET', '/retrato')).status).toBe(401))
  it('a hospedagem consulta a saúde do servidor sem precisar entrar', async () =>
    expect(await pessoa('x').pedir('GET', '/saude')).toEqual({ status: 200, d: { ok: true } }))
  it('recusa senha errada sem revelar se o e-mail existe', async () => {
    const x = pessoa('x'),
      a = await x.pedir('POST', '/entrar', { email: ana.email, senha: 'errada' }),
      c = await x.pedir('POST', '/entrar', { email: 'nao@existe.test', senha: 'errada' })
    expect([a.status, c.status]).toEqual([401, 401])
    expect(a.d).toEqual(c.d)
  })
  it('segura quem tenta adivinhar a senha, mesmo trocando o endereço que diz ter', async () => {
    process.env.CABECALHO_IP = 'x-forwarded-for'
    // O visitante escreve o que quiser no começo da lista; quem acrescenta o último item é a hospedagem.
    const tentar = (i: number, ip: string, email = 'alvo@teste.test') =>
      pessoa('x').pedir('POST', '/entrar', { email, senha: 'errada' }, { 'x-forwarded-for': `10.0.0.${i}, ${ip}` })
    for (let i = 0; i < 8; i++) expect((await tentar(i, '203.0.113.7')).status).toBe(401)
    expect((await tentar(9, '203.0.113.7')).status).toBe(429)
    expect((await tentar(9, '203.0.113.8')).status).toBe(401)
    // De muitos lugares ao mesmo tempo, o próprio e-mail tem limite, sem travar os outros.
    for (let i = 10; i < 51; i++) await tentar(i, `198.51.100.${i}`)
    expect((await tentar(1, '192.0.2.1')).status).toBe(429)
    expect((await tentar(1, '192.0.2.1', 'outro@teste.test')).status).toBe(401)
    delete process.env.CABECALHO_IP
  }, 30_000)
  it('um cliente não alcança dados de outro', async () => {
    expect((await bia.retrato()).areas).toEqual([])
    expect((await bia.acao('areaEditar', { id: areaId, nome: 'X', tipo: 'talhao', posse: 'propria' })).status).toBe(404)
    expect((await bia.acao('chuva', { fazendaId, data: '2026-12-01', mm: 10 })).status).toBe(422) // barrado pela chave composta
  })
})
describe('fluxo do talhão', () => {
  let opId: string, produtoId: string, cultivoId: string
  it('planeja, e recusa cultivo sobreposto', async () => {
    const r = await ana.retrato(),
      soja = r.culturas.find((c: any) => c.nome === 'Soja')
    const c = {
      safraId,
      culturaId: soja.id,
      areaIds: [areaId],
      plantioPrevisto: '2026-10-20',
      colheitaPrevista: '2027-03-01',
      metaScHa: 60,
      orcamentoHa: 3000,
    }
    cultivoId = (await ana.acao('cultivos', c)).d.ids[0]
    expect((await ana.acao('cultivos', { ...c, plantioPrevisto: '2027-02-01', colheitaPrevista: '2027-04-01' })).status).toBe(409)
  })
  it('concluir o plantio baixa estoque, apura custo e muda o talhão', async () => {
    produtoId = (await ana.acao('produto', { nome: 'Semente', categoria: 'Sementes', unidade: 'kg', estoqueMinimo: 0 })).d.id
    await ana.acao('entrada', { produtoId, quantidade: 1000, custoUnit: 10, codigo: 'A' })
    opId = (
      await ana.acao('operacao', {
        areaIds: [areaId],
        safraId,
        tipo: 'plantio',
        titulo: 'Plantio',
        dataPrevista: '2026-10-20',
        insumos: [{ produtoId, doseHa: 5 }],
      })
    ).d.ids[0]
    const chave = randomUUID(),
      corpo = {
        id: opId,
        em: '2026-10-21T15:00:00.000Z',
        areaFeitaHa: 100,
        horas: 10,
        combustivelL: 0,
        insumos: [{ produtoId, quantidade: 600 }],
      }
    const [r1, r2] = [await ana.acao('concluirOperacao', corpo, chave), await ana.acao('concluirOperacao', corpo, chave)]
    expect([r1.status, r2.status]).toEqual([200, 200])
    expect(r2.d).toEqual(r1.d) // reenvio não duplica
    const r = await ana.retrato()
    expect(r.produtos[0].saldo).toBe(400)
    expect(r.cultivos[0]).toMatchObject({ situacao: 'em_campo', plantioReal: '2026-10-21', custoInsumos: 6000 })
  })
  it('falta de saldo é aceita e avisada', async () => {
    const id = (await ana.acao('operacao', { areaIds: [areaId], safraId, tipo: 'outro', titulo: 'Replantio', dataPrevista: '2026-11-01' }))
      .d.ids[0]
    expect(
      (
        await ana.acao('concluirOperacao', {
          id,
          em: '2026-11-01T15:00:00.000Z',
          areaFeitaHa: 10,
          horas: 1,
          combustivelL: 0,
          insumos: [{ produtoId, quantidade: 500 }],
        })
      ).d.semSaldo,
    ).toEqual(['Semente'])
    expect((await ana.retrato()).produtos[0].saldo).toBe(-100)
  })
  it('da carga à venda: silo limita a entrega e gera conta a receber', async () => {
    const siloId = (await ana.acao('silo', { nome: 'S1', capacidadeT: 500 })).d.id
    expect(
      (await ana.acao('carga', { cultivoId, siloId, data: '2027-03-01', pesoBruto: 45000, tara: 15000, umidade: 14, impureza: 1 })).d,
    ).toMatchObject({ numero: 1, final: 30000 })
    const soja = (await ana.retrato()).culturas.find((c: any) => c.nome === 'Soja')
    const contratoId = (
      await ana.acao('contrato', { safraId, culturaId: soja.id, comprador: 'Coop', sacas: 800, precoSc: 100, entregaAte: '2027-05-01' })
    ).d.id
    const e = { contratoId, siloId, data: '2027-03-10', receberEm: '2027-04-01' }
    expect((await ana.acao('entrega', { ...e, sacas: 600 })).status).toBe(422)
    expect((await ana.acao('entrega', { ...e, sacas: 200 })).status).toBe(200)
    const r = await ana.retrato()
    expect(r.silos[0].graos).toEqual([{ culturaId: soja.id, kg: 18000 }])
    expect(r.lancamentos).toMatchObject([{ tipo: 'receber', valor: 20000 }])
  })
})
describe('perfis', () => {
  it('operador executa, mas não planeja nem recebe valores', async () => {
    await ana.acao('pessoa', { nome: 'Op', email: 'op@teste.test', papel: 'operador', custoHora: 30, senha: SENHA })
    const op = pessoa('op@teste.test')
    await op.pedir('POST', '/entrar', { email: op.email, senha: SENHA })
    expect((await op.acao('safra', { nome: 'x', inicio: '2027-05-01', fim: '2028-04-30' })).status).toBe(403)
    const r = await op.retrato()
    expect(r.veValores).toBe(false)
    expect(r.contratos).toEqual([])
    expect(r.lancamentos).toEqual([])
    expect(r.cultivos[0].custoInsumos).toBeNull()
    expect(r.produtos[0].custoMedio).toBeNull()
    expect(r.operacoes[0].insumos[0].custo).toBeNull()
    expect(r.culturas[0].precoRef).toBeNull()
    expect(JSON.stringify(r)).not.toContain('senha')
  })
})
