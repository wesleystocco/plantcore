// Regras de negócio puras, usadas pelo servidor e pelo aplicativo.
import turfArea from '@turf/area'
import { deltaT, type DiaAgua } from './agua.ts'

export const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100

/** Área em hectares calculada a partir do contorno geográfico. */
export function areaHa(geo: GeoJSON.Polygon | GeoJSON.MultiPolygon): number {
  return r2(turfArea(geo) / 10_000)
}

const PAULISTA = { nome: 'paulista', ha: 2.42 },
  MINEIRO = { nome: 'mineiro', ha: 4.84 },
  GOIANO = { nome: 'goiano', ha: 4.84 }
/** O alqueire muda de tamanho conforme a região. Só os estados com medida bem definida entram, e a tela sempre mostra o valor em hectares ao lado. */
const ALQUEIRE: Record<string, { nome: string; ha: number }> = {
  SP: PAULISTA,
  PR: PAULISTA,
  MG: MINEIRO,
  ES: MINEIRO,
  RJ: MINEIRO,
  GO: GOIANO,
  DF: GOIANO,
  TO: GOIANO,
}
export function alqueires(ha: number, uf?: string | null) {
  const a = ALQUEIRE[uf ?? '']
  return a ? { ...a, v: ha / a.ha } : null
}

/** Volta completa do contorno, em metros. Serve para cerca, bordadura e caminhada de monitoramento. */
export function perimetroM(geo: GeoJSON.Polygon | GeoJSON.MultiPolygon): number {
  const R = 6_371_008.8,
    rad = Math.PI / 180
  const passo = ([x0, y0]: number[], [x1, y1]: number[]) => {
    const h = Math.sin(((y1 - y0) * rad) / 2) ** 2 + Math.cos(y0 * rad) * Math.cos(y1 * rad) * Math.sin(((x1 - x0) * rad) / 2) ** 2
    return 2 * R * Math.asin(Math.sqrt(h))
  }
  return (geo.type === 'Polygon' ? [geo.coordinates] : geo.coordinates).reduce(
    (s, p) => s + p[0].slice(1).reduce((t, c, i) => t + passo(p[0][i], c), 0),
    0,
  )
}

// ───────────── Pesagem e classificação ─────────────
export interface Pesagem {
  pesoBruto: number
  tara: number
  umidade: number
  impureza: number
}
/**
 * Desconto por classificação. Primeiro sai o excesso de impureza, depois o excesso de umidade
 * pela perda de massa na secagem: (100 − U) / (100 − padrão). Abaixo do padrão não há bônus.
 */
export function classificarCarga(p: Pesagem, umidadePadrao = 14, impurezaPadrao = 1) {
  const liquido = p.pesoBruto - p.tara
  if (liquido <= 0) throw new Error('O peso bruto precisa ser maior que a tara.')
  const fImpureza = 1 - Math.max(0, p.impureza - impurezaPadrao) / 100
  const fUmidade = p.umidade > umidadePadrao ? (100 - p.umidade) / (100 - umidadePadrao) : 1
  const final = Math.round(liquido * fImpureza * fUmidade)
  return { liquido, final, desconto: liquido - final }
}

// ───────────── Estoque ─────────────
export interface LoteSaldo {
  id: string
  saldo: number
  custoUnit: number
  validade: string | null
}
export interface Baixa {
  loteId: string | null
  quantidade: number
  custoUnit: number
}
const POUCO = 1e-6 // resto de conta com vírgula, não é produto
/**
 * Baixa pelo lote que vence primeiro. Com validades iguais, ou sem validade, segue a ordem recebida, que é a de entrada.
 * Se faltar saldo, o restante sai sem lote ao custo médio: o produto já foi aplicado no campo, então o registro não
 * pode ser recusado, e sim conferido.
 */
export function baixarLotes(lotes: LoteSaldo[], quantidade: number): Baixa[] {
  const ordem = lotes.filter(l => l.saldo > POUCO).sort((a, b) => (a.validade ?? '9999').localeCompare(b.validade ?? '9999'))
  const totalSaldo = ordem.reduce((s, l) => s + l.saldo, 0)
  const medio = totalSaldo > 0 ? ordem.reduce((s, l) => s + l.saldo * l.custoUnit, 0) / totalSaldo : (lotes.at(-1)?.custoUnit ?? 0)
  const baixas: Baixa[] = []
  let falta = quantidade
  for (const l of ordem) {
    if (falta <= POUCO) break
    const q = Math.min(l.saldo, falta)
    baixas.push({ loteId: l.id, quantidade: q, custoUnit: l.custoUnit })
    falta -= q
  }
  if (falta > POUCO) baixas.push({ loteId: null, quantidade: falta, custoUnit: medio })
  return baixas
}

