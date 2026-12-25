// Municípios do Brasil, do mais populoso ao menos: nomes e população do IBGE, posição da sede da Wikidata (CC0).
import { readFileSync } from 'node:fs'

export interface Lugar {
  nome: string
  uf: string
  lat: number
  lng: number
}
const palavras = (s: string) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)

let lista: (Lugar & { inteiro: string; finais: string[] })[] | undefined
export const municipios = () =>
  (lista ??= readFileSync(new URL('./municipios.csv', import.meta.url), 'utf8')
    .trim()
    .split(/\r?\n/)
    .slice(1)
    .map(l => {
      const [nome, uf, lat, lng] = l.split(';'),
        p = palavras(nome)
      return { nome, uf, lat: +lat, lng: +lng, inteiro: p.join(''), finais: p.map((_, i) => p.slice(i).join('') + uf.toLowerCase()) }
    }))

/** Primeiro o nome igual, com ou sem o estado; depois os que começam assim; por fim, os que têm a palavra no meio. */
export function buscarMunicipio(texto: string): Lugar[] {
  const q = palavras(texto).join('')
  if (!q) return []
  const ordem = (m: (typeof l)[number]) =>
      m.inteiro === q || m.finais[0] === q ? 0 : m.finais[0].startsWith(q) ? 1 : m.finais.some(f => f.startsWith(q)) ? 2 : 3,
    l = municipios()
  return l
    .map(m => ({ m, o: ordem(m) }))
    .filter(x => x.o < 3)
    .sort((a, b) => a.o - b.o)
    .slice(0, 12)
    .map(({ m: { nome, uf, lat, lng } }) => ({ nome, uf, lat, lng }))
}
