import type { Area } from '../tipos.ts'
import { baixar } from './base.tsx'

type Poli = GeoJSON.Polygon | GeoJSON.MultiPolygon
/** Lê KML, KMZ, GeoJSON e Shapefile (.zip) e devolve só os polígonos, em 2D. */
export async function lerArquivo(f: File): Promise<{ nome: string; geometria: Poli }[]> {
  const ext = f.name.split('.').pop()!.toLowerCase()
  let fc: any
  if (ext === 'kml' || ext === 'kmz') {
    const { kml } = await import('@tmcw/togeojson')
    let xml: string
    if (ext === 'kmz') {
      const { unzipSync, strFromU8 } = await import('fflate')
      const z = unzipSync(new Uint8Array(await f.arrayBuffer()))
      const k = Object.keys(z).find(n => n.toLowerCase().endsWith('.kml'))
      if (!k) throw new Error('Este KMZ não tem um mapa dentro.')
      xml = strFromU8(z[k])
    } else xml = await f.text()
    fc = kml(new DOMParser().parseFromString(xml, 'text/xml'))
  } else if (ext === 'geojson' || ext === 'json') {
    try {
      fc = JSON.parse(await f.text())
    } catch {
      throw new Error('O arquivo GeoJSON está corrompido.')
    }
  } else if (ext === 'zip') {
    const { default: shp } = await import('shpjs')
    fc = await shp(await f.arrayBuffer())
  } else throw new Error('Use um arquivo KML, KMZ, GeoJSON ou Shapefile compactado em .zip.')
  const fs: any[] = Array.isArray(fc)
    ? fc.flatMap(x => x.features)
    : fc.type === 'FeatureCollection'
      ? fc.features
      : [fc.type === 'Feature' ? fc : { type: 'Feature', properties: {}, geometry: fc }]
  const plano = (x: any): any => (typeof x[0] === 'number' ? [x[0], x[1]] : x.map(plano))
  const out = fs
    .flatMap((f: any) => (f.geometry?.type === 'GeometryCollection' ? f.geometry.geometries.map((g: any) => ({ ...f, geometry: g })) : [f]))
    .filter(f => /Polygon$/.test(f.geometry?.type ?? ''))
    .map((f, i) => {
      const p = f.properties ?? {},
        k = Object.keys(p).find(k => /^(nome|name|talhao|talhão|label|id)$/i.test(k))
      return {
        nome: String((k && p[k]) || `Talhão ${i + 1}`)
          .trim()
          .slice(0, 120),
        geometria: { type: f.geometry.type, coordinates: plano(f.geometry.coordinates) } as Poli,
      }
    })
  if (!out.length) throw new Error('Não encontramos nenhuma área fechada neste arquivo.')
  const [x, y] = (out[0].geometria.coordinates as any).flat(9)
  if (Math.abs(x) > 180 || Math.abs(y) > 90)
    throw new Error('As coordenadas não estão em latitude e longitude. Exporte o arquivo em WGS 84 ou inclua o .prj.')
  return out
}
const esc = (s: string) => s.replace(/[<>&"']/g, c => `&#${c.charCodeAt(0)};`)
export function exportarMapa(areas: Area[], formato: 'geojson' | 'kml') {
  if (formato === 'geojson')
    return baixar(
      'fazenda.geojson',
      JSON.stringify({
        type: 'FeatureCollection',
        features: areas.map(a => ({
          type: 'Feature',
          properties: { nome: a.nome, tipo: a.tipo, posse: a.posse, hectares: a.areaHa },
          geometry: a.geometria,
        })),
      }),
      'application/geo+json',
    )
  const anel = (r: GeoJSON.Position[]) => `<LinearRing><coordinates>${r.map(p => `${p[0]},${p[1]},0`).join(' ')}</coordinates></LinearRing>`
  const poli = (p: GeoJSON.Position[][]) =>
    `<Polygon><outerBoundaryIs>${anel(p[0])}</outerBoundaryIs>${p
      .slice(1)
      .map(r => `<innerBoundaryIs>${anel(r)}</innerBoundaryIs>`)
      .join('')}</Polygon>`
  baixar(
    'fazenda.kml',
    `<?xml version="1.0" encoding="UTF-8"?><kml xmlns="http://www.opengis.net/kml/2.2"><Document>${areas.map(a => `<Placemark><name>${esc(a.nome)}</name>${a.geometria.type === 'Polygon' ? poli(a.geometria.coordinates) : `<MultiGeometry>${a.geometria.coordinates.map(poli).join('')}</MultiGeometry>`}</Placemark>`).join('')}</Document></kml>`,
    'application/vnd.google-earth.kml+xml',
  )
}
