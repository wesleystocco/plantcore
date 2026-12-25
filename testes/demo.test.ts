// A demonstração usa as mesmas ações do sistema: se ela fecha, as contas do sistema fecham.
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
vi.mock('../server/externo.ts', async o => ({
  ...(await o<typeof import('../server/externo.ts')>()),
  atualizarNdvi: async () => ({ novas: 0, falhas: 0 }),
}))
import type { Banco } from '../server/db/banco.ts'
import { contaComExemplo, entrarNaDemo, prepararDemo } from '../server/db/demo.ts'
import { retrato } from '../server/retrato.ts'
import { diasEntre, hojeNoBrasil, PAPEIS } from '../shared/regras.ts'
import { bancoDeTeste, SENHA } from './apoio.ts'
import { criarApp, criarConta } from '../server/app.ts'

let b: Banco, r: any, usuarioId: string, cliente: string
const ler = async (id: string) => {
  const [u] = await b.q('select org_id from usuarios where id=$1', [id])
  return retrato(b, { orgId: u.org_id, usuarioId: id, papel: 'proprietario' }) as any
}
// O pior caso de data: servidor em UTC, como nas hospedagens, e 22h30 no Brasil. Lá fora já é amanhã.
beforeAll(async () => {
  process.env.TZ = 'UTC'
  vi.useFakeTimers({ toFake: ['Date'], now: Date.parse(`${hojeNoBrasil()}T22:30:00-03:00`) })
  b = await bancoDeTeste()
  usuarioId = await entrarNaDemo(b)
  r = await ler(usuarioId)
}, 90_000)

afterAll(async () => {
  vi.useRealTimers()
  await b.fechar()
})

it('as datas são as do Brasil, mesmo com o servidor em outro fuso', () => {
  const hoje = hojeNoBrasil()
  expect(new Date().toISOString().slice(0, 10) > hoje).toBe(true)
  expect(r.contratos.map((k: any) => diasEntre(hoje, k.entregaAte))).toContain(38)
  for (const l of [r.chuvas, r.cargas].flat()) expect(l.data <= hoje, l.data).toBe(true)
})

it('estoque e silos nunca ficam negativos', () => {
  for (const p of r.produtos) expect(p.saldo, p.nome).toBeGreaterThanOrEqual(-0.001)
  for (const s of r.silos) {
    const kg = s.graos.reduce((a: number, g: any) => a + g.kg, 0)
    expect(kg).toBeGreaterThanOrEqual(0)
    expect(kg / 1000).toBeLessThanOrEqual(s.capacidadeT)
  }
})
it('nenhum movimento é de zero, e cada um está no nome de quem faria aquilo', () => {
  for (const m of r.movimentos) expect(Math.abs(m.quantidade), JSON.stringify(m)).toBeGreaterThan(0.001)
  expect(new Set(r.movimentos.filter((m: any) => m.motivo === 'aplicacao').map((m: any) => m.usuario))).toEqual(
    new Set(['Jonas Weber', 'Luan Pires']),
  )
  expect(new Set(r.movimentos.filter((m: any) => m.motivo === 'entrada').map((m: any) => m.usuario))).toEqual(new Set(['Davi Fontana']))
})
it('os nomes seguem a ordem alfabética do português em qualquer banco', () => {
  const nomes = r.produtos.map((p: any) => p.nome)
  expect(nomes.indexOf('Óleo mineral')).toBeLessThan(nomes.indexOf('Protioconazol + trifloxistrobina'))
  expect(r.areas[0].nome).toBe('Açude')
})
it('a lista de atividades já nasce com o que a equipe fez, sem nada no futuro', async () => {
  const l = await b.q('select acao,em,usuario_id from auditoria where org_id=$1 order by id desc', [r.org.id])
  expect(l.length).toBeGreaterThan(40)
  expect(new Set(l.map(x => x.acao)).size).toBeGreaterThan(5)
  for (const x of l) {
    expect(Date.parse(x.em)).toBeLessThanOrEqual(Date.now())
    expect(x.usuario_id, x.acao).toBeTruthy()
  }
})
it('cada talhão tem histórico de três safras', () => {
  for (const a of r.areas.filter((a: any) => a.tipo === 'talhao'))
    expect(new Set(r.historico.filter((h: any) => h.areaId === a.id).map((h: any) => h.safra)).size).toBe(3)
})
it('mostra a fazenda pelos olhos de cada função, sempre com alguém da mesma equipe', async () => {
  for (const papel of PAPEIS) {
    const [u] = await b.q('select org_id,papel,ativo from usuarios where id=$1', [await entrarNaDemo(b, 14, papel)])
    expect(u, papel).toEqual({ org_id: r.org.id, papel, ativo: true })
  }
})

