import turfBbox from '@turf/bbox'
import turfCentroid from '@turf/centroid'
import { Map as Mapa_, Marker, NavigationControl, setWorkerUrl, type GeoJSONSource, type StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { type RefObject, useEffect, useRef, useState } from 'react'
import { TerraDraw, TerraDrawModeUndoRedo, TerraDrawPolygonMode, TerraDrawSessionUndoRedo, TerraDrawSelectMode, ValidateNotSelfIntersecting } from 'terra-draw'
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter'
import { areaHa } from '../../../shared/regras.ts'
import type { Area, Ocorrencia } from '../tipos.ts'

setWorkerUrl(workerUrl)
type Poli = GeoJSON.Polygon | GeoJSON.MultiPolygon
export interface Rotulo { nome: string; extra?: string; cor: string }
export type Desenho = { modo: 'novo' } | { modo: 'editar'; area: Area } | null

const SATELITE = import.meta.env.VITE_SATELITE_URL ?? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false' // sem imagem nítida no zoom pedido, o mapa segue com a anterior
const estilo: StyleSpecification = {
  version: 8,
  sources: { sat: { type: 'raster', tiles: [SATELITE], tileSize: 256, maxzoom: 18, attribution: 'Imagens: Esri, Maxar, Earthstar Geographics' } },
  layers: [{ id: 'fundo', type: 'background', paint: { 'background-color': '#14301f' } }, { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-saturation': .08, 'raster-contrast': .06 } }],
}
const MUNDO = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]
const limites = (areas: Area[]) => turfBbox({ type: 'FeatureCollection', features: areas.map(a => ({ type: 'Feature', properties: {}, geometry: a.geometria })) } as GeoJSON.FeatureCollection) as [number, number, number, number]
const cantos = (g: Poli) => g.type === 'Polygon' ? [g.coordinates[0]] : g.coordinates.map(p => p[0])

export default function Mapa({ areas, rotulos, selecionada, selecionar, cena, ocorrencias, aoOcorrencia, desenho, aoDesenhar, desfazer, margem }: {
  areas: Area[]; rotulos: Record<string, Rotulo>; selecionada: string | null; selecionar(id: string | null): void; cena: string | null
  ocorrencias: Ocorrencia[]; aoOcorrencia(o: Ocorrencia): void; desenho: Desenho; aoDesenhar(g: GeoJSON.Polygon | null, ha: number, pronto: boolean): void
  /** Recebe a função que desfaz o último ponto do desenho em andamento. */
  desfazer: RefObject<() => void>; margem: { left: number; right: number; top: number; bottom: number }
}) {
  const el = useRef<HTMLDivElement>(null), mapa = useRef<Mapa_ | null>(null), [pronto, setPronto] = useState(false), enquadrou = useRef('')
  const cb = useRef({ selecionar, aoDesenhar, aoOcorrencia, desenho }); cb.current = { selecionar, aoDesenhar, aoOcorrencia, desenho }

  useEffect(() => {
    const m = new Mapa_({ container: el.current!, style: estilo, ...(areas.length ? { bounds: limites(areas), fitBoundsOptions: { padding: margem } } : { center: [-52, -17] as [number, number], zoom: 3.6 }), maxZoom: 18.5, attributionControl: { compact: true }, cooperativeGestures: innerWidth <= 1080, locale: { 'CooperativeGesturesHandler.MobileHelpText': 'Use dois dedos para mover o mapa', 'CooperativeGesturesHandler.WindowsHelpText': 'Use Ctrl + rolagem para aproximar', 'NavigationControl.ZoomIn': 'Aproximar', 'NavigationControl.ZoomOut': 'Afastar', 'AttributionControl.ToggleAttribution': 'Créditos das imagens' } })
    mapa.current = m; enquadrou.current = areas.map(a => a.id).join(); m.touchZoomRotate.disableRotation(); m.dragRotate.disable()
    m.addControl(new NavigationControl({ showCompass: false }), 'bottom-right')
    m.once('style.load', () => {
      const vazio = { type: 'FeatureCollection' as const, features: [] }
      m.addSource('mascara', { type: 'geojson', data: vazio }); m.addSource('areas', { type: 'geojson', data: vazio, promoteId: 'id' })
      m.addLayer({ id: 'mascara', type: 'fill', source: 'mascara', paint: { 'fill-color': '#0c1f14', 'fill-opacity': .62 }, layout: { visibility: 'none' } })
      m.addLayer({ id: 'preenche', type: 'fill', source: 'areas', paint: { 'fill-color': ['get', 'cor'], 'fill-opacity': ['get', 'op'] } })
      m.addLayer({ id: 'borda', type: 'line', source: 'areas', paint: { 'line-color': '#fff', 'line-width': 1.6, 'line-opacity': .9 }, layout: { 'line-join': 'round' } })
      m.addLayer({ id: 'marcada', type: 'line', source: 'areas', filter: ['==', ['get', 'id'], ''], paint: { 'line-color': '#f2cf3a', 'line-width': 4 }, layout: { 'line-join': 'round' } })
      m.on('click', e => { if (!cb.current.desenho) cb.current.selecionar((m.queryRenderedFeatures(e.point, { layers: ['preenche'] })[0]?.properties.id as string) ?? null) })
      m.on('mousemove', 'preenche', () => { if (!cb.current.desenho) m.getCanvas().style.cursor = 'pointer' }); m.on('mouseleave', 'preenche', () => { m.getCanvas().style.cursor = '' })
      setPronto(true)
    })
    return () => { mapa.current = null; m.remove() }
  }, [])

  // Áreas, cores e máscara
  useEffect(() => {
    const m = mapa.current; if (!pronto || !m) return
    const vis = areas.filter(a => !(desenho?.modo === 'editar' && desenho.area.id === a.id))
    m.getSource<GeoJSONSource>('areas')!.setData({ type: 'FeatureCollection', features: vis.map(a => ({ type: 'Feature', geometry: a.geometria, properties: { id: a.id, cor: rotulos[a.id]?.cor ?? '#9aa79c', op: cena && a.tipo === 'talhao' ? 0 : a.tipo === 'talhao' ? .42 : .3 } })) })
    m.getSource<GeoJSONSource>('mascara')!.setData({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [MUNDO, ...areas.filter(a => a.tipo === 'talhao').flatMap(a => cantos(a.geometria))] } })
    const chave = areas.map(a => a.id).join()
    if (areas.length && enquadrou.current !== chave) {
      m.fitBounds(limites(areas), { padding: margem, duration: enquadrou.current ? 600 : 0 }); enquadrou.current = chave
    }
  }, [pronto, areas, rotulos, cena, desenho, margem])
  // Marca o talhão escolhido e, se ele estiver fora da vista, leva o mapa até lá.
  useEffect(() => {
    const m = mapa.current; if (!pronto || !m) return
    m.setFilter('marcada', ['==', ['get', 'id'], selecionada ?? ''])
    const a = areas.find(a => a.id === selecionada); if (!a) return
    const p = m.project(turfCentroid(a.geometria).geometry.coordinates as [number, number]), { clientWidth: w, clientHeight: h } = m.getContainer()
    if (p.x > margem.left && p.x < w - margem.right && p.y > margem.top && p.y < h - margem.bottom) return
    const [x0, y0, x1, y1] = turfBbox(a.geometria); m.fitBounds([[x0, y0], [x1, y1]], { padding: margem, maxZoom: 15.5, duration: 900 })
  }, [pronto, selecionada, areas, margem])

  // Rótulos em vidro sobre cada talhão. Com muitos talhões, só o escolhido.
  useEffect(() => {
    const m = mapa.current; if (!pronto || !m || desenho) return
    const ts = areas.filter(a => a.tipo === 'talhao'), mostra = ts.length <= 80 ? ts : ts.filter(t => t.id === selecionada)
    const ms = mostra.map(a => {
      const r = rotulos[a.id], b = document.createElement('button'), i = document.createElement('i'), s = document.createElement('span')
      b.className = 'rotulo vidro'; b.type = 'button'; b.dataset.sel = String(a.id === selecionada); i.style.background = r?.cor ?? '#9aa79c'; s.textContent = r?.extra ? `${a.nome}  ${r.extra}` : a.nome; b.append(i, s)
      b.onclick = e => { e.stopPropagation(); cb.current.selecionar(a.id) }
      return new Marker({ element: b }).setLngLat(turfCentroid(a.geometria).geometry.coordinates as [number, number]).addTo(m)
    })
    return () => ms.forEach(x => x.remove())
  }, [pronto, areas, rotulos, selecionada, desenho])
  useEffect(() => {
    const m = mapa.current; if (!pronto || !m) return
    const ms = ocorrencias.flatMap(o => {
      const a = areas.find(x => x.id === o.areaId); if (!a && o.lng == null) return []
      const b = document.createElement('button'), fora = document.createElement('div'); b.type = 'button'; b.className = 'alfinete'; b.dataset.sev = String(o.severidade); b.style.display = 'block'; b.setAttribute('aria-label', `Ocorrência: ${o.descricao || o.tipo}`); b.onclick = e => { e.stopPropagation(); cb.current.aoOcorrencia(o) }; fora.append(b)
      return new Marker({ element: fora, anchor: 'bottom' }).setLngLat(o.lng != null ? [o.lng, o.lat!] : turfCentroid(a!.geometria).geometry.coordinates as [number, number]).addTo(m)
    })
    return () => ms.forEach(x => x.remove())
  }, [pronto, ocorrencias, areas])

  // Vigor (NDVI) do satélite
  useEffect(() => {
    const m = mapa.current; if (!pronto || !m) return
    m.setLayoutProperty('mascara', 'visibility', cena ? 'visible' : 'none')
    if (!cena) return
    m.addSource('ndvi', { type: 'raster', tiles: [`${location.origin}/api/ndvi/${cena}/{z}/{x}/{y}`], tileSize: 512, minzoom: 9, maxzoom: 15, attribution: 'Copernicus Sentinel-2' }); m.addLayer({ id: 'ndvi', type: 'raster', source: 'ndvi' }, 'mascara')
    return () => { if (mapa.current) { m.removeLayer('ndvi'); m.removeSource('ndvi') } }
  }, [pronto, cena])

  // Desenhar e ajustar contornos
  useEffect(() => {
    const m = mapa.current; if (!pronto || !m || !desenho) return
    const cor = { fillColor: '#f2cf3a' as const, fillOpacity: .28, outlineColor: '#f2cf3a' as const, outlineWidth: 3 }
    const td = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map: m as any }),
      undoRedo: { modeLevel: new TerraDrawModeUndoRedo(), sessionLevel: new TerraDrawSessionUndoRedo() },
      modes: [new TerraDrawPolygonMode({ pointerDistance: 24, validation: (f, { updateType }) => updateType === 'finish' || updateType === 'commit' ? ValidateNotSelfIntersecting(f) : { valid: true }, styles: { ...cor, closingPointColor: '#ffffff', closingPointWidth: 7 } as any }), new TerraDrawSelectMode({ flags: { polygon: { feature: { draggable: false, coordinates: { midpoints: true, draggable: true, deletable: true } } } }, styles: { selectedPolygonColor: '#f2cf3a', selectedPolygonFillOpacity: .28, selectedPolygonOutlineColor: '#f2cf3a', selectedPolygonOutlineWidth: 3, selectionPointColor: '#ffffff', selectionPointWidth: 6, midPointColor: '#f2cf3a', midPointWidth: 4 } as any })],
    })
    td.start(); m.doubleClickZoom.disable()
    const poli = () => td.getSnapshot().find(f => f.geometry.type === 'Polygon')?.geometry as GeoJSON.Polygon | undefined
    if (desenho.modo === 'novo') td.setMode('polygon')
    else {
      const g = desenho.area.geometria, anel = (g.type === 'Polygon' ? g.coordinates[0] : g.coordinates[0][0]).map(p => [+p[0].toFixed(9), +p[1].toFixed(9)])
      const [r] = td.addFeatures([{ type: 'Feature', properties: { mode: 'polygon' }, geometry: { type: 'Polygon', coordinates: [anel] } }] as any)
      td.setMode('select'); if (r?.id != null) td.selectFeature(r.id)
    }
    desfazer.current = () => { td.undo() }
    td.on('change', () => { const p = poli(); cb.current.aoDesenhar(p ?? null, p && p.coordinates[0].length > 3 ? areaHa(p) : 0, false) })
    td.on('finish', () => { const p = poli(); if (p) cb.current.aoDesenhar(p, areaHa(p), true) })
    return () => { if (mapa.current) { td.stop(); m.doubleClickZoom.enable() } }
  }, [pronto, desenho])

  return <div ref={el} className="mapa" role="region" aria-label="Mapa da fazenda" />
}
