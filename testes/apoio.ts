// Cliente de teste: fala com a API como o aplicativo fala, com cookie de sessão próprio.
import { randomUUID } from 'node:crypto'
import { afterAll, expect } from 'vitest'
import { criarApp } from '../server/app.ts'
import { abrirBanco } from '../server/db/banco.ts'

export const SENHA = randomUUID()

/**
 * Um banco vazio para cada arquivo de teste. O normal é o embutido, em memória.
 * Com TESTE_DATABASE_URL, cria um banco só deste teste no PostgreSQL indicado e apaga no fim; nunca usa a DATABASE_URL do sistema.
 */
export async function bancoDeTeste() {
  const url = process.env.TESTE_DATABASE_URL
  if (!url) return abrirBanco('', 'memoria')
  const { default: pg } = await import('pg')
  const nome = `teste_${randomUUID().replaceAll('-', '')}`
  const mandar = async (sql: string) => {
    const c = new pg.Client({ connectionString: url })
    await c.connect()
    await c.query(sql).finally(() => c.end())
  }
  await mandar(`create database ${nome}`)
  const b = await abrirBanco(Object.assign(new URL(url), { pathname: `/${nome}` }).href)
  return {
    ...b,
    fechar: async () => {
      await b.fechar()
      await mandar(`drop database ${nome}`)
    },
  }
}
/** Quadrado de cerca de 109 ha. */
export const quad = (x: number) => ({
  type: 'Polygon',
  coordinates: [
    [
      [x, -28],
      [x + 0.01, -28],
      [x + 0.01, -28.01],
      [x, -28.01],
      [x, -28],
    ],
  ],
})

export async function montar() {
  const b = await bancoDeTeste()
  afterAll(() => b.fechar())
  const app = criarApp(b)
  function pessoa(email: string) {
    let cookie = ''
    const pedir = async (m: string, u: string, corpo?: unknown, extra: Record<string, string> = {}) => {
      const r = await app.request('/api' + u, {
        method: m,
        headers: { 'content-type': 'application/json', cookie, ...extra },
        body: corpo ? JSON.stringify(corpo) : undefined,
      })
      const s = r.headers.get('set-cookie')
      if (s) cookie = s.split(';')[0]
      return { status: r.status, d: (await r.json().catch(() => null)) as any }
    }
    const acao = (n: string, c: unknown, k?: string) => pedir('POST', `/acao/${n}`, c, k ? { 'x-envio': k } : {})
    return {
      email,
      pedir,
      acao,
      /** Faz a ação e exige sucesso. */
      feito: async (n: string, c: unknown) => {
        const r = await acao(n, c)
        expect(r.status, `${n}: ${JSON.stringify(r.d)}`).toBe(200)
        return r.d
      },
      retrato: async () => (await pedir('GET', '/retrato')).d,
    }
  }
  const comConta = async (email: string) => {
    const p = pessoa(email)
    expect((await p.pedir('POST', '/conta', { empresa: 'Sítio ' + email, nome: 'Teste', email, senha: SENHA })).status).toBe(200)
    return p
  }
  return { b, app, pessoa, comConta }
}
export type Pessoa = Awaited<ReturnType<Awaited<ReturnType<typeof montar>>['comConta']>>
