import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { serveStatic } from '@hono/node-server/serve-static'
import { Hono } from 'hono'
import { secureHeaders } from 'hono/secure-headers'
import { RELEVO_PADRAO, SATELITE_PADRAO } from '../shared/mapas.ts'

/** De onde vêm as imagens de um mapa: "https://mt{s}.mapa.com/{z}/{x}" vira "https://*.mapa.com". */
export const origem = (url: string) => (url.match(/^https?:\/\/[^/]+/)?.[0] ?? '').replace(/(\/\/)[^./]*\{[^}]*\}[^./]*/, '$1*')

/** Serve a tela já compilada, com cache, compressão e as travas de segurança do navegador. */
export function tela(pasta = './dist') {
  const pagina = readFileSync(`${pasta}/index.html`, 'utf8')
  // O único trecho de código dentro da página é o que escolhe o tema antes de pintar; só ele é liberado, pela assinatura.
  // O navegador confere com fim de linha simples, mesmo que o arquivo tenha o do Windows.
  const trechos = [...pagina.replace(/\r\n?/g, '\n').matchAll(/<script>([\s\S]*?)<\/script>/g)].map(
    m => `'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`,
  )
  const mapas = [process.env.VITE_SATELITE_URL || SATELITE_PADRAO, process.env.VITE_RELEVO_URL || RELEVO_PADRAO].map(origem)
  const app = new Hono()
  app.use(
    secureHeaders({
      contentSecurityPolicy: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", ...trechos],
        styleSrc: ["'self'", "'unsafe-inline'"],
        imgSrc: ["'self'", 'data:', 'blob:', ...mapas],
        connectSrc: ["'self'", 'data:', 'blob:', ...mapas],
        workerSrc: ["'self'", 'blob:'],
        frameSrc: ["'self'"],
        objectSrc: ["'none'"],
        baseUri: ["'self'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
      },
      xFrameOptions: 'DENY',
      referrerPolicy: 'strict-origin-when-cross-origin',
      strictTransportSecurity: 'max-age=15552000',
      permissionsPolicy: { camera: ['self'], geolocation: ['self'], microphone: [], payment: [] },
    }),
  )
  app.use(async (c, next) => {
    await next()
    const p = c.req.path
    c.header(
      'cache-control',
      !c.res.ok
        ? 'no-store'
        : p.startsWith('/assets/')
          ? 'public, max-age=31536000, immutable'
          : p.startsWith('/fotos/')
            ? 'public, max-age=2592000'
            : 'no-cache',
    )
  })
  app.use(serveStatic({ root: pasta, precompressed: true }))
  // Endereço de tela, como /safra: quem decide o que mostrar é o aplicativo. Arquivo que não existe continua sendo erro.
  app.get('*', async (c, next) =>
    /\.[a-z0-9]+$/i.test(c.req.path) ? c.notFound() : serveStatic({ path: `${pasta}/index.html`, precompressed: true })(c, next),
  )
  return app
}
