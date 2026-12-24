import { existsSync } from 'node:fs'
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { criarApp } from './app.ts'
import { abrirBanco } from './db/banco.ts'
import { entrarNaDemo } from './db/demo.ts'
import { tela } from './tela.ts'

const producao = process.env.NODE_ENV === 'production'
const banco = await abrirBanco()
const demo = producao ? process.env.DEMO === '1' : process.env.DEMO !== '0'
const app = new Hono()
app.route('/', criarApp(banco, { producao, demo: demo ? (b, papel) => entrarNaDemo(b, producao ? 1 : 14, papel) : undefined }))
app.all('/api/*', c => c.json({ erro: 'Endereço não encontrado.' }, 404))
if (existsSync('dist/index.html')) app.route('/', tela())
const port = Number(process.argv[2] ?? process.env.PORT ?? 8787)
const s = serve({ fetch: app.fetch, port }, () => console.log(`Plantcore em http://localhost:${port}`))
for (const sinal of ['SIGINT', 'SIGTERM'] as const)
  process.on(sinal, () => {
    s.close()
    void banco.fechar().finally(() => process.exit(0))
  })
