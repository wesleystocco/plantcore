// O servidor da tela: travas de segurança, compressão e cache conferidos em uma pasta de mentira.
import { createHash } from 'node:crypto'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative } from 'node:path'
import { gunzipSync, gzipSync } from 'node:zlib'
import { afterAll, beforeAll, expect, it } from 'vitest'
import { origem, tela } from '../server/tela.ts'

const TEMA = 'const tema = "claro"\ndocument.documentElement.dataset.tema = tema'
// Com o fim de linha do Windows, como fica o arquivo baixado pelo Git de lá. O navegador desfaz a troca antes de conferir a assinatura.
const PAGINA = `<!doctype html><html><head><script>${TEMA.replaceAll('\n', '\r\n')}</script><script type="module" src="/assets/index.js"></script></head></html>`
let pasta: string, app: ReturnType<typeof tela>
const pedir = (caminho: string, cabecalhos: Record<string, string> = {}) => app.request(caminho, { headers: cabecalhos })

beforeAll(() => {
  pasta = mkdtempSync(join(tmpdir(), 'plantcore-tela-'))
  for (const p of ['assets', 'fotos']) mkdirSync(join(pasta, p))
  writeFileSync(join(pasta, 'index.html'), PAGINA)
  writeFileSync(join(pasta, 'assets/index.js'), 'export {}')
  writeFileSync(join(pasta, 'assets/index.js.gz'), gzipSync('export {}'))
  writeFileSync(join(pasta, 'fotos/soja.avif'), 'foto')
  app = tela(relative(process.cwd(), pasta) || '.')
})
afterAll(() => rmSync(pasta, { recursive: true }))

it('só libera o trecho de código da própria página e bloqueia ser aberta dentro de outro site', async () => {
  const r = await pedir('/'),
    csp = r.headers.get('content-security-policy')!
  expect(csp).toContain(`script-src 'self' 'sha256-${createHash('sha256').update(TEMA).digest('base64')}'`)
  expect(csp).not.toMatch(/script-src[^;]*unsafe/)
  expect(csp).toContain("frame-ancestors 'none'")
  expect(r.headers.get('x-frame-options')).toBe('DENY')
  expect(r.headers.get('x-content-type-options')).toBe('nosniff')
})
it('libera só o endereço do provedor de mapa contratado', () => {
  expect(origem('https://mapas.exemplo.com/v1/{z}/{y}/{x}?chave=abc')).toBe('https://mapas.exemplo.com')
  expect(origem('https://{s}.exemplo.com/{z}/{x}/{y}.png')).toBe('https://*.exemplo.com')
  expect(origem('https://mt{s}.exemplo.com/{z}/{x}/{y}.png')).toBe('https://*.exemplo.com')
})
it('endereço de tela abre o aplicativo; arquivo que não existe é erro', async () => {
  expect(await (await pedir('/safra')).text()).toBe(PAGINA)
  expect((await pedir('/talhao/123')).status).toBe(200)
  const r = await pedir('/assets/velho.js')
  expect(r.status).toBe(404)
  expect(r.headers.get('cache-control')).toBe('no-store')
})
it('manda a versão comprimida só para quem entende', async () => {
  const r = await pedir('/assets/index.js', { 'accept-encoding': 'gzip' })
  expect(r.headers.get('content-encoding')).toBe('gzip')
  expect(gunzipSync(Buffer.from(await r.arrayBuffer())).toString()).toBe('export {}')
  expect((await pedir('/assets/index.js')).headers.get('content-encoding')).toBeNull()
})
it('a página sempre confere se há versão nova; arquivo com nome único fica guardado', async () => {
  expect((await pedir('/')).headers.get('cache-control')).toBe('no-cache')
  expect((await pedir('/assets/index.js')).headers.get('cache-control')).toContain('immutable')
  expect((await pedir('/fotos/soja.avif')).headers.get('cache-control')).toContain('max-age=2592000')
})
it('não entrega nada de fora da pasta', async () => {
  for (const c of ['/../package.json', '/%2e%2e/package.json', '/..%2fpackage.json', '/assets/..%5c..%5cpackage.json'])
    expect(await (await pedir(c)).text()).not.toContain('plantcore')
})