export interface Necessidade {
  produtoId: string
  necessario: number
  saldo: number
  comprar: number
  faltaEm: string | null
}
/** O que as operações em aberto vão consumir, comparado ao saldo, e a data em que o estoque acaba. */
export function necessidadeInsumos(
  abertas: { data: string; areaHa: number; insumos: { produtoId: string; doseHa: number }[] }[],
  saldos: Map<string, number>,
): Necessidade[] {
  const soma = new Map<string, { total: number; faltaEm: string | null }>()
  for (const o of [...abertas].sort((a, b) => a.data.localeCompare(b.data)))
    for (const i of o.insumos) {
      const s = soma.get(i.produtoId) ?? { total: 0, faltaEm: null }
      s.total += i.doseHa * o.areaHa
      if (!s.faltaEm && s.total > (saldos.get(i.produtoId) ?? 0) + 1e-6) s.faltaEm = o.data
      soma.set(i.produtoId, s)
    }
  return [...soma].map(([produtoId, s]) => {
    const saldo = saldos.get(produtoId) ?? 0
    return { produtoId, necessario: r2(s.total), saldo, comprar: r2(Math.max(0, s.total - saldo)), faltaEm: s.faltaEm }
  })
}

// ───────────── Resultado ─────────────
export interface EntradaResultado {
  areaHa: number
  producaoKg: number
  metaScHa: number
  kgSaca: number
  preco: number
  custoDireto: number
  rateioHa: number
  colhido: boolean
}
/** Resultado de um cultivo. Enquanto não foi colhido, a receita é projetada pela meta. */
export function resultadoCultivo(e: EntradaResultado) {
  const sacas = e.colhido ? e.producaoKg / e.kgSaca : e.metaScHa * e.areaHa
  const receita = sacas * e.preco
  const custo = e.custoDireto + e.rateioHa * e.areaHa
  const margem = receita - custo
  const ha = e.areaHa || 1
  return {
    sacas: r2(sacas),
    scHa: r2(sacas / ha),
    receita: r2(receita),
    custo: r2(custo),
    margem: r2(margem),
    custoHa: r2(custo / ha),
    margemHa: r2(margem / ha),
    custoSaca: sacas > 0 ? r2(custo / sacas) : null,
    equilibrioScHa: e.preco > 0 ? r2(custo / e.preco / ha) : null,
    projetado: !e.colhido,
  }
}

// ───────────── Solo ─────────────
/** Necessidade de calcário (t/ha) por saturação de bases: NC = (V2 − V1) × CTC / PRNT. */
export function calagem(vAtual: number, vDesejado: number, ctc: number, prnt = 80): number {
  return vAtual >= vDesejado ? 0 : r2(((vDesejado - vAtual) * ctc) / prnt)
}

// ───────────── Vigor por satélite ─────────────
export interface LeituraVigor {
  areaId: string
  culturaId: string
  plantio: string
  data: string
  media: number
}
/**
 * Talhões com vigor bem abaixo dos outros de mesma cultura e plantio próximo (até 15 dias),
 * medidos na mesma passagem. Com menos de dois talhões parecidos não há comparação justa.
 */
export function vigorAbaixo(leituras: LeituraVigor[], diferenca = 0.1): (LeituraVigor & { esperado: number })[] {
  return leituras.flatMap(l => {
    const pares = leituras.filter(
      x => x !== l && x.culturaId === l.culturaId && x.data === l.data && Math.abs(diasEntre(x.plantio, l.plantio)) <= 15,
    )
    if (pares.length < 2) return []
    const esperado = r2(pares.reduce((s, x) => s + x.media, 0) / pares.length)
    return esperado - l.media >= diferenca ? [{ ...l, esperado }] : []
  })
}

