// Contrato de entrada do sistema. O servidor valida tudo com estes esquemas; o aplicativo só usa os tipos e os nomes.
import { z } from 'zod'
import { PAPEIS } from './regras.ts'

const id = z.uuid()
const data = z.iso.date('Informe uma data válida.')
const nome = z.string().trim().min(1, 'Informe o nome.').max(120)
const txt = z.string().trim().max(2000).default('')
const pos = z.number().positive('Informe um valor maior que zero.')
const nn = z.number().min(0, 'O valor não pode ser negativo.')
const senha = z.string().min(10, 'Use pelo menos 10 caracteres.').max(200)
const opc = <T extends z.ZodType>(t: T) => t.nullish().transform((v) => v ?? null)

const ponto = z.tuple([z.number().min(-180).max(180), z.number().min(-90).max(90)]).rest(z.number())
const anel = z.array(ponto).min(4).max(5000)
export const geometria = z.union([
  z.object({ type: z.literal('Polygon'), coordinates: z.array(anel).min(1).max(50) }),
  z.object({ type: z.literal('MultiPolygon'), coordinates: z.array(z.array(anel).min(1).max(50)).min(1).max(50) }),
])

export const TIPOS_AREA = { talhao: 'Talhão', preservacao: 'Preservação', agua: 'Água', instalacao: 'Instalações' } as const
export const POSSES = { propria: 'Própria', arrendada: 'Arrendada', parceria: 'Parceria' } as const
export const TIPOS_OPERACAO = {
  preparo: 'Preparo de solo',
  plantio: 'Plantio',
  adubacao: 'Adubação',
  pulverizacao: 'Pulverização',
  irrigacao: 'Irrigação',
  colheita: 'Colheita',
  outro: 'Outro serviço',
} as const
export const CATEGORIAS = ['Sementes', 'Fertilizantes', 'Herbicidas', 'Fungicidas', 'Inseticidas', 'Adjuvantes', 'Corretivos', 'Outros'] as const
export const UNIDADES = ['kg', 'L', 'un', 'sc', 't'] as const
export const TIPOS_OCORRENCIA = {
  praga: 'Praga',
  doenca: 'Doença',
  daninha: 'Planta daninha',
  falha: 'Falha de estande',
  agua: 'Falta ou excesso de água',
  clima: 'Dano por clima',
  outro: 'Outro',
} as const
export const TIPOS_DOCUMENTO = {
  car: 'CAR',
  matricula: 'Matrícula do imóvel',
  ccir: 'CCIR',
  itr: 'ITR',
  georreferenciamento: 'Georreferenciamento',
  arrendamento: 'Arrendamento ou parceria',
  licenca: 'Licença ambiental',
  outorga: 'Outorga de água',
  receituario: 'Receituário agronômico',
  laudo: 'Laudo ou análise',
  seguro: 'Seguro agrícola',
  contrato: 'Contrato',
  nota: 'Nota fiscal',
  outro: 'Outro documento',
} as const
export const NOMES_PAPEL: Record<(typeof PAPEIS)[number], string> = {
  proprietario: 'Proprietário',
  gerente: 'Gerente agrícola',
  agronomo: 'Agrônomo',
  almoxarife: 'Almoxarife',
  operador: 'Operador',
  financeiro: 'Financeiro',
}

const chaves = <T extends Record<string, string>>(o: T) => z.enum(Object.keys(o) as [keyof T & string, ...(keyof T & string)[]])
const insumos = z
  .array(z.object({ produtoId: id, doseHa: pos }))
  .max(20)
  .refine((l) => new Set(l.map((i) => i.produtoId)).size === l.length, 'O mesmo insumo aparece duas vezes.')

