// O pequeno produtor mede em metades de hectare e em mililitros: a tela não pode arredondar isso.
import { expect, it } from 'vitest'
import { digitado, fino, ha, iniciais, lerNumero, qtd } from '../web/src/formato.ts'

it('quanto menor o número, mais casas ele mostra', () => {
  expect([0.25, 0.125, 0.05, 1.15, 2.4731, 89.44, 1250.26].map(fino)).toEqual(['0,25', '0,125', '0,05', '1,15', '2,47', '89,4', '1.250,3'])
  expect(ha(0.53)).toBe('0,53')
  expect(ha(884.2)).toBe('884')
  expect(qtd(0.125, 'L')).toBe('0,125 L')
  expect(qtd(15_700, 'kg')).toBe('15,7 t')
})
it('a quantidade sugerida ao concluir volta igual quando a pessoa só confirma', () => {
  // 0,25 L/ha em meio hectare: antes virava 0,1 L no estoque.
  expect(lerNumero(digitado(0.25 * 0.5))).toBe(0.125)
  expect(lerNumero(digitado(0.05 * 0.6))).toBeCloseTo(0.03, 6)
  expect(digitado(1250.26)).toBe('1250,3')
})
it('identifica a pessoa por duas letras, sem contar o "da"', () => {
  expect(['Helena Bortolini', 'João da Silva', 'maria', 'Ana Paula de Souza Lima', ' '].map(iniciais)).toEqual(['HB', 'JS', 'M', 'AL', ''])
})
