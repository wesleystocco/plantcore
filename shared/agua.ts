// Água no solo, talhão por talhão, sem sensor: balanço diário entre a chuva e o que a lavoura consome.
// Consumo pelo método da FAO (evapotranspiração de referência × coeficiente da cultura) e reserva pelo tipo de solo
// usado no zoneamento agrícola brasileiro: 35, 55 e 75 mm para solo arenoso, médio e argiloso.
import { diasEntre } from './regras.ts'

export interface DiaAgua {
  data: string
  chuva: number
  et0: number
}
/** Abaixo da metade da reserva a planta começa a sentir falta de água. */
export const LIMITE_AGUA = 0.5
const KC_PLENO: [RegExp, number][] = [
  [/milho|sorgo/i, 1.2],
  [/arroz/i, 1.2],
  [/feij/i, 1.15],
  [/trigo|aveia|cevada|canola/i, 1.1],
  [/caf|laranj|citr/i, 0.95],
  [/past|capim/i, 1],
]

export const reservaDoSolo = (argila: number | null | undefined) => (argila == null || argila >= 35 ? 75 : argila >= 15 ? 55 : 35)

/** Coeficiente da cultura pela parte do ciclo já percorrida, de 0 a 1. */
export function kc(p: number, cultura = '') {
  const pleno = KC_PLENO.find(([r]) => r.test(cultura))?.[1] ?? 1.15
  return p < 0.15
    ? 0.4
    : p < 0.45
      ? 0.4 + ((p - 0.15) / 0.3) * (pleno - 0.4)
      : p < 0.8
        ? pleno
        : Math.max(0.5, pleno - ((p - 0.8) / 0.2) * (pleno - 0.5))
}

export interface AguaTalhao {
  /** Parte da reserva que está cheia hoje, de 0 a 1. */
  hoje: number
  /** Milímetros guardados e quanto cabe na profundidade das raízes. */
  mm: number
  cabe: number
  /** Consumo previsto para hoje, em mm. */
  consumo: number
  previsao: { data: string; p: number; chuva: number }[]
  /** Primeiro dia da previsão em que a reserva fica abaixo do limite. */
  seca: string | null
  /** Lâmina que enche a reserva, em mm. */
  lamina: number
}

/**
 * Acompanha a reserva do plantio até o fim da previsão. `medida` traz a chuva do pluviômetro por dia;
 * sem leituras na fazenda, vale a chuva estimada pelo serviço de clima.
 */
export function aguaNoSolo({
  dias,
  hoje,
  plantio,
  colheita,
  argila,
  cultura,
  medida,
}: {
  dias: DiaAgua[]
  hoje: string
  plantio: string
  colheita: string
  argila?: number | null
  cultura?: string
  medida?: Map<string, number> | null
}): AguaTalhao | null {
  const total = Math.max(30, diasEntre(plantio, colheita)),
    cheia = reservaDoSolo(argila),
    uteis = dias.filter(d => d.data >= plantio)
  if (!uteis.some(d => d.data === hoje)) return null
  // As raízes crescem até a metade do ciclo; a água que elas alcançam cresce junto.
  const alcance = (p: number) => cheia * Math.min(1, 0.35 + (p / 0.5) * 0.65)
  let agua = alcance(0) * 0.7,
    antes = alcance(0),
    r: AguaTalhao | null = null
  const previsao: AguaTalhao['previsao'] = []
  for (const d of uteis) {
    const p = Math.min(1, diasEntre(plantio, d.data) / total),
      cabe = alcance(p),
      pede = d.et0 * kc(p, cultura)
    // A camada nova que as raízes alcançam vem com a umidade que já estava lá embaixo.
    agua += (cabe - antes) * 0.7
    antes = cabe
    const chuva = d.data <= hoje && medida ? (medida.get(d.data) ?? 0) : d.chuva
    const aperto = Math.min(1, agua / (cabe * LIMITE_AGUA))
    agua = Math.max(0, Math.min(cabe, agua + chuva - pede * aperto))
    if (d.data === hoje)
      r = { hoje: agua / cabe, mm: agua, cabe, consumo: pede, previsao, seca: agua / cabe < LIMITE_AGUA ? hoje : null, lamina: cabe - agua }
    else if (d.data > hoje) previsao.push({ data: d.data, p: agua / cabe, chuva })
  }
  if (r && !r.seca) r.seca = previsao.find(x => x.p < LIMITE_AGUA)?.data ?? null
  return r
}

/** Em quantos dias a reserva acaba de ficar confortável, se não chover. */
export function diasDeReserva(a: AguaTalhao) {
  const sobra = a.mm - a.cabe * LIMITE_AGUA
  return sobra <= 0 || a.consumo <= 0 ? 0 : Math.floor(sobra / a.consumo)
}

/** Diferença entre o ar e o ar úmido (Delta T), usada para saber se a gota evapora antes de chegar na folha. Ideal de 2 a 8. */
export function deltaT(temp: number, umidade: number) {
  const u = Math.max(5, Math.min(99, umidade))
  const umido =
    temp * Math.atan(0.151977 * Math.sqrt(u + 8.313659)) +
    Math.atan(temp + u) -
    Math.atan(u - 1.676331) +
    0.00391838 * u ** 1.5 * Math.atan(0.023101 * u) -
    4.686035
  return Math.max(0, temp - umido)
}
