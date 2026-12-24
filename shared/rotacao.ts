// Rotação de culturas e tempo que a terra passa com lavoura, a partir do que já foi registrado em cada safra.
import { diasEntre } from './regras.ts'

export interface Passagem {
  safra: string
  culturaId: string
}
/** Cultura que se repete há mais safras seguidas no talhão, contando da mais nova para trás. */
export function repeticao(passagens: Passagem[], safras: string[]): { culturaId: string; vezes: number } | null {
  let maior: { culturaId: string; vezes: number } | null = null
  for (const culturaId of new Set(passagens.map(p => p.culturaId))) {
    let vezes = 0
    for (const safra of [...safras].reverse()) {
      if (!passagens.some(p => p.safra === safra && p.culturaId === culturaId)) break
      vezes++
    }
    if (vezes > 1 && vezes > (maior?.vezes ?? 0)) maior = { culturaId, vezes }
  }
  return maior
}

/** Dias entre `de` e `ate` com alguma lavoura no chão, e a maior janela sem nenhuma. */
export function cobertura(ciclos: { inicio: string; fim: string }[], de: string, ate: string) {
  const total = Math.max(1, diasEntre(de, ate)),
    l = ciclos
      .map(c => ({ a: c.inicio < de ? de : c.inicio, b: c.fim > ate ? ate : c.fim }))
      .filter(c => c.b > c.a)
      .sort((x, y) => x.a.localeCompare(y.a))
  let dias = 0,
    ponta = de,
    parada = { dias: 0, de, ate: de }
  const abrir = (ateDia: string) => {
    const n = diasEntre(ponta, ateDia)
    if (n > parada.dias) parada = { dias: n, de: ponta, ate: ateDia }
  }
  for (const c of l) {
    if (c.a > ponta) abrir(c.a)
    const inicio = c.a > ponta ? c.a : ponta
    if (c.b > inicio) {
      dias += diasEntre(inicio, c.b)
      ponta = c.b
    }
  }
  if (ate > ponta) abrir(ate)
  return { dias, total, p: dias / total, parada }
}

const GRAMINEAS = ['milho', 'sorgo', 'trigo', 'aveia', 'cevada', 'centeio', 'triticale', 'arroz', 'cana', 'milheto']
const ehGraminea = (cultura: string) => GRAMINEAS.some(g => cultura.toLowerCase().startsWith(g))
/** Uma é gramínea e a outra não: raízes, palhada e pragas diferentes, que é o que a rotação procura. */
export const trocaTipo = (antes: string, depois: string) => ehGraminea(antes) !== ehGraminea(depois)
/** O tipo de cultura que quebra a repetição: folha larga depois de gramínea, e o contrário. */
export const trocaBoa = (cultura: string) =>
  ehGraminea(cultura) ? 'soja, feijão ou outra cultura de folha larga' : 'milho, sorgo ou outra gramínea'
