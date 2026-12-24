// Enquadramento com o mapa inclinado. O cálculo pronto do MapLibre supõe o mapa visto de cima.
type Ponto = [number, number]
export interface Quadro {
  w: number
  h: number
  /** Espaço ocupado pelos painéis em volta do mapa. */ margem: { left: number; right: number; top: number; bottom: number }
  pitch: number
  bearing: number
  maxZoom: number
}
const RAD = Math.PI / 180
/** Longitude e latitude na projeção do mapa, de 0 a 1. */
const mundo = ([lng, lat]: Ponto): Ponto => [(lng + 180) / 360, (1 - Math.log(Math.tan(Math.PI / 4 + (lat * RAD) / 2)) / Math.PI) / 2]
const terra = ([x, y]: Ponto): Ponto => [x * 360 - 180, (2 * Math.atan(Math.exp(Math.PI * (1 - 2 * y))) - Math.PI / 2) / RAD]

/** Onde cada ponto cai na tela, em pixels a partir do centro dela. */
export function projetar(pontos: Ponto[], centro: Ponto, zoom: number, q: Pick<Quadro, 'h' | 'pitch' | 'bearing'>): Ponto[] {
  // Com o campo de visão padrão do MapLibre, a câmera fica a uma vez e meia a altura da tela do centro do mapa.
  const escala = 512 * 2 ** zoom,
    dist = 1.5 * q.h,
    [cx, cy] = mundo(centro)
  const cb = Math.cos(q.bearing * RAD),
    sb = Math.sin(q.bearing * RAD),
    cp = Math.cos(q.pitch * RAD),
    sp = Math.sin(q.pitch * RAD)
  return pontos.map(p => {
    const [x, y] = mundo(p),
      dx = (x - cx) * escala,
      dy = (y - cy) * escala,
      u = dx * cb + dy * sb,
      v = dy * cb - dx * sb
    // Atrás da câmera não existe tela. O valor alto só faz a busca recusar esse zoom.
    const perto = dist - v * sp,
      k = perto > dist * 0.05 ? dist / perto : 20
    return [u * k, v * cp * k]
  })
}

/** Centro e zoom que encaixam todos os pontos no espaço livre da tela, no meio dele. */
export function encaixar(pontos: Ponto[], q: Quadro): { center: Ponto; zoom: number } {
  const larg = Math.max(60, q.w - q.margem.left - q.margem.right),
    alt = Math.max(60, q.h - q.margem.top - q.margem.bottom),
    ox = (q.margem.left - q.margem.right) / 2,
    oy = (q.margem.top - q.margem.bottom) / 2
  const cb = Math.cos(q.bearing * RAD),
    sb = Math.sin(q.bearing * RAD),
    cp = Math.cos(q.pitch * RAD),
    sp = Math.sin(q.pitch * RAD),
    dist = 1.5 * q.h
  /** Ponto do chão que aparece em um lugar da tela. */
  const chao = (x: number, y: number) => {
    const v = (y * dist) / Math.max(cp * dist + y * sp, dist * 0.02)
    return [(x * (dist - v * sp)) / dist, v]
  }
  const [ou, ov] = chao(ox, oy)
  const caixa = (ps: Ponto[]) => {
    let x0 = Infinity,
      y0 = Infinity,
      x1 = -Infinity,
      y1 = -Infinity
    for (const [x, y] of ps) {
      if (x < x0) x0 = x
      if (x > x1) x1 = x
      if (y < y0) y0 = y
      if (y > y1) y1 = y
    }
    return { x0, y0, x1, y1 }
  }
  const b = caixa(pontos),
    meio: Ponto = [(b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2]
  const tentar = (zoom: number) => {
    const escala = 512 * 2 ** zoom
    let c = meio,
      r = caixa(projetar(pontos, c, zoom, q))
    // Leva o meio do desenho para o meio do espaço livre. A perspectiva muda a cada passo, então repete até assentar.
    for (let i = 0; i < 40; i++) {
      const [u, v] = chao((r.x0 + r.x1) / 2, (r.y0 + r.y1) / 2),
        du = u - ou,
        dv = v - ov,
        [x, y] = mundo(c)
      if (Math.abs(du) + Math.abs(dv) < 0.4) break
      c = terra([x + (du * cb - dv * sb) / escala, y + (du * sb + dv * cb) / escala])
      r = caixa(projetar(pontos, c, zoom, q))
    }
    return { c, cabe: r.x0 >= ox - larg / 2 - 1 && r.x1 <= ox + larg / 2 + 1 && r.y0 >= oy - alt / 2 - 1 && r.y1 <= oy + alt / 2 + 1 }
  }
  let de = 1,
    ate = q.maxZoom
  if (tentar(ate).cabe) de = ate
  else
    for (let i = 0; i < 20; i++) {
      const z = (de + ate) / 2
      if (tentar(z).cabe) de = z
      else ate = z
    }
  return { center: tentar(de).c, zoom: de }
}
