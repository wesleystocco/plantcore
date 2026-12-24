import { hojeISO } from '../../shared/regras.ts'
const f = (min: number, max: number) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: min, maximumFractionDigits: max })
const f0 = f(0, 0), f1 = f(0, 1), f2 = f(2, 2)
export const n0 = (v: number) => f0.format(v)
export const n1 = (v: number) => f1.format(v)
export const reais = (v: number | null | undefined, casas = 0) => v == null ? 'sem acesso' : `${v < 0 ? '−' : ''}R$ ${(casas ? f2 : f0).format(Math.abs(v))}`
/** Valores grandes por extenso curto: R$ 1,2 mi. */
export const reaisCurto = (v: number) => { const a = Math.abs(v), s = v < 0 ? '−' : ''; return a >= 1e6 ? `${s}R$ ${f(1, 2).format(a / 1e6)} mi` : a >= 1e4 ? `${s}R$ ${f0.format(a / 1e3)} mil` : `${s}R$ ${f0.format(a)}` }
export const qtd = (v: number, un: string) => un === 'kg' && Math.abs(v) >= 10_000 ? `${f1.format(v / 1000)} t` : `${f1.format(v)} ${un}`
const local = (d: string) => new Date(d.length === 10 ? `${d}T12:00:00` : d)
const dCurta = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' }), dLonga = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' }), dSem = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' }), dMes = new Intl.DateTimeFormat('pt-BR', { month: 'short' })
const limpar = (s: string) => s.replace(/\./g, '').replace(/ de /g, ' ')
export const data = (d: string) => limpar(dCurta.format(local(d)))
export const dataAno = (d: string) => limpar(dLonga.format(local(d)))
export const semana = (d: string) => limpar(dSem.format(local(d)))
/** Hectares: com uma casa em área pequena, sem casas em área grande. */
export const ha = (v: number) => (v < 100 ? n1(v) : n0(v))
export const mes = (d: string) => limpar(dMes.format(local(d)))
export function quando(d: string) {
  const n = Math.round((Date.parse(d.slice(0, 10)) - Date.parse(hojeISO())) / 86_400_000)
  return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : n === -1 ? 'ontem' : n < 0 ? `há ${-n} dias` : n < 15 ? `em ${n} dias` : data(d)
}
/** Aceita 1.234,5 e 1234.5 como o usuário digitar. */
export function lerNumero(s: string): number | null {
  const t = s.trim().replace(/\s|R\$/g, ''); if (!t) return null
  const v = Number(t.includes(',') ? t.replace(/\./g, '').replace(',', '.') : /^\d{1,3}(\.\d{3})+$/.test(t) ? t.replace(/\./g, '') : t)
  return Number.isFinite(v) ? v : NaN
}
export const plural = (n: number, um: string, varios: string) => `${n0(n)} ${n === 1 ? um : varios}`
