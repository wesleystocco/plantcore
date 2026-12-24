// Coordenadas do jeito que as pessoas copiam do GPS, do Google Maps ou da matrícula.
export interface Coordenada {
  lat: number
  lng: number
}
const valida = (lat: number, lng: number): Coordenada | null =>
  Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && (lat !== 0 || lng !== 0) ? { lat, lng } : null

/** Aceita "-28.638, -53.608", "-28,638 -53,608" e "28°38'12"S 53°36'30"W" (também com L e O). */
export function lerCoordenada(texto: string): Coordenada | null {
  const graus = [
    ...texto
      .toUpperCase()
      .matchAll(/(\d{1,3})\s*[°º]\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*['’′])?\s*(?:(\d{1,2}(?:[.,]\d+)?)\s*["”″])?\s*([NSLOEW])/g),
  ]
  if (graus.length === 2) {
    const [a, b] = graus.map(g => ({
      v: [g[1], g[2], g[3]].reduce((s, x, i) => s + (x ? Number(x.replace(',', '.')) / 60 ** i : 0), 0),
      eixo: 'NS'.includes(g[4]) ? 'lat' : 'lng',
      sinal: 'SOW'.includes(g[4]) ? -1 : 1,
    }))
    if (a.eixo === b.eixo) return null
    const lat = a.eixo === 'lat' ? a : b,
      lng = a.eixo === 'lat' ? b : a
    return valida(lat.v * lat.sinal, lng.v * lng.sinal)
  }
  const par =
    /^\s*([+-]?\d{1,2}\.\d+)\s*[,;\s]\s*([+-]?\d{1,3}\.\d+)\s*$/.exec(texto) ??
    /^\s*([+-]?\d{1,2},\d+)\s*[,;\s]\s*([+-]?\d{1,3},\d+)\s*$/.exec(texto)
  if (!par) return null
  const [lat, lng] = [par[1], par[2]].map(x => Number(x.replace(',', '.')))
  // Sem sinal, dentro da faixa do Brasil, só pode ser sul e oeste.
  if (!/[+-]/.test(par[1] + par[2]) && lat < 34 && lng > 34 && lng < 74) return valida(-lat, -lng)
  return valida(lat, lng)
}