const fazenda = z.object({
  nome,
  municipio: txt,
  uf: z.string().trim().max(2).default(''),
  car: opc(z.string().max(80)),
  matriculas: opc(z.string().max(300)),
  areaDocumentoHa: opc(pos),
})
const safra = z.object({ nome, inicio: data, fim: data })
const fimDepois = [(s: { inicio: string; fim: string }) => s.fim > s.inicio, 'O fim precisa ser depois do início.'] as const
const cultura = z.object({ nome, cor: z.string().regex(/^#[0-9a-f]{6}$/i), kgSaca: pos, umidadePadrao: pos.max(40), precoRef: nn })
const cultivo = z.object({ culturaId: id, variedade: txt, plantioPrevisto: data, colheitaPrevista: data, metaScHa: nn, orcamentoHa: nn })
const colheitaDepois = [
  (c: { plantioPrevisto: string; colheitaPrevista: string }) => c.colheitaPrevista > c.plantioPrevisto,
  'A colheita precisa ser depois do plantio.',
] as const
const produto = z.object({
  nome,
  categoria: z.enum(CATEGORIAS),
  unidade: z.enum(UNIDADES),
  principioAtivo: opc(z.string().max(200)),
  estoqueMinimo: nn,
  carenciaDias: opc(z.number().int('Use dias inteiros.').min(0).max(365)),
})
const maquina = z.object({
  nome,
  tipo: nome,
  modelo: txt,
  ano: opc(z.number().int().min(1950).max(2100)),
  horimetro: nn,
  custoHora: nn,
  revisaoIntervalo: pos,
  revisaoUltima: nn,
})
const silo = z.object({ nome, capacidadeT: pos })
const contrato = z.object({ comprador: nome, sacas: pos, precoSc: pos, entregaAte: data })
const documento = z.object({ tipo: chaves(TIPOS_DOCUMENTO), nome, numero: opc(z.string().trim().max(120)), validade: opc(data), fazendaId: opc(id), areaId: opc(id), obs: txt, /** Vazio mantém o arquivo atual. */ arquivo: opc(z.object({ nome: z.string().trim().min(1).max(200), dados: z.string().max(14_000_000, 'O arquivo passa de 10 MB.') })) })
const lancamento = z.object({
  tipo: z.enum(['pagar', 'receber']),
  categoria: nome,
  descricao: nome,
  valor: pos,
  vencimento: data,
  safraId: opc(id),
  cultivoId: opc(id),
  noCusto: z.boolean().default(false),
})

export const E = {
  // Acesso
  conta: z.object({ empresa: nome, nome, email: z.email('E-mail inválido.').max(200), senha }),
  demonstracao: z.object({ papel: z.enum(PAPEIS).optional() }),
  entrar: z.object({ email: z.string().trim().max(200), senha: z.string().max(200) }),
  senha: z.object({ atual: z.string().max(200), nova: senha }),
  excluirConta: z.object({ senha: z.string().max(200), empresa: z.string().trim().max(120) }),
  porId: z.object({ id }),

  // Território
  fazenda,
  fazendaEditar: fazenda.extend({ id }),
  areas: z.object({
    fazendaId: id,
    areas: z.array(z.object({ nome, tipo: chaves(TIPOS_AREA), posse: chaves(POSSES), geometria })).min(1).max(500),
  }),
  areaEditar: z.object({ id, nome, tipo: chaves(TIPOS_AREA), posse: chaves(POSSES), geometria: opc(geometria) }),
  solo: z.object({
    areaId: id,
    data,
    ph: opc(pos.max(14)),
    fosforo: opc(nn),
    potassio: opc(nn),
    materiaOrganica: opc(nn),
    argila: opc(nn),
    ctc: opc(nn),
    vBases: opc(nn.max(100)),
  }),
  chuva: z.object({ fazendaId: id, data, mm: nn.max(1000) }),
  ocorrencia: z.object({
    areaId: id,
    tipo: chaves(TIPOS_OCORRENCIA),
    descricao: txt,
    severidade: z.number().int().min(1).max(3),
    lng: opc(z.number().min(-180).max(180)),
    lat: opc(z.number().min(-90).max(90)),
    foto: opc(z.string().max(7_000_000, 'A foto é grande demais.')),
    em: z.iso.datetime(),
  }),

  // Safra
  safra: safra.refine(...fimDepois),
  safraEditar: safra.extend({ id }).refine(...fimDepois),
  cultura,
  culturaEditar: cultura.extend({ id }),
  cultivos: cultivo
    .extend({ safraId: id, areaIds: z.array(id).min(1, 'Escolha pelo menos um talhão.').max(500), copiarDe: opc(id) })
    .refine(...colheitaDepois),
  cultivoEditar: cultivo.extend({ id }).refine(...colheitaDepois),
  encerrar: z.object({ id, data, perdido: z.boolean().default(false) }),

  // Operações
  operacao: z.object({
    areaIds: z.array(id).min(1, 'Escolha pelo menos um talhão.').max(500),
    safraId: id,
    tipo: chaves(TIPOS_OPERACAO),
    titulo: nome,
    dataPrevista: data,
    prioridade: z.enum(['normal', 'alta']).default('normal'),
    maquinaId: opc(id),
    operadorId: opc(id),
    insumos: insumos.default([]),
    obs: txt,
  }),
  operacaoEditar: z.object({
    id,
    titulo: nome,
    dataPrevista: data,
    prioridade: z.enum(['normal', 'alta']),
    maquinaId: opc(id),
    operadorId: opc(id),
    insumos,
    obs: txt,
  }),
  iniciar: z.object({ id, em: z.iso.datetime() }),
  concluir: z.object({
    id,
    em: z.iso.datetime(),
    areaFeitaHa: pos,
    horas: nn.max(2000),
    combustivelL: nn,
    insumos: z.array(z.object({ produtoId: id, quantidade: nn })).max(20),
    obs: txt,
  }),

  // Estoque e máquinas
  produto,
  produtoEditar: produto.extend({ id }),
  entrada: z.object({
    produtoId: id,
    quantidade: pos,
    custoUnit: nn,
    codigo: nome,
    validade: opc(data),
    local: txt,
    fornecedor: opc(z.string().max(120)),
    nota: opc(z.string().max(60)),
    pagarEm: opc(data),
  }),
  nota: z.object({
    chave: opc(z.string().regex(/^\d{44}$/, 'A chave de acesso da nota precisa ter 44 números.')),
    numero: nome,
    fornecedor: nome,
    documento: opc(z.string().max(20)),
    emitida: data,
    valor: nn,
    local: txt,
    itens: z
      .array(
        z
          .object({ produtoId: opc(id), novo: opc(z.object({ nome, categoria: z.enum(CATEGORIAS), unidade: z.enum(UNIDADES) })), quantidade: pos, custoUnit: nn, codigo: nome, validade: opc(data) })
          .refine((i) => i.produtoId || i.novo, 'Escolha o produto de cada item.'),
      )
      .min(1, 'Escolha pelo menos um item da nota.')
      .max(300),
    parcelas: z.array(z.object({ vencimento: data, valor: pos })).max(60),
  }),
  ajuste: z.object({ produtoId: id, loteId: opc(id), contado: nn, obs: z.string().trim().min(3, 'Explique o motivo do ajuste.').max(500) }),
  maquina,
  maquinaEditar: maquina.extend({ id }),
  manutencao: z.object({ maquinaId: id, tipo: z.enum(['revisao', 'conserto']), data, horimetro: nn, descricao: nome, custo: nn }),
  abastecimento: z.object({ maquinaId: id, data, litros: pos, custoTotal: nn, horimetro: nn }),

  // Colheita e venda
  silo,
  siloEditar: silo.extend({ id }),
  carga: z.object({
    cultivoId: id,
    siloId: id,
    data,
    placa: txt,
    motorista: txt,
    pesoBruto: pos,
    tara: pos,
    umidade: nn.max(60),
    impureza: nn.max(60),
  }),
  contrato: contrato.extend({ safraId: id, culturaId: id }),
  contratoEditar: contrato.extend({ id }),
  entrega: z.object({ contratoId: id, siloId: id, data, sacas: pos, receberEm: data }),

  // Financeiro
  lancamento,
  lancamentoEditar: lancamento.extend({ id }),
  pagar: z.object({ id, em: opc(data) }),

  // Documentos
  documento,
  documentoEditar: documento.extend({ id }),

  // Equipe
  pessoa: z.object({ nome, email: z.email('E-mail inválido.').max(200), papel: z.enum(PAPEIS), custoHora: nn, senha }),
  pessoaEditar: z.object({ id, nome, papel: z.enum(PAPEIS), custoHora: nn, ativo: z.boolean(), senha: opc(senha) }),
}
export type Entrada<K extends keyof typeof E> = z.input<(typeof E)[K]>

/** Como cada ação aparece na lista de atividades. */
export const NOMES_ACAO: Record<string, string> = {
  fazenda: 'cadastrou uma fazenda',
  fazendaEditar: 'alterou os dados da fazenda',
  areas: 'adicionou áreas ao mapa',
  areaEditar: 'alterou uma área',
  areaArquivar: 'arquivou uma área',
  solo: 'lançou uma análise de solo',
  soloExcluir: 'excluiu uma análise de solo',
  chuva: 'registrou chuva',
  safra: 'criou uma safra',
  safraEditar: 'alterou uma safra',
  safraExcluir: 'excluiu uma safra',
  cultura: 'cadastrou uma cultura',
  culturaEditar: 'alterou uma cultura',
  cultivos: 'planejou cultivos',
  cultivoEditar: 'alterou um cultivo',
  cultivoExcluir: 'excluiu um cultivo planejado',
  encerrarCultivo: 'encerrou um cultivo',
  operacao: 'planejou operações',
  operacaoEditar: 'alterou uma operação',
  iniciarOperacao: 'iniciou uma operação',
  concluirOperacao: 'concluiu uma operação',
  validarOperacao: 'validou uma operação',
  reabrirOperacao: 'reabriu uma operação',
  cancelarOperacao: 'cancelou uma operação',
  produto: 'cadastrou um produto',
  produtoEditar: 'alterou um produto',
  produtoExcluir: 'excluiu um produto',
  entrada: 'deu entrada no estoque',
  nota: 'lançou uma nota de compra',
  ajuste: 'ajustou o estoque',
  maquina: 'cadastrou uma máquina',
  maquinaEditar: 'alterou uma máquina',
  maquinaExcluir: 'excluiu uma máquina',
  manutencao: 'registrou manutenção',
  manutencaoExcluir: 'excluiu uma manutenção',
  abastecimento: 'registrou abastecimento',
  abastecimentoExcluir: 'excluiu um abastecimento',
  silo: 'cadastrou um silo',
  siloEditar: 'alterou um silo',
  siloExcluir: 'excluiu um silo',
  carga: 'pesou uma carga',
  cargaExcluir: 'excluiu uma carga',
  contrato: 'registrou um contrato',
  contratoEditar: 'alterou um contrato',
  contratoExcluir: 'excluiu um contrato',
  entrega: 'registrou uma entrega',
  entregaExcluir: 'excluiu uma entrega',
  lancamento: 'lançou uma conta',
  lancamentoEditar: 'alterou uma conta',
  lancamentoExcluir: 'excluiu uma conta',
  pagarLancamento: 'deu baixa em uma conta',
  ocorrencia: 'registrou uma ocorrência',
  resolverOcorrencia: 'resolveu uma ocorrência',
  documento: 'guardou um documento',
  documentoEditar: 'alterou um documento',
  documentoExcluir: 'excluiu um documento',
  pessoa: 'adicionou uma pessoa à equipe',
  pessoaEditar: 'alterou uma pessoa da equipe',
}