// ───────────── Renovação ─────────────
const horas = (n: number) => b.q('update orgs set criado_em = criado_em - make_interval(hours => $1) where demo', [n])
/** Um visitante registra uma chuva; `minutos` diz há quanto tempo. */
const mexer = (org: string, minutos: number) =>
  b.q("insert into auditoria (org_id,acao,em) values ($1,'chuva',now() - make_interval(mins => $2))", [org, minutos])

it('a fazenda pronta serve para todos que entram no mesmo dia', async () => {
  expect(await prepararDemo(b)).toBe(r.org.id)
  expect(await entrarNaDemo(b)).toBe(usuarioId)
})
it('mexida por um visitante, volta ao original quando ele para, e quem está dentro continua na sua', async () => {
  await horas(2)
  await mexer(r.org.id, 5)
  expect(await prepararDemo(b)).toBe(r.org.id)
  await mexer(r.org.id, 15)
  await b.q("insert into ndvi (org_id,area_id,data,media,cena) values ($1,$2,'2026-11-01',0.7,'cena')", [r.org.id, r.areas[0].id])

  const nova = await prepararDemo(b)
  expect(nova).not.toBe(r.org.id)
  const outro = await entrarNaDemo(b),
    r2 = await ler(outro)
  expect(r2.org).toMatchObject({ id: nova, demo: true })
  expect(r2.usuario.email).toBe(r.usuario.email)
  expect(r2.areas).toHaveLength(r.areas.length)
  expect(r2.ndvi).toMatchObject([{ media: 0.7 }]) // as medições de satélite não precisam ser baixadas de novo
  expect((await ler(usuarioId)).org).toMatchObject({ id: r.org.id, demo: true })
}, 30_000)
it('conta nova pode começar com a fazenda de exemplo, separada da demonstração', async () => {
  const app = criarApp(b, { exemplo: contaComExemplo }),
    conta = { empresa: 'Sítio Novo', nome: 'Dona Nova', email: 'nova@exemplo.com', senha: SENHA }
  const criar = (corpo: object) =>
    app.request('/api/conta', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(corpo) })
  expect((await criar({ ...conta, exemplo: true })).status).toBe(200)
  const [u] = await b.q("select id from usuarios where email='nova@exemplo.com'"),
    n = await ler(u.id)
  expect(n.org).toMatchObject({ nome: 'Sítio Novo', demo: false })
  expect(n.usuario).toMatchObject({ nome: 'Dona Nova', papel: 'proprietario' })
  expect(n.fazendas.map((f: any) => f.nome)).toEqual(['Sítio Novo'])
  expect(n.areas).toHaveLength(r.areas.length)
  expect(n.operacoes).toHaveLength(r.operacoes.length)
  expect(n.ndvi).toMatchObject([{ media: 0.7 }])
  expect((await criar({ ...conta, exemplo: true })).status).toBe(409)
  const entrada = await app.request('/api/entrar', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: conta.email, senha: SENHA }),
  })
  expect(entrada.status).toBe(200)
}, 30_000)
it('de um dia anterior, ainda recebe visitas; velha demais, espera a nova', async () => {
  const org = async (usuario: string) => (await b.q('select org_id from usuarios where id=$1', [usuario]))[0].org_id,
    antes = await prepararDemo(b)
  cliente = (await criarConta(b, { empresa: 'Cliente', nome: 'Cliente', email: 'x.demonstracao@plantcore.local', senhaHash: null })).orgId
  await b.q("insert into orgs (nome,demo,criado_em) select 'antiga',true,now() - make_interval(days => 20 + n) from generate_series(1,6) n")
  await horas(24)
  expect(await org(await entrarNaDemo(b, 3))).toBe(antes)
  await horas(48)
  expect(await org(await entrarNaDemo(b, 3))).not.toBe(antes)
}, 30_000)
it('guarda só as quatro anteriores, e nunca encosta na conta de um cliente', async () => {
  expect((await b.q('select count(*) n from orgs where demo'))[0].n).toBe(5)
  expect(await b.q('select nome from orgs where id=$1', [cliente])).toEqual([{ nome: 'Cliente' }])
})
