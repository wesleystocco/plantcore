// A demonstração usa as mesmas ações do sistema: se ela fecha, as contas do sistema fecham.
import { afterAll, beforeAll, expect, it, vi } from 'vitest'
vi.mock('../server/externo.ts', async (o) => ({ ...(await o<typeof import('../server/externo.ts')>()), atualizarNdvi: async () => ({ novas: 0, falhas: 0 }) }))
import type { Banco } from '../server/db/banco.ts'
import { entrarNaDemo } from '../server/db/demo.ts'
import { retrato } from '../server/retrato.ts'
import { PAPEIS } from '../shared/regras.ts'
import { bancoDeTeste } from './apoio.ts'

let b: Banco, r: any, usuarioId: string
const ler = async (id: string) => {
  const [u] = await b.q('select org_id from usuarios where id=$1', [id])
  return retrato(b, { orgId: u.org_id, usuarioId: id, papel: 'proprietario' }) as any
}
beforeAll(async () => {
  b = await bancoDeTeste()
  usuarioId = await entrarNaDemo(b)
  r = await ler(usuarioId)
}, 90_000)

afterAll(() => b.fechar())

it('estoque e silos nunca ficam negativos', () => {
  for (const p of r.produtos) expect(p.saldo, p.nome).toBeGreaterThanOrEqual(-0.001)
  for (const s of r.silos) {
    const kg = s.graos.reduce((a: number, g: any) => a + g.kg, 0)
    expect(kg).toBeGreaterThanOrEqual(0)
    expect(kg / 1000).toBeLessThanOrEqual(s.capacidadeT)
  }
})
it('cada talhão tem histórico de três safras', () => {
  for (const a of r.areas.filter((a: any) => a.tipo === 'talhao')) expect(new Set(r.historico.filter((h: any) => h.areaId === a.id).map((h: any) => h.safra)).size).toBe(3)
})
it('mostra a fazenda pelos olhos de cada função, sempre com alguém da mesma equipe', async () => {
  for (const papel of PAPEIS) {
    const [u] = await b.q('select org_id,papel,ativo from usuarios where id=$1', [await entrarNaDemo(b, 14, papel)])
    expect(u, papel).toEqual({ org_id: r.org.id, papel, ativo: true })
  }
})
it('entrar de novo não recria a fazenda; vencida, ela é refeita e guarda o vigor do satélite', async () => {
  expect(await entrarNaDemo(b)).toBe(usuarioId)
  await b.q("insert into ndvi (org_id,area_id,data,media,cena) values ($1,$2,'2026-11-01',0.7,'cena')", [r.org.id, r.areas[0].id])
  await b.q("update orgs set criado_em = now() - interval '20 days'")
  const novo = await entrarNaDemo(b)
  expect(novo).not.toBe(usuarioId)
  const r2 = await ler(novo)
  expect(r2.areas).toHaveLength(r.areas.length)
  expect(r2.ndvi).toMatchObject([{ media: 0.7 }])
  expect((await b.q('select count(*) n from orgs'))[0].n).toBe(1)
}, 60_000)
