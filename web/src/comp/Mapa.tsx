import turfBbox from '@turf/bbox'
import turfCentroid from '@turf/centroid'
import { AttributionControl, type GeoJSONSource, Map as Mapa_, Marker, setWorkerUrl, type StyleSpecification } from 'maplibre-gl'
import 'maplibre-gl/dist/maplibre-gl.css'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { type RefObject, useEffect, useRef, useState } from 'react'
import { TerraDraw, TerraDrawModeUndoRedo, TerraDrawPolygonMode, TerraDrawSelectMode, TerraDrawSessionUndoRedo, ValidateNotSelfIntersecting } from 'terra-draw'
import { TerraDrawMapLibreGLAdapter } from 'terra-draw-maplibre-gl-adapter'
import { areaHa } from '../../../shared/regras.ts'
import type { Area, Ocorrencia } from '../tipos.ts'
import { ALTURA_SILO, cortina, type Silo3D, silos3d } from './tres.ts'

setWorkerUrl(workerUrl)
type Poli = GeoJSON.Polygon | GeoJSON.MultiPolygon
type Ponto = [number, number]
export interface Rotulo { nome: string; extra?: string; cor: string; /** Tem operação acontecendo agora. */ agora?: boolean }
export type Desenho = { modo: 'novo' } | { modo: 'editar'; area: Area } | null
/** O que os botões de fora mandam o mapa fazer. */
export interface Controle { aproximar(n: number): void; centralizar(): void; desfazer(): void }

// `blankTile=false`: onde não há imagem nítida no zoom pedido, o mapa segue com a anterior.
const SATELITE = import.meta.env.VITE_SATELITE_URL ?? 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false'
const RELEVO = import.meta.env.VITE_RELEVO_URL ?? 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
const VERDE_LUZ = '#9dff86'
/** Quanto a terra dos vizinhos escurece. */
const SOMBRA = 0.56
const estilo: StyleSpecification = {
  version: 8,
  sources: {
    sat: { type: 'raster', tiles: [SATELITE], tileSize: 256, maxzoom: 18, attribution: 'Imagens: Esri, Maxar, Earthstar Geographics' },
    relevo: { type: 'raster-dem', tiles: [RELEVO], tileSize: 256, maxzoom: 13, encoding: 'terrarium', attribution: 'Relevo: Mapzen, SRTM' },
  },
  layers: [
    { id: 'fundo', type: 'background', paint: { 'background-color': '#0d2115' } },
    { id: 'sat', type: 'raster', source: 'sat', paint: { 'raster-saturation': 0.06, 'raster-contrast': 0.12, 'raster-brightness-max': 0.88 } },
  ],
  sky: { 'sky-color': '#0a1a11', 'horizon-color': '#1c3a28', 'fog-color': '#0b1d13', 'sky-horizon-blend': 0.7, 'horizon-fog-blend': 0.7, 'fog-ground-blend': 0.62, 'atmosphere-blend': 0 },
  light: { anchor: 'viewport', color: '#ffffff', intensity: 0.32, position: [1.3, 200, 35] },
}
const VISTA = { pitch: 54, bearing: -18 }
/** Inclinado, o contorno ocupa menos altura do que o cálculo plano supõe, então dá para chegar mais perto. */
const PERTO = 0.42
const MUNDO = [[-180, -85], [180, -85], [180, 85], [-180, 85], [-180, -85]]
const VAZIO = { type: 'FeatureCollection' as const, features: [] as GeoJSON.Feature[] }
const limites = (areas: Area[]) => turfBbox({ type: 'FeatureCollection', features: areas.map((a) => ({ type: 'Feature', properties: {}, geometry: a.geometria })) } as GeoJSON.FeatureCollection) as [number, number, number, number]
const cantos = (g: Poli) => (g.type === 'Polygon' ? [g.coordinates[0]] : g.coordinates.map((p) => p[0]))
const centro = (g: Poli) => turfCentroid(g).geometry.coordinates as Ponto
const parado = () => matchMedia('(prefers-reduced-motion: reduce)').matches

