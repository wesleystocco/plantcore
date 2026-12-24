// Cores e textos do vigor (NDVI). A escala é a mesma do mapa que vem do satélite: 0,20 a 0,95.
const ESCALA = ['#a50026', '#f46d43', '#fee08b', '#a6d96a', '#1a9850', '#006837'].map(h =>
  [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16)),
)

export function corNdvi(v: number) {
  const x = Math.max(0, Math.min(1, (v - 0.2) / 0.75)) * (ESCALA.length - 1),
    i = Math.min(ESCALA.length - 2, Math.floor(x)),
    t = x - i
  return `rgb(${ESCALA[i].map((c, k) => Math.round(c + (ESCALA[i + 1][k] - c) * t)).join(' ')})`
}
export const ndviTxt = (v: number) => v.toFixed(2).replace('.', ',')

/** Mudança entre as duas últimas passagens, em palavras. */
export function tendencia(l: { data: string; media: number }[] | undefined) {
  if (!l || l.length < 2) return null
  const d = l.at(-1)!.media - l.at(-2)!.media
  return Math.abs(d) < 0.02 ? 'estável' : `${d > 0 ? 'subiu' : 'caiu'} ${ndviTxt(Math.abs(d))}`
}
