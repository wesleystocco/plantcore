// Deixa as versões comprimidas prontas no dist: o servidor só escolhe qual mandar, sem gastar processador a cada visita.
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { brotliCompressSync, constants, gzipSync } from 'node:zlib'

let antes = 0,
  depois = 0
for (const nome of readdirSync('dist', { recursive: true })) {
  if (!/\.(js|css|html|svg|webmanifest)$/.test(nome)) continue
  const arquivo = `dist/${nome}`,
    original = readFileSync(arquivo)
  if (original.length < 1024) continue
  const br = brotliCompressSync(original, {
    params: { [constants.BROTLI_PARAM_QUALITY]: 11, [constants.BROTLI_PARAM_SIZE_HINT]: original.length },
  })
  writeFileSync(`${arquivo}.br`, br)
  writeFileSync(`${arquivo}.gz`, gzipSync(original, { level: 9 }))
  antes += original.length
  depois += br.length
}
console.log(`Compactado: ${Math.round(antes / 1024)} kB viraram ${Math.round(depois / 1024)} kB`)
