import { mkdirSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

export type Linha = Record<string, any>
export interface Db {
  q<T = Linha>(sql: string, p?: unknown[]): Promise<T[]>
}
export interface Banco extends Db {
  tx<T>(f: (db: Db) => Promise<T>): Promise<T>
  roteiro(sql: string): Promise<void>
  fechar(): Promise<void>
}

const numero = (v: string) => Number(v),
  texto = (v: string) => v
const TIPOS = { 1700: numero, 20: numero, 1082: texto } // numeric, bigint, date

/** PostgreSQL quando há DATABASE_URL; sem ela, PostgreSQL embutido (PGlite) em ./dados. */
export async function abrirBanco(url = process.env.DATABASE_URL, pasta = process.env.PASTA_DADOS ?? './dados'): Promise<Banco> {
  let banco: Banco
  if (url) {
    const { default: pg } = await import('pg')
    for (const [oid, f] of Object.entries(TIPOS)) pg.types.setTypeParser(Number(oid), f as any)
    const pool = new pg.Pool({ connectionString: url, max: 20 })
    // O banco pode reiniciar com conexões paradas abertas; sem isto, o aviso derrubaria o servidor inteiro.
    pool.on('error', e => console.error('Conexão com o banco perdida:', e.message))
    banco = {
      q: async (s, p) => (await pool.query(s, p as any[])).rows as any,
      roteiro: async s => {
        await pool.query(s)
      },
      fechar: () => pool.end(),
      async tx(f) {
        for (let vez = 1; ; vez++) {
          const c = await pool.connect()
          try {
            await c.query('begin')
            const r = await f({ q: async (s, p) => (await c.query(s, p as any[])).rows as any })
            await c.query('commit')
            return r
          } catch (e) {
            await c.query('rollback').catch(() => {})
            // Duas gravações esperando uma pela outra: o banco desfaz uma delas por inteiro, e ela pode ser refeita sem ninguém perceber.
            if (vez === 3 || !['40P01', '40001'].includes((e as any).code)) throw e
          } finally {
            c.release()
          }
        }
      },
    }
  } else {
    const { PGlite } = await import('@electric-sql/pglite')
    if (pasta !== 'memoria') mkdirSync(pasta, { recursive: true })
    const pl = new PGlite({ dataDir: pasta === 'memoria' ? 'memory://' : join(pasta, 'pg'), parsers: TIPOS as any })
    await pl.waitReady
    banco = {
      q: async (s, p) => (await pl.query(s, p as any[])).rows as any,
      roteiro: async s => {
        await pl.exec(s)
      },
      fechar: () => pl.close(),
      tx: f => pl.transaction(t => f({ q: async (s, p) => (await t.query(s, p as any[])).rows as any })) as any,
    }
  }
  await migrar(banco)
  return banco
}

async function migrar(b: Banco) {
  await b.roteiro('create table if not exists migracoes (nome text primary key, em timestamptz not null default now())')
  const feitas = new Set((await b.q('select nome from migracoes')).map(l => l.nome))
  for (const nome of readdirSync(import.meta.dirname)
    .filter(n => n.endsWith('.sql'))
    .sort()) {
    if (feitas.has(nome)) continue
    await b.roteiro(
      `begin;\n${readFileSync(join(import.meta.dirname, nome), 'utf8')}\ninsert into migracoes (nome) values ('${nome}');\ncommit;`,
    )
  }
}
