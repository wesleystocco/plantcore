// O que as telas fazem com a previsão: contam daqui para a frente, no relógio do aparelho.
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { Clima, HoraClima } from '../shared/regras.ts'
import { daquiEmDiante, janelaDoDia, melhorJanela, proximas, umDia } from '../web/src/previsao.ts'

const hora = (dia: number, h: number, muda: Partial<HoraClima> = {}): HoraClima => ({
  hora: `2026-12-${dia}T${String(h).padStart(2, '0')}:00`,
  temp: 24,
  umidade: 70,
  vento: 7,
  chuva: 0,
  chuvaDepois: 0,
  ...muda,
})
/** Três dias a partir do dia 24, hora a hora. */
const previsao = (muda: (dia: number, h: number) => Partial<HoraClima> = () => ({})): Clima => ({
  agua: [],
  horas: [24, 25, 26].flatMap(d => Array.from({ length: 24 }, (_, h) => hora(d, h, muda(d, h)))),
  dias: [24, 25, 26].map(d => ({ data: `2026-12-${d}`, max: 30, min: 20, chuva: 0, codigo: 2, vento: 12 })),
})
const as = (dia: number, h: number, min = 0) => vi.setSystemTime(new Date(2026, 11, dia, h, min))

beforeEach(() => void vi.useFakeTimers({ toFake: ['Date'] }))
afterEach(() => void vi.useRealTimers())

it('sem sinal, a previsão guardada ontem começa na hora de agora', () => {
  as(25, 9, 40)
  const c = daquiEmDiante(previsao())!
  expect(c.dias.map(d => d.data)).toEqual(['2026-12-25', '2026-12-26'])
  expect(c.horas[0].hora).toBe('2026-12-25T09:00')
})
it('previsão que já passou inteira não aparece', () => {
  as(27, 0)
  expect(daquiEmDiante(previsao())).toBeUndefined()
})
it('com a tela aberta, as próximas horas acompanham o relógio', () => {
  as(24, 8)
  const c = daquiEmDiante(previsao())!
  as(24, 10, 5)
  expect(proximas(c, 2).map(h => h.hora.slice(11))).toEqual(['10:00', '11:00'])
})
it('resume as próximas 24 horas: mínima, máxima e chuva', () => {
  as(24, 15)
  const c = previsao((d, h) =>
    d === 25 && h === 5
      ? { temp: 18 }
      : d === 25 && h === 14
        ? { temp: 33, chuva: 2.5 }
        : d === 25 && h === 15
          ? { temp: 40, chuva: 9 }
          : {},
  )
  expect(umDia(c)).toEqual({ min: 18, max: 33, chuva: 2.5 })
})
it('acha a maior sequência boa para pulverizar e o melhor horário de cada dia', () => {
  as(24, 6)
  const c = previsao((d, h) => (d === 24 && h >= 7 && h < 10 ? {} : d === 25 && h === 8 ? {} : { vento: 20 }))
  expect(melhorJanela(proximas(c, 48))).toBe('hoje, das 7h às 10h')
  expect(janelaDoDia(c, '2026-12-24')).toEqual({ bom: true, texto: 'melhor das 7h às 10h', curto: 'das 7h às 10h' })
  expect(janelaDoDia(c, '2026-12-25')).toMatchObject({ bom: false, curto: 'só às 8h' })
  expect(janelaDoDia(c, '2026-12-26')).toMatchObject({ bom: false, curto: 'nenhum' })
  expect(janelaDoDia(c, '2027-01-10')).toBeNull()
})
