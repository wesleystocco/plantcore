import { describe, expect, it } from 'vitest'
import { lerCoordenada } from '../shared/coordenada.ts'

const perto = (t: string, lat: number, lng: number) => {
  const c = lerCoordenada(t)
  expect(c, t).not.toBeNull()
  expect(c!.lat).toBeCloseTo(lat, 3)
  expect(c!.lng).toBeCloseTo(lng, 3)
}
describe('coordenadas', () => {
  it('lê o que vem do Google Maps, do GPS e da matrícula', () => {
    perto('-28.63811, -53.60822', -28.638, -53.608)
    perto(' -28.63811 -53.60822 ', -28.638, -53.608)
    perto('-28,63811; -53,60822', -28.638, -53.608)
    perto('28°38\'12"S 53°36\'30"W', -28.6367, -53.6083)
    perto('53°36\'30,5" O, 28°38\'12" S', -28.6367, -53.6085)
    perto('28.63811, 53.60822', -28.638, -53.608)
    perto('+28.63811, +53.60822', 28.638, 53.608)
  })
  it('não confunde nome de lugar nem número solto com coordenada', () => {
    for (const t of ['Cruz Alta', '-28.6', '120.5, 20.1', 'Rua 15, 200', '28°38\'S 27°10\'S', '']) expect(lerCoordenada(t), t).toBeNull()
  })
})
