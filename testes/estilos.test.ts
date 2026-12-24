// O efeito de vidro sumia só na versão publicada: a compactação descarta o backdrop-filter quando ele vem junto com o prefixo antigo.
import { globSync, readFileSync } from 'node:fs'
import { expect, it } from 'vitest'

it('nenhum estilo escreve à mão o prefixo do vidro', () => {
  const arquivos = globSync('web/src/estilos/*.css')
  expect(arquivos.length).toBeGreaterThan(5)
  for (const f of arquivos) expect(readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, ''), f).not.toContain('-webkit-backdrop-filter')
})
