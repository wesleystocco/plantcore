// Contornos da fazenda de demonstração, traçados sobre a imagem de satélite.
// Coordenadas em pixels de um mosaico z15 (canto superior esquerdo = tile 11520/19116).
type Ponto = [number, number]
export interface AreaDemo { nome: string; tipo: 'talhao' | 'preservacao' | 'agua' | 'instalacao'; posse: 'propria' | 'arrendada'; px: Ponto[] }

export const AREAS_DEMO: AreaDemo[] = [
  { nome: 'Cabeceira', tipo: 'talhao', posse: 'propria', px: [[325,250],[355,310],[381,385],[377,505],[397,525],[378,553],[354,550],[340,490],[325,478],[300,490],[283,502],[290,560],[258,603],[232,598],[214,545],[168,425]] },
  { nome: 'Poente', tipo: 'talhao', posse: 'propria', px: [[180,190],[325,184],[323,244],[163,422],[210,548],[228,603],[258,625],[214,650],[190,738],[176,735],[155,690],[62,672],[56,630],[80,585],[76,532],[38,505],[34,400],[28,330],[62,278],[98,215]] },
  { nome: 'Estirão', tipo: 'talhao', posse: 'propria', px: [[336,8],[366,18],[386,60],[396,125],[438,190],[455,262],[512,342],[548,392],[526,470],[584,490],[590,572],[522,583],[480,535],[440,522],[390,512],[386,385],[330,245],[332,120],[353,95]] },
  { nome: 'Figueira', tipo: 'talhao', posse: 'propria', px: [[425,556],[470,562],[512,604],[604,592],[580,665],[598,690],[590,748],[556,788],[552,832],[515,832],[478,828],[420,838],[330,745],[346,716],[346,680],[378,650],[412,600]] },
  { nome: 'Açude', tipo: 'talhao', posse: 'propria', px: [[70,722],[120,696],[155,716],[166,772],[206,772],[214,692],[288,686],[290,735],[273,748],[280,818],[255,835],[262,890],[270,962],[190,998],[102,970],[76,890],[66,850],[76,790]] },
  { nome: 'Lagoão', tipo: 'talhao', posse: 'arrendada', px: [[396,902],[468,992],[410,1118],[350,1130],[322,1190],[265,1213],[225,1290],[148,1270],[130,1292],[62,1225],[100,1190],[165,1062],[180,1018],[218,985],[325,980]] },
  { nome: 'Cruzeiro', tipo: 'talhao', posse: 'arrendada', px: [[402,890],[420,850],[500,852],[525,880],[568,906],[598,962],[600,992],[634,1028],[600,1040],[560,1082],[500,1118],[416,1118],[474,990]] },
  { nome: 'Rincão', tipo: 'talhao', posse: 'arrendada', px: [[618,820],[640,835],[668,868],[660,890],[685,912],[728,892],[735,962],[700,985],[690,1012],[640,1026],[605,988],[603,960],[575,902],[580,860]] },
  { nome: 'Divisa', tipo: 'talhao', posse: 'arrendada', px: [[585,1108],[640,1130],[690,1160],[688,1200],[690,1250],[745,1285],[735,1330],[700,1362],[640,1360],[602,1310],[562,1262],[520,1220],[502,1160]] },
  { nome: 'Coxilha', tipo: 'talhao', posse: 'propria', px: [[606,150],[614,225],[640,248],[690,240],[712,178],[748,172],[778,235],[818,305],[745,340],[705,385],[690,440],[652,520],[640,560],[625,520],[592,440],[600,390],[588,300],[565,300],[582,240],[590,180]] },
  { nome: 'Reserva do Mato Alto', tipo: 'preservacao', posse: 'propria', px: [[350,1155],[440,1140],[498,1126],[498,1160],[535,1248],[470,1250],[455,1365],[395,1368],[340,1342],[232,1312],[232,1290],[270,1217],[328,1192]] },
  { nome: 'Capão do Açude', tipo: 'preservacao', posse: 'propria', px: [[322,884],[358,862],[395,890],[325,975],[290,975],[274,950],[268,890]] },
  { nome: 'Açude grande', tipo: 'agua', posse: 'propria', px: [[285,746],[314,746],[314,795],[304,826],[291,815]] },
  { nome: 'Sede e galpões', tipo: 'instalacao', posse: 'propria', px: [[560,1385],[650,1385],[640,1440],[570,1440]] },
]

const mundo = 256 * 2 ** 15
export function pxParaLngLat([x, y]: Ponto): Ponto {
  const X = 11520 * 256 + x, Y = 19116 * 256 + y
  const lng = (X / mundo) * 360 - 180
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * Y) / mundo))) * 180) / Math.PI
  return [+lng.toFixed(6), +lat.toFixed(6)]
}
export function poligonoDemo(a: AreaDemo): GeoJSON.Polygon {
  const anel = a.px.map(pxParaLngLat)
  return { type: 'Polygon', coordinates: [[...anel, anel[0]]] }
}
