// Contas sobre a previsão do tempo, sempre daqui para a frente e no relógio do aparelho.
import { type Clima, condicaoPulverizar, hojeISO, type HoraClima } from '../../shared/regras.ts'
import { quando } from './formato.ts'

const horaAgora = () => {
  const d = new Date()
  return new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 13)
}
const passou = (h: HoraClima) => h.hora.slice(0, 13) < horaAgora()

/** Sem sinal, o aparelho usa a última previsão guardada: o que já passou sai dela, e a que venceu não aparece. */
export function daquiEmDiante(c: Clima): Clima | undefined {
  const horas = c.horas.filter(h => !passou(h)),
    dias = c.dias.filter(d => d.data >= hojeISO())
  return horas.length && dias.length ? { ...c, horas, dias } : undefined
}
export function proximas(c: Clima, n: number) {
  const i = Math.max(
    0,
    c.horas.findIndex(h => !passou(h)),
  )
  return c.horas.slice(i, i + n)
}
/** Mínima, máxima e chuva das próximas 24 horas. O dia de hoje já passou em parte, então o que ajuda é daqui para a frente. */
export function umDia(c: Clima) {
  const hs = proximas(c, 24),
    temps = hs.map(h => h.temp)
  return { min: Math.min(...temps), max: Math.max(...temps), chuva: hs.reduce((s, h) => s + h.chuva, 0) }
}

/** Maior sequência de horas boas para pulverizar, com pelo menos duas horas. */
function janela(hs: HoraClima[]) {
  let m: HoraClima[] = [],
    a: HoraClima[] = []
  for (const h of hs) {
    if (condicaoPulverizar(h).condicao === 'boa') {
      a.push(h)
      if (a.length > m.length) m = [...a]
    } else a = []
  }
  if (m.length < 2) return null
  return { dia: m[0].hora, horario: `das ${Number(m[0].hora.slice(11, 13))}h às ${(Number(m.at(-1)!.hora.slice(11, 13)) + 1) % 24}h` }
}
export function melhorJanela(hs: HoraClima[]) {
  const j = janela(hs)
  return j && `${quando(j.dia)}, ${j.horario}`
}
const lista = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(', ')} e ${l.at(-1)}` : l[0])
/** Melhor horário para pulverizar em um dia da previsão. Fora dos sete dias previstos, não diz nada. */
export function janelaDoDia(c: Clima, dia: string): { bom: boolean; texto: string; curto: string } | null {
  const hs = c.horas.filter(h => h.hora.startsWith(dia) && !passou(h))
  if (!hs.length) return null
  const j = janela(hs),
    soltas = hs.filter(h => condicaoPulverizar(h).condicao === 'boa').map(h => `${Number(h.hora.slice(11, 13))}h`)
  if (j) return { bom: true, texto: `melhor ${j.horario}`, curto: j.horario }
  // Uma hora boa sozinha é pouco para o serviço, mas quem olha a grade vê o verde: diz qual é.
  return soltas.length
    ? { bom: false, texto: `condição boa só às ${lista(soltas)}`, curto: `só às ${lista(soltas)}` }
    : { bom: false, texto: 'sem horário bom para pulverizar', curto: 'nenhum' }
}