// ───────────── Clima ─────────────
export interface HoraClima {
  hora: string
  temp: number
  umidade: number
  vento: number
  chuva: number
  /** Chuva prevista para as seis horas seguintes, em mm. */ chuvaDepois: number
  /** De onde o vento vem, em graus. */ rumo?: number
  /** Código do tempo da OMM. */ codigo?: number
  /** O sol já se pôs nesta hora. */ noite?: boolean
  /** Preenchida entre duas previsões de seis em seis horas. */ estimada?: boolean
}
export interface DiaClima {
  data: string
  max: number
  min: number
  chuva: number
  codigo: number
  vento: number
}
export interface Clima {
  /** Chuva e consumo por dia, de três meses atrás até o fim da previsão. Vazio quando não dá para calcular. */
  agua: DiaAgua[]
  horas: HoraClima[]
  /** Sete dias. O primeiro é hoje e conta só daqui em diante. */
  dias: DiaClima[]
}
export type Condicao = 'boa' | 'atencao' | 'ruim'
/** Condição para pulverizar: vento 3–10 km/h, até 30 °C, umidade acima de 55 % com Delta T de 2 ou mais e sem chuva na hora nem nas seis seguintes. */
export function condicaoPulverizar(h: HoraClima): { condicao: Condicao; motivo: string } {
  if (h.chuva > 0.1) return { condicao: 'ruim', motivo: 'chuva' }
  if (h.vento > 15) return { condicao: 'ruim', motivo: 'vento forte' }
  if (h.temp > 34 || h.umidade < 45) return { condicao: 'ruim', motivo: 'ar quente e seco' }
  if (h.chuvaDepois >= 5) return { condicao: 'ruim', motivo: 'chuva em até 6 horas' }
  if (h.vento < 3) return { condicao: 'atencao', motivo: 'vento parado, risco de inversão' }
  if (h.vento > 10) return { condicao: 'atencao', motivo: 'vento no limite' }
  if (h.temp > 30 || h.umidade < 55) return { condicao: 'atencao', motivo: 'evaporação alta' }
  if (deltaT(h.temp, h.umidade) < 2) return { condicao: 'atencao', motivo: 'ar úmido demais, a gota demora a secar' }
  if (h.chuvaDepois >= 1) return { condicao: 'atencao', motivo: 'pode chover em até 6 horas' }
  return { condicao: 'boa', motivo: 'dentro do recomendado' }
}

// ───────────── Máquinas ─────────────
export function revisao(horimetro: number, ultima: number, intervalo: number) {
  const faltam = Math.round(ultima + intervalo - horimetro)
  return { faltam, estado: faltam <= 0 ? 'vencida' : faltam <= intervalo * 0.15 ? 'proxima' : 'em_dia' } as const
}

// ───────────── Datas ─────────────
/** Fuso usado para transformar um horário em dia. Cobre a maior parte da produção de grãos do país. */
export const FUSO = 'America/Sao_Paulo'
export const hojeISO = (d = new Date()) => {
  const l = new Date(d.getTime() - d.getTimezoneOffset() * 60_000)
  return l.toISOString().slice(0, 10)
}
/** O dia de hoje no Brasil. No servidor, use este: as hospedagens contam o tempo em outro fuso, onde à noite já é amanhã. */
export const hojeNoBrasil = (d = new Date()) => new Intl.DateTimeFormat('sv-SE', { timeZone: FUSO }).format(d)
export const somarDias = (d: string, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10)
export const diasEntre = (a: string, b: string) => Math.round((Date.parse(b) - Date.parse(a)) / 86_400_000)

// ───────────── Permissões ─────────────
export const PAPEIS = ['proprietario', 'gerente', 'agronomo', 'almoxarife', 'operador', 'financeiro'] as const
export type Papel = (typeof PAPEIS)[number]
export type Acao =
  'areas' | 'planejar' | 'operar' | 'executar' | 'monitorar' | 'estoque' | 'maquinas' | 'colheita' | 'financeiro' | 'documentos' | 'equipe'
const REGRAS: Record<Papel, readonly Acao[]> = {
  proprietario: [
    'areas',
    'planejar',
    'operar',
    'executar',
    'monitorar',
    'estoque',
    'maquinas',
    'colheita',
    'financeiro',
    'documentos',
    'equipe',
  ],
  gerente: ['areas', 'planejar', 'operar', 'executar', 'monitorar', 'estoque', 'maquinas', 'colheita', 'financeiro', 'documentos'],
  agronomo: ['areas', 'planejar', 'operar', 'monitorar', 'documentos'],
  almoxarife: ['estoque', 'monitorar'],
  operador: ['executar', 'monitorar'],
  financeiro: ['financeiro', 'documentos'],
}
export const pode = (papel: Papel, acao: Acao) => REGRAS[papel].includes(acao)
export const veValores = (papel: Papel) => pode(papel, 'financeiro')
