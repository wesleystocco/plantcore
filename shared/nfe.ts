// Leitura da nota fiscal eletrônica (modelo 55) que o fornecedor manda em XML junto com o DANFE.
import type { CATEGORIAS, UNIDADES } from './nomes.ts'

export type Categoria = (typeof CATEGORIAS)[number]
export type Unidade = (typeof UNIDADES)[number]
export interface ItemNota {
  descricao: string
  categoria: Categoria
  /** Como está escrito na nota, por exemplo "10 BB de 20 L". */
  embalagem: string
  quantidade: number
  /** Vazia quando a nota usa uma embalagem que não dá para converter. */
  unidade: Unidade | null
  /** Valor do item com frete, seguro e impostos somados e o desconto abatido. */
  custo: number
  lote: string | null
  validade: string | null
}
export interface Nota {
  chave: string | null
  numero: string
  fornecedor: string
  documento: string | null
  emitida: string
  valor: number
  itens: ItemNota[]
  parcelas: { vencimento: string; valor: number }[]
}

// ───────────── XML ─────────────
interface No {
  nome: string
  texto: string
  filhos: No[]
}
const ENTIDADES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" }
const decodificar = (s: string) =>
  s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (tudo, e: string) =>
    e[0] === '#' ? String.fromCodePoint(/^#x/i.test(e) ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTIDADES[e] ?? tudo),
  )

/** A NF-e só tem elementos com texto dentro. Atributos, comentários e declarações não importam aqui, e nada externo é carregado. */
function arvore(xml: string): No {
  const raiz: No = { nome: '', texto: '', filhos: [] },
    pilha = [raiz]
  for (const [, cdata, fecha, nome, vazio, solto] of xml.matchAll(
    /<!\[CDATA\[([\s\S]*?)\]\]>|<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<![^>]*>|<(\/?)([\w.:-]+)(?:\s[^>]*?)?(\/?)>|([^<]+)/g,
  )) {
    const topo = pilha.at(-1)!
    if (cdata !== undefined) topo.texto += cdata
    else if (solto !== undefined) topo.texto += decodificar(solto)
    else if (fecha) pilha.length > 1 && pilha.pop()
    else if (nome) {
      const n: No = { nome: nome.split(':').pop()!, texto: '', filhos: [] }
      topo.filhos.push(n)
      if (!vazio) pilha.push(n)
    }
  }
  return raiz
}
const buscar = (n: No, nome: string): No | undefined => {
  for (const f of n.filhos) {
    const x = f.nome === nome ? f : buscar(f, nome)
    if (x) return x
  }
}
const no = (n: No | undefined, ...caminho: string[]) => caminho.reduce<No | undefined>((x, nome) => x?.filhos.find(f => f.nome === nome), n)
const todos = (n: No | undefined, nome: string) => n?.filhos.filter(f => f.nome === nome) ?? []
const txt = (n: No | undefined, ...caminho: string[]) => no(n, ...caminho)?.texto.trim() ?? ''
const num = (n: No | undefined, ...caminho: string[]) => Number(txt(n, ...caminho)) || 0
const dia = (s: string) => (/^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 10) : null)

// ───────────── Unidades e categorias ─────────────
const MEDIDAS: [RegExp, Unidade][] = [
  [/^(KGS?|KILOS?|QUILOS?)$/, 'kg'],
  [/^(T|TN|TO|TONS?|TONELADAS?)$/, 't'],
  [/^(L|LT|LTS|LITROS?)$/, 'L'],
  [/^(SC|SCS|SACAS?|SACOS?)$/, 'sc'],
  [/^(UN|UND|UNID|UNIDADES?|PC|PECAS?)$/, 'un'],
]
const medida = (u: string) =>
  MEDIDAS.find(([r]) =>
    r.test(
      u
        .trim()
        .toUpperCase()
        .replace(/[^A-Z]/g, ''),
    ),
  )?.[1] ?? null
const aGranel = (u: Unidade | null) => u === 'kg' || u === 'L' || u === 't'

/** Código fiscal do produto diz a categoria sem o usuário precisar escolher. */
const NCM: [RegExp, Categoria][] = [
  [/^380891/, 'Inseticidas'],
  [/^380892/, 'Fungicidas'],
  [/^380893/, 'Herbicidas'],
  [/^310[1-5]/, 'Fertilizantes'],
  [/^(2518|252[0-2])/, 'Corretivos'],
  [/^(3402|3824)/, 'Adjuvantes'],
  [/^(1209|120110|100510|1001[19]1|1205\d010|100410|100310|10061010|100710|07133\d1|12060010|120721|120230)/, 'Sementes'],
]

