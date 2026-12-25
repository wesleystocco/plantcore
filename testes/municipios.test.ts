import { beforeAll, describe, expect, it } from 'vitest'
import { buscarMunicipio, municipios } from '../server/municipios.ts'
import { montar, type Pessoa } from './apoio.ts'

const nomes = (q: string) => buscarMunicipio(q).map(l => `${l.nome}, ${l.uf}`)

it('a lista tem os 5.571 municípios, nos 27 estados e dentro do Brasil', () => {
  const l = municipios()
  expect(l).toHaveLength(5571)
  expect(new Set(l.map(m => m.uf)).size).toBe(27)
  for (const m of l) expect(m.lat > -33.8 && m.lat < 5.3 && m.lng > -74 && m.lng < -32, `${m.nome} ${m.lat} ${m.lng}`).toBe(true)
})
it('acha sem acento, sem hífen, sem apóstrofo e com o nome pela metade', () => {
  expect(nomes('nao me toque')).toEqual(['Não-Me-Toque, RS'])
  expect(nomes('LUIS EDU')[0]).toBe('Luís Eduardo Magalhães, BA')
  expect(nomes('santa barbara d oeste')).toEqual(["Santa Bárbara d'Oeste, SP"])
  expect(nomes('magalhaes')).toContain('Luís Eduardo Magalhães, BA')
})
it('o nome igual vem antes de cidades maiores que só começam assim', () => {
  const l = nomes('bom jesus')
  expect(l.slice(0, 5).every(n => n.startsWith('Bom Jesus, '))).toBe(true)
  expect(l[5]).toBe('Bom Jesus da Lapa, BA')
})
it('com o estado junto, mostra só o município certo', () => {
  expect(nomes('Bom Jesus, PI')).toEqual(['Bom Jesus, PI'])
  expect(nomes('cruz alta - rs')).toEqual(['Cruz Alta, RS'])
})
it('o que não existe não devolve nada', () => expect(nomes('xyzxyz')).toEqual([]))

describe('pelo servidor', () => {
  let ana: Pessoa
  beforeAll(async () => {
    ana = await (await montar()).comConta('ana@teste.test')
  }, 60_000)
  it('a busca do mapa recebe o nome, o estado e onde fica', async () => {
    const { d } = await ana.pedir('GET', '/lugar?q=cruz%20alta')
    expect(d[0]).toEqual({ nome: 'Cruz Alta', uf: 'RS', lat: -28.639, lng: -53.606 })
    expect((await ana.pedir('GET', '/lugar?q=cr')).d).toEqual([])
  })
})