const grande = () => innerWidth > 1080
const nada = () => {}

export default function Mapa({ areas, rotulos, selecionada, selecionar, cena, ocorrencias, aoOcorrencia, desenho = null, aoDesenhar = nada, controle, margem, tres, silos, vitrine }: {
  areas: Area[]; rotulos: Record<string, Rotulo>; selecionada: string | null; selecionar(id: string | null): void; cena: string | null
  ocorrencias: Ocorrencia[]; aoOcorrencia(o: Ocorrencia): void; desenho?: Desenho; aoDesenhar?(g: GeoJSON.Polygon | null, ha: number, pronto: boolean): void
  controle: RefObject<Controle>; margem: { left: number; right: number; top: number; bottom: number }; /** Com relevo e inclinação. */ tres: boolean; silos: Silo3D[]
  /** Retrato de um talhão: enquadra só o escolhido e não rouba a rolagem da página. */ vitrine?: boolean
}) {
  const el = useRef<HTMLDivElement>(null), mapa = useRef<Mapa_ | null>(null), [pronto, setPronto] = useState(false), [semMapa, setSemMapa] = useState(false), [visto, setVisto] = useState(false), enquadrou = useRef('')
  const cb = useRef({ selecionar, aoDesenhar, aoOcorrencia, desenho }), arrumar = useRef(() => {})
  cb.current = { selecionar, aoDesenhar, aoOcorrencia, desenho }
  const em3d = tres && !desenho, vista = useRef(em3d), alvos = vitrine ? areas.filter((a) => a.id === selecionada) : areas, perto = vitrine ? 0 : PERTO
  vista.current = em3d

  useEffect(() => {
    let m: Mapa_
    try {
      m = new Mapa_({
        container: el.current!, style: estilo, maxZoom: 18.5, maxPitch: 68, attributionControl: false, cooperativeGestures: !vitrine && !grande(),
        ...(vitrine && { scrollZoom: false, ...(!grande() && { dragPan: false, dragRotate: false, touchZoomRotate: false, touchPitch: false, doubleClickZoom: false }) }),
        ...(alvos.length ? { bounds: limites(alvos), fitBoundsOptions: { padding: margem, ...(em3d ? VISTA : {}) } } : { center: [-52, -17] as Ponto, zoom: 3.6 }),
        locale: { 'CooperativeGesturesHandler.MobileHelpText': 'Use dois dedos para mover o mapa', 'CooperativeGesturesHandler.WindowsHelpText': 'Use Ctrl + rolagem para aproximar', 'AttributionControl.ToggleAttribution': 'Créditos das imagens' },
      })
    } catch {
      setVisto(true)
      return setSemMapa(true)
    }
    // Só aparece com as imagens prontas. Até lá fica a foto de trás, em vez de uma tela escura.
    const mostrar = () => setVisto(true), espera = setTimeout(mostrar, 8000)
    m.once('idle', mostrar)
    m.addControl(new AttributionControl({ compact: false }), 'bottom-right')
    mapa.current = m
    enquadrou.current = alvos.map((a) => a.id).join()
    m.once('style.load', () => {
      m.addSource('mascara', { type: 'geojson', data: VAZIO })
      m.addSource('areas', { type: 'geojson', data: VAZIO, promoteId: 'id' })
      m.addSource('cortina', { type: 'geojson', data: VAZIO })
      m.addSource('silos', { type: 'geojson', data: VAZIO })
      m.addLayer({ id: 'mascara', type: 'fill', source: 'mascara', paint: { 'fill-color': '#07200f', 'fill-opacity': SOMBRA } })
      m.addLayer({ id: 'preenche', type: 'fill', source: 'areas', paint: { 'fill-color': ['get', 'cor'], 'fill-opacity': ['get', 'op'] } })
      m.addLayer({ id: 'brilho', type: 'line', source: 'areas', filter: ['==', ['get', 'id'], ''], paint: { 'line-color': VERDE_LUZ, 'line-width': 16, 'line-blur': 14, 'line-opacity': 0.8 } })
      m.addLayer({ id: 'borda', type: 'line', source: 'areas', paint: { 'line-color': '#f3f8f1', 'line-width': 1.3, 'line-opacity': 0.8 }, layout: { 'line-join': 'round' } })
      m.addLayer({ id: 'marcada', type: 'line', source: 'areas', filter: ['==', ['get', 'id'], ''], paint: { 'line-color': VERDE_LUZ, 'line-width': 3 }, layout: { 'line-join': 'round' } })
      // A cortina de luz: quatro faixas, cada vez mais transparentes até o alto, e um fio aceso em cima.
      ;([[0, 14, 0.5], [14, 30, 0.34], [30, 48, 0.2], [48, 66, 0.1], [66, 68, 0.75]] as const).forEach(([de, ate, op], i) =>
        m.addLayer({ id: `cortina-${i}`, type: 'fill-extrusion', source: 'cortina', paint: { 'fill-extrusion-color': VERDE_LUZ, 'fill-extrusion-base': de, 'fill-extrusion-height': ate, 'fill-extrusion-opacity': op, 'fill-extrusion-vertical-gradient': false } }),
      )
      m.addLayer({ id: 'silo-grao', type: 'fill-extrusion', source: 'silos', filter: ['==', ['get', 'parte'], 'grao'], paint: { 'fill-extrusion-color': ['get', 'cor'], 'fill-extrusion-height': ['get', 'alto'], 'fill-extrusion-opacity': 0.96 } })
      m.addLayer({ id: 'silo-casca', type: 'fill-extrusion', source: 'silos', filter: ['==', ['get', 'parte'], 'casca'], paint: { 'fill-extrusion-color': ['get', 'cor'], 'fill-extrusion-height': ALTURA_SILO, 'fill-extrusion-opacity': 0.3 } })
      m.on('click', (e) => {
        if (!cb.current.desenho) cb.current.selecionar((m.queryRenderedFeatures(e.point, { layers: ['preenche'] })[0]?.properties.id as string) ?? null)
      })
      m.on('mousemove', 'preenche', () => { if (!cb.current.desenho) m.getCanvas().style.cursor = 'pointer' })
      m.on('mouseleave', 'preenche', () => { m.getCanvas().style.cursor = '' })
      setPronto(true)
    })
    controle.current.aproximar = (n) => m.zoomTo(m.getZoom() + n, { duration: 350 })
    return () => {
      clearTimeout(espera)
      mapa.current = null
      m.remove()
    }
  }, [])

  // Inclinação e relevo. Ao desenhar, o mapa fica plano, visto de cima.
  const primeira = useRef(true)
  useEffect(() => {
    const m = mapa.current
    if (!pronto || !m) return
    m.setTerrain(em3d ? { source: 'relevo', exaggeration: 1.5 } : null)
    if (vitrine && !grande()) return void (em3d && m.jumpTo(VISTA))
    if (em3d) {
      m.dragRotate.enable()
      m.touchPitch.enable()
      m.touchZoomRotate.enableRotation()
    } else {
      m.dragRotate.disable()
      m.touchPitch.disable()
      m.touchZoomRotate.disableRotation()
    }
    if (primeira.current) {
      primeira.current = false
      // Um único movimento de chegada, só no 3D.
      if (em3d && areas.length && !parado()) {
        const fim = { center: m.getCenter(), zoom: m.getZoom() + perto, ...VISTA }
        m.jumpTo({ zoom: fim.zoom - 0.55, pitch: 24, bearing: fim.bearing - 26 })
        m.easeTo({ ...fim, duration: 2600, easing: (t) => 1 - (1 - t) ** 3 })
      }
    } else m.easeTo({ ...(em3d ? VISTA : { pitch: 0, bearing: 0 }), zoom: m.getZoom() + (em3d ? PERTO : -PERTO), duration: parado() ? 0 : 900 })
  }, [pronto, em3d])

  // Áreas, cores e máscara
  useEffect(() => {
    const m = mapa.current
    if (!pronto || !m) return
    const vis = areas.filter((a) => !(desenho?.modo === 'editar' && desenho.area.id === a.id))
    m.getSource<GeoJSONSource>('areas')!.setData({ type: 'FeatureCollection', features: vis.map((a) => ({ type: 'Feature', geometry: a.geometria, properties: { id: a.id, cor: rotulos[a.id]?.cor ?? '#9aa79c', op: vitrine ? (a.id === selecionada ? 0 : 0.12) : a.tipo !== 'talhao' ? 0.26 : cena ? 0 : 0.4 } })) })
    m.getSource<GeoJSONSource>('mascara')!.setData({ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [MUNDO, ...alvos.filter((a) => !cena || a.tipo === 'talhao').flatMap((a) => cantos(a.geometria))] } })
    const enquadrar = (duration: number) => {
      const c = m.cameraForBounds(limites(alvos), { padding: margem, ...(vista.current ? VISTA : { bearing: 0 }) })
      if (c) m.easeTo({ ...c, ...(vista.current ? { ...VISTA, zoom: c.zoom! + perto } : { pitch: 0, bearing: 0 }), duration: parado() ? 0 : duration })
    }
    controle.current.centralizar = () => { if (alvos.length) enquadrar(900) }
    const chave = alvos.map((a) => a.id).join()
    if (alvos.length && enquadrou.current !== chave) {
      enquadrar(vitrine ? 1600 : enquadrou.current ? 600 : 0)
      enquadrou.current = chave
    }
  }, [pronto, areas, rotulos, cena, desenho, margem, vitrine && selecionada])
  useEffect(() => {
    const m = mapa.current, sede = areas.find((a) => a.tipo === 'instalacao')
    if (!pronto || !m) return
    m.getSource<GeoJSONSource>('silos')!.setData({ ...VAZIO, features: sede && !desenho ? silos3d(centro(sede.geometria), silos) : [] })
  }, [pronto, areas, silos, desenho])

  // Acende o talhão escolhido e, se ele estiver fora da vista, leva o mapa até lá.
  useEffect(() => {
    const m = mapa.current, a = areas.find((x) => x.id === selecionada)
    if (!pronto || !m) return
    for (const c of ['marcada', 'brilho']) m.setFilter(c, ['==', ['get', 'id'], selecionada ?? ''])
    m.getSource<GeoJSONSource>('cortina')!.setData({ ...VAZIO, features: a && em3d ? cortina(a.geometria) : [] })
    if (!a || vitrine) return
    const p = m.project(centro(a.geometria)), { clientWidth: w, clientHeight: h } = m.getContainer()
    if (p.x > margem.left && p.x < w - margem.right && p.y > margem.top && p.y < h - margem.bottom) return
    const [x0, y0, x1, y1] = turfBbox(a.geometria)
    m.fitBounds([[x0, y0], [x1, y1]], { padding: margem, maxZoom: 15.5, ...(vista.current ? VISTA : {}), duration: parado() ? 0 : 900 })
  }, [pronto, selecionada, areas, margem, em3d])

  // Rótulos: um ponto na área e o nome ao lado, do lado que tiver espaço. Sem espaço, fica só o ponto.
  useEffect(() => {
    const m = mapa.current
    if (!pronto || !m || desenho) return
    const ts = areas.filter((a) => (a.tipo === 'talhao' || rotulos[a.id]?.extra) && !(vitrine && a.id === selecionada)), mostra = ts.length <= 80 ? ts : ts.filter((t) => t.id === selecionada)
    const peso = (a: Area) => (a.id === selecionada ? 1e9 : rotulos[a.id]?.agora ? 1e6 : 0) + a.areaHa
    const itens = [...mostra].sort((a, b) => peso(b) - peso(a)).map((a) => {
      const r = rotulos[a.id], b = document.createElement('button'), s = document.createElement('span'), cor = document.createElement('u')
      b.className = 'marca-talhao'
      b.type = 'button'
      b.dataset.sel = String(a.id === selecionada)
      if (r?.agora) b.dataset.agora = 'true'
      cor.style.background = r?.cor ?? '#9aa79c'
      s.append(cor, a.nome)
      if (r?.extra) s.append(Object.assign(document.createElement('em'), { textContent: r.extra }))
      b.append(document.createElement('i'), s)
      b.onclick = (e) => { e.stopPropagation(); cb.current.selecionar(a.id) }
      const p = centro(a.geometria)
      return { b, s, p, w: 0, marca: new Marker({ element: b, opacityWhenCovered: '1' }).setLngLat(p).addTo(m) }
    })
    let quadro = 0
    const posicionar = () => {
      quadro = 0
      const postos: number[][] = [], bate = (r: number[]) => postos.some((q) => r[0] < q[2] && r[2] > q[0] && r[1] < q[3] && r[3] > q[1])
      const pos = itens.map((t) => { t.w ||= t.s.offsetWidth; return m.project(t.p) }), f = el.current!.getBoundingClientRect()
      for (const q of pos) postos.push([q.x - 11, q.y - 11, q.x + 11, q.y + 11])
      for (const o of el.current!.querySelectorAll('.alfinete')) {
        const k = o.getBoundingClientRect()
        postos.push([k.left - f.left, k.top - f.top, k.right - f.left, k.bottom - f.top])
      }
      itens.forEach((t, i) => {
        const { x, y } = pos[i], w = t.w, h = 34
        const lados: Record<string, number[]> = { dir: [x + 16, y - h / 2, x + 16 + w, y + h / 2], esq: [x - 16 - w, y - h / 2, x - 16, y + h / 2], cima: [x - w / 2, y - 16 - h, x + w / 2, y - 16], baixo: [x - w / 2, y + 16, x + w / 2, y + 16 + h] }
        const lado = Object.keys(lados).find((k) => !bate(lados[k])) ?? (t.b.dataset.sel === 'true' ? 'dir' : 'so')
        t.b.dataset.lado = lado
        if (lados[lado]) postos.push(lados[lado])
      })
    }
    const pedir = () => { quadro ||= requestAnimationFrame(posicionar) }
    arrumar.current = pedir
    pedir()
    m.on('move', pedir)
    m.on('idle', pedir)
    void document.fonts?.ready.then(() => { itens.forEach((t) => (t.w = 0)); pedir() })
    return () => {
      m.off('move', pedir)
      m.off('idle', pedir)
      cancelAnimationFrame(quadro)
      arrumar.current = () => {}
      itens.forEach((t) => t.marca.remove())
    }
  }, [pronto, areas, rotulos, selecionada, desenho])
  useEffect(() => {
    const m = mapa.current
    if (!pronto || !m) return
    const ms = ocorrencias.flatMap((o) => {
      const a = areas.find((x) => x.id === o.areaId)
      if (!a && o.lng == null) return []
      const b = document.createElement('button'), fora = document.createElement('div')
      b.type = 'button'
      b.className = 'alfinete'
      b.dataset.sev = String(o.severidade)
      b.append(Object.assign(document.createElement('span'), { textContent: '!' }))
      b.setAttribute('aria-label', `Ocorrência: ${o.descricao || o.tipo}`)
      b.onclick = (e) => { e.stopPropagation(); cb.current.aoOcorrencia(o) }
      fora.append(b)
      return new Marker({ element: fora, anchor: 'bottom', opacityWhenCovered: '1' }).setLngLat(o.lng != null ? [o.lng, o.lat!] : centro(a!.geometria)).addTo(m)
    })
    arrumar.current()
    return () => ms.forEach((x) => x.remove())
  }, [pronto, ocorrencias, areas])

  // Vigor (NDVI) do satélite
  useEffect(() => {
    const m = mapa.current
    if (!pronto || !m) return
    m.setPaintProperty('mascara', 'fill-opacity', cena ? 0.74 : vitrine ? 0.62 : SOMBRA)
    if (!cena) return
    m.addSource('ndvi', { type: 'raster', tiles: [`${location.origin}/api/ndvi/${cena}/{z}/{x}/{y}`], tileSize: 512, minzoom: 9, maxzoom: 15, attribution: 'Copernicus Sentinel-2' })
    m.addLayer({ id: 'ndvi', type: 'raster', source: 'ndvi' }, 'mascara')
    return () => {
      if (!mapa.current) return
      m.removeLayer('ndvi')
      m.removeSource('ndvi')
    }
  }, [pronto, cena])

  // Desenhar e ajustar contornos
  useEffect(() => {
    const m = mapa.current
    if (!pronto || !m || !desenho) return
    const cor = { fillColor: '#f2cf3a' as const, fillOpacity: 0.28, outlineColor: '#f2cf3a' as const, outlineWidth: 3 }
    const td = new TerraDraw({
      adapter: new TerraDrawMapLibreGLAdapter({ map: m as any }),
      undoRedo: { modeLevel: new TerraDrawModeUndoRedo(), sessionLevel: new TerraDrawSessionUndoRedo() },
      modes: [
        new TerraDrawPolygonMode({ pointerDistance: 24, validation: (f, { updateType }) => (updateType === 'finish' || updateType === 'commit' ? ValidateNotSelfIntersecting(f) : { valid: true }), styles: { ...cor, closingPointColor: '#ffffff', closingPointWidth: 7 } as any }),
        new TerraDrawSelectMode({ flags: { polygon: { feature: { draggable: false, coordinates: { midpoints: true, draggable: true, deletable: true } } } }, styles: { selectedPolygonColor: '#f2cf3a', selectedPolygonFillOpacity: 0.28, selectedPolygonOutlineColor: '#f2cf3a', selectedPolygonOutlineWidth: 3, selectionPointColor: '#ffffff', selectionPointWidth: 6, midPointColor: '#f2cf3a', midPointWidth: 4 } as any }),
      ],
    })
    td.start()
    m.doubleClickZoom.disable()
    const poli = () => td.getSnapshot().find((f) => f.geometry.type === 'Polygon')?.geometry as GeoJSON.Polygon | undefined
    if (desenho.modo === 'novo') td.setMode('polygon')
    else {
      const g = desenho.area.geometria, anel = (g.type === 'Polygon' ? g.coordinates[0] : g.coordinates[0][0]).map((p) => [+p[0].toFixed(9), +p[1].toFixed(9)])
      const [r] = td.addFeatures([{ type: 'Feature', properties: { mode: 'polygon' }, geometry: { type: 'Polygon', coordinates: [anel] } }] as any)
      td.setMode('select')
      if (r?.id != null) td.selectFeature(r.id)
    }
    controle.current.desfazer = () => { td.undo() }
    td.on('change', () => { const p = poli(); cb.current.aoDesenhar(p ?? null, p && p.coordinates[0].length > 3 ? areaHa(p) : 0, false) })
    td.on('finish', () => { const p = poli(); if (p) cb.current.aoDesenhar(p, areaHa(p), true) })
    return () => {
      if (!mapa.current) return
      td.stop()
      m.doubleClickZoom.enable()
    }
  }, [pronto, desenho])

  return (
    <div ref={el} className="mapa" data-visto={visto || undefined} role="region" aria-label={vitrine ? 'Talhão visto do satélite' : 'Mapa da fazenda'}>
      {semMapa && !vitrine && <p className="mapa-falhou">Este aparelho não conseguiu abrir o mapa. O restante do sistema funciona normalmente.</p>}
    </div>
  )
}
