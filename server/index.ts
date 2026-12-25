import { existsSync } from 'node:fs'
import { serve } from '@hono/node-server'
import { Hono } from 'hono'
import { criarApp } from './app.ts'
import { abrirBanco } from './db/banco.ts'
import { contaComExemplo, entrarNaDemo, prepararDemo } from './db/demo.ts'
import { tela } from './tela.ts'

const producao = process.env.NODE_ENV === 'production'
const banco = await abrirBanco()
const demo = producao ? process.env.DEMO === '1' : process.env.DEMO !== '0'
const app = new Hono()
app.route(
  '/',
  criarApp(banco, {
    producao,
    demo: demo ? (b, papel) => entrarNaDemo(b, producao ? 3 : 14, papel) : undefined,
    exemplo: demo ? contaComExemplo : undefined,
  }),
)
app.all('/api/*', c => c.json({ erro: 'Endereço não encontrado.' }, 404))
if (existsSync('dist/index.html')) app.route('/', tela())
const port = Number(process.argv[2] ?? process.env.PORT ?? 8787)
const s = serve({ fetch: app.fetch, port }, () => console.log(`Plantcore em http://localhost:${port}`))
// Aberta ao público, a demonstração fica pronta antes do primeiro visitante e volta ao original depois que mexem nela.
if (producao && demo) {
  const cuidar = () => prepararDemo(banco).catch(e => console.error('Fazenda de demonstração:', e))
  void cuidar()
  setInterval(cuidar, 60_000)
}
for (const sinal of ['SIGINT', 'SIGTERM'] as const)
  process.on(sinal, () => {
    s.close()
    void banco.fechar().finally(() => process.exit(0))
  })
