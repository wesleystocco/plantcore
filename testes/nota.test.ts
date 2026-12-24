// A nota do fornecedor entra certa no estoque e só uma vez; os documentos ficam com quem pode ver.
import { readFileSync } from 'node:fs'
import { beforeAll, describe, expect, it } from 'vitest'
import { casarProduto, converter, lerNfe } from '../shared/nfe.ts'
import { montar, type Pessoa, SENHA } from './apoio.ts'

const XML = readFileSync(new URL('./nota-exemplo.xml', import.meta.url), 'utf8')
describe('leitura da NF-e', () => {
  const n = lerNfe(XML)
  it('lê cabeçalho e parcelas', () => {
    expect(n).toMatchObject({ numero: '4521', fornecedor: 'Revenda Exemplo', emitida: '2026-12-18', valor: 63680 })
    expect(n.chave).toHaveLength(44)
    expect(n.parcelas).toEqual([
      { vencimento: '2027-01-18', valor: 31840 },
      { vencimento: '2027-04-30', valor: 31840 },
    ])
  })
  it('converte embalagem em litros e separa os lotes, com o desconto no custo', () => {
    const g = n.itens.filter(i => i.descricao.startsWith('GLIFOSATO'))
    expect(g).toMatchObject([
      { lote: 'GL2611', validade: '2029-06-01', quantidade: 600, unidade: 'L', categoria: 'Herbicidas' },
      { lote: 'GL2612', quantidade: 400 },
    ])
    expect(g[0].custo + g[1].custo).toBeCloseTo(21000)
  })
  it('soma o frete e não confunde concentração com embalagem', () => {
    expect(n.itens.find(i => i.descricao.startsWith('UREIA'))).toMatchObject({
      quantidade: 12,
      unidade: 't',
      custo: 35400,
      categoria: 'Fertilizantes',
    })
    expect(n.itens.find(i => i.descricao.startsWith('PICOX'))).toMatchObject({
      descricao: 'PICOXISTROBINA & CIPROCONAZOL 280 G/L 5 L',
      quantidade: 40,
      unidade: 'L',
      categoria: 'Fungicidas',
    })
  })
  it('casa com o produto já cadastrado e converte a unidade', () => {
    const ps = [
      { nome: 'Glifosato 480', principioAtivo: 'Glifosato' },
      { nome: 'Ureia 46%', principioAtivo: 'Nitrogênio' },
      { nome: 'Óleo mineral', principioAtivo: null },
    ]
    expect(casarProduto('GLIFOSATO 480 SL BB 20L', ps)?.nome).toBe('Glifosato 480')
    expect(casarProduto('URÉIA 46% BIG BAG 1000KG', ps)?.nome).toBe('Ureia 46%')
    expect(casarProduto('PICOXISTROBINA 5 L', ps)).toBeUndefined()
    expect([converter(12, 't', 'kg'), converter(500, 'kg', 't'), converter(2, 'sc', 'kg')]).toEqual([12000, 0.5, null])
  })
  it('recusa outro arquivo', () => expect(() => lerNfe('<kml><Document/></kml>')).toThrow('não é uma nota fiscal'))
})

describe('entrada pela nota e documentos', () => {
  let ana: Pessoa, bia: Pessoa, op: Pessoa, ureia: string, T: Awaited<ReturnType<typeof montar>>
  const PDF = `data:application/pdf;base64,${Buffer.from('%PDF-1.4\n% teste').toString('base64')}`
  beforeAll(async () => {
    T = await montar()
    ;[ana, bia] = [await T.comConta('ana@teste.test'), await T.comConta('bia@teste.test')]
    ureia = (await ana.feito('produto', { nome: 'Ureia 46%', categoria: 'Fertilizantes', unidade: 'kg', estoqueMinimo: 0 })).id
    await ana.feito('pessoa', { nome: 'Op', email: 'op@teste.test', papel: 'operador', custoHora: 30, senha: SENHA })
    op = T.pessoa('op@teste.test')
    await op.pedir('POST', '/entrar', { email: op.email, senha: SENHA })
  }, 60_000)
  it('cria o que falta, soma o estoque, lança as parcelas e não repete a nota', async () => {
    const n = lerNfe(XML),
      novo = { nome: 'Glifosato 480 SL', categoria: 'Herbicidas', unidade: 'L' }
    const itens = [
      ...n.itens
        .filter(i => i.unidade === 'L' && i.lote?.startsWith('GL'))
        .map(i => ({ novo, quantidade: i.quantidade, custoUnit: i.custo / i.quantidade, codigo: i.lote, validade: i.validade })),
      { produtoId: ureia, quantidade: 12000, custoUnit: 2.95, codigo: 'Sem lote' },
    ]
    const corpo = {
      chave: n.chave,
      numero: n.numero,
      fornecedor: n.fornecedor,
      documento: n.documento,
      emitida: n.emitida,
      valor: n.valor,
      local: 'Depósito',
      itens,
      parcelas: n.parcelas,
    }
    expect((await ana.feito('nota', corpo)).novos).toBe(1)
    expect((await ana.acao('nota', corpo)).status).toBe(409)
    const r = await ana.retrato()
    expect(r.produtos.map((p: any) => [p.nome, p.saldo])).toEqual([
      ['Glifosato 480 SL', 1000],
      ['Ureia 46%', 12000],
    ])
    expect(r.lotes).toHaveLength(3)
    expect(r.lancamentos.map((l: any) => [l.tipo, l.valor, l.vencimento])).toEqual([
      ['pagar', 31840, '2027-01-18'],
      ['pagar', 31840, '2027-04-30'],
    ])
    expect(r.notas).toMatchObject([{ numero: '4521', valor: 63680 }])
    expect((await bia.feito('nota', { ...corpo, itens: [itens[0]] })).novos).toBe(1) // a chave só vale dentro da mesma empresa
  })
  it('guarda, troca e apaga o arquivo do documento', async () => {
    const { id } = await ana.feito('documento', {
      tipo: 'car',
      nome: 'CAR da fazenda',
      validade: '2027-06-30',
      arquivo: { nome: 'car.pdf', dados: PDF },
    })
    const [d] = (await ana.retrato()).documentos
    expect(d).toMatchObject({ id, tipo: 'car', arquivoNome: 'car.pdf', arquivoTipo: 'application/pdf' })
    const abrir = async (p: Pessoa) => (await p.pedir('GET', `/arquivos/${d.arquivoId}`)).status
    expect([await abrir(ana), await abrir(bia), await abrir(op)]).toEqual([200, 404, 403])
    await ana.feito('documentoEditar', { id, tipo: 'car', nome: 'CAR 2027', validade: null, arquivo: { nome: 'novo.pdf', dados: PDF } })
    expect((await T.b.q('select count(*) n from arquivos'))[0].n).toBe(1) // o arquivo antigo não fica perdido no banco
    await ana.feito('documentoExcluir', { id })
    expect((await T.b.q('select count(*) n from arquivos'))[0].n).toBe(0)
  })
  it('recusa arquivo disfarçado e não mostra documentos ao operador', async () => {
    const html = `data:application/pdf;base64,${Buffer.from('<script>1</script>').toString('base64')}`
    expect((await ana.acao('documento', { tipo: 'outro', nome: 'X', arquivo: { nome: 'x.pdf', dados: html } })).status).toBe(422)
    expect((await op.acao('documento', { tipo: 'outro', nome: 'X' })).status).toBe(403)
    await ana.feito('documento', { tipo: 'itr', nome: 'ITR' })
    expect((await op.retrato()).documentos).toEqual([])
  })
})