const br = (v: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(v)

/** Quantidade em uma unidade que o estoque entende. Um galão ou um big bag vira litros ou quilos. */
function medir(p: No, descricao: string): Pick<ItemNota, 'quantidade' | 'unidade' | 'embalagem'> {
  const qCom = num(p, 'qCom'),
    uCom = txt(p, 'uCom'),
    qTrib = num(p, 'qTrib'),
    uTrib = medida(txt(p, 'uTrib')),
    direta = medida(uCom),
    nota = `${br(qCom)} ${uCom}`
  if (aGranel(direta)) return { quantidade: qCom, unidade: direta, embalagem: nota }
  // "20L", "1000 KG" ou "500ML" na descrição. "480 G/L" é concentração, não embalagem.
  const [, valor, un] =
    [...descricao.toUpperCase().matchAll(/(\d+(?:[.,]\d+)?)\s*(KG|ML|LTS?|LITROS?|L|GR?|TON|T)\b(?!\s*\/)/g)].at(-1) ?? []
  if (valor) {
    const v = Number(valor.replace(',', '.')),
      [fator, unidade] = un === 'ML' ? [v / 1000, 'L' as const] : un[0] === 'G' ? [v / 1000, 'kg' as const] : [v, medida(un)!]
    return { quantidade: Math.round(qCom * fator * 1000) / 1000, unidade, embalagem: `${nota} de ${br(v)} ${un}` }
  }
  if (aGranel(uTrib) && qTrib) return { quantidade: qTrib, unidade: uTrib, embalagem: `${nota}, ${br(qTrib)} ${uTrib}` }
  return { quantidade: qCom, unidade: direta, embalagem: nota }
}

// ───────────── Nota ─────────────
export function lerNfe(xml: string): Nota {
  const raiz = arvore(xml),
    inf = buscar(raiz, 'infNFe')
  if (!inf) throw new Error('Este arquivo não é uma nota fiscal eletrônica. Peça ao fornecedor o XML da NF-e.')
  const itens = todos(inf, 'det').flatMap((det): ItemNota[] => {
    const p = no(det, 'prod')!,
      descricao = txt(p, 'xProd'),
      ncm = txt(p, 'NCM'),
      m = medir(p, descricao),
      icms = no(det, 'imposto', 'ICMS')?.filhos[0]
    const custo =
      num(p, 'vProd') -
      num(p, 'vDesc') +
      num(p, 'vFrete') +
      num(p, 'vSeg') +
      num(p, 'vOutro') +
      num(det, 'imposto', 'IPI', 'IPITrib', 'vIPI') +
      num(icms, 'vICMSST') +
      num(icms, 'vFCPST')
    const item = {
      descricao,
      categoria: NCM.find(([r]) => r.test(ncm))?.[1] ?? ('Outros' as const),
      ...m,
      custo,
      lote: null,
      validade: null,
    }
    const lotes = todos(p, 'rastro').map(l => ({ lote: txt(l, 'nLote') || null, validade: dia(txt(l, 'dVal')), q: num(l, 'qLote') })),
      soma = lotes.reduce((s, l) => s + l.q, 0)
    if (!lotes.length) return [item]
    // Um item com vários lotes vira uma entrada por lote. Se as quantidades não fecham, fica tudo no primeiro.
    if (lotes.length === 1 || Math.abs(soma - num(p, 'qCom')) > soma * 0.01)
      return [{ ...item, lote: lotes[0].lote, validade: lotes[0].validade }]
    return lotes.map(l => ({
      ...item,
      embalagem: item.embalagem.replace(br(num(p, 'qCom')), br(l.q)),
      lote: l.lote,
      validade: l.validade,
      quantidade: Math.round(((item.quantidade * l.q) / soma) * 1000) / 1000,
      custo: (custo * l.q) / soma,
    }))
  })
  if (!itens.length) throw new Error('Esta nota não tem produtos.')
  return {
    chave: /\bId=["']NFe(\d{44})["']/.exec(xml)?.[1] ?? (txt(buscar(raiz, 'infProt'), 'chNFe') || null),
    numero: txt(inf, 'ide', 'nNF'),
    fornecedor: (txt(inf, 'emit', 'xFant') || txt(inf, 'emit', 'xNome')).slice(0, 120),
    documento: txt(inf, 'emit', 'CNPJ') || txt(inf, 'emit', 'CPF') || null,
    emitida: dia(txt(inf, 'ide', 'dhEmi') || txt(inf, 'ide', 'dEmi')) ?? new Date().toISOString().slice(0, 10),
    valor: num(inf, 'total', 'ICMSTot', 'vNF') || itens.reduce((s, i) => s + i.custo, 0),
    itens,
    parcelas: todos(no(inf, 'cobr'), 'dup').flatMap(d => {
      const vencimento = dia(txt(d, 'dVenc')),
        valor = num(d, 'vDup')
      return vencimento && valor > 0 ? [{ vencimento, valor }] : []
    }),
  }
}

// ───────────── Casar com o que já está cadastrado ─────────────
const limpo = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()
const LIGACAO = new Set(['de', 'da', 'do', 'e', 'com', 'para'])
/** Produto cujo nome (ou princípio ativo) aparece inteiro na descrição da nota. Entre vários, o nome mais completo. */
export function casarProduto<T extends { nome: string; principioAtivo: string | null }>(descricao: string, produtos: T[]): T | undefined {
  const palavras = new Set(limpo(descricao).split(' '))
  const pontos = (s: string | null) => {
    const t = limpo(s ?? '')
      .split(' ')
      .filter(x => x && !LIGACAO.has(x))
    return t.length && t.every(x => palavras.has(x)) ? t.join('').length : 0
  }
  return produtos
    .map(p => ({ p, n: Math.max(pontos(p.nome), pontos(p.principioAtivo) * 0.9) }))
    .filter(x => x.n >= 4)
    .sort((a, b) => b.n - a.n)[0]?.p
}

/** Passa uma quantidade para a unidade do produto. Sem conversão conhecida, devolve vazio e a pessoa informa. */
export function converter(v: number, de: Unidade | null, para: string): number | null {
  if (de === para) return v
  if (de === 't' && para === 'kg') return v * 1000
  if (de === 'kg' && para === 't') return v / 1000
  return null
}
