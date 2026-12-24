import type { Papel } from '../../shared/regras.ts'
type Num = number | null
export interface Area {
  id: string
  fazendaId: string
  nome: string
  tipo: 'talhao' | 'preservacao' | 'agua' | 'instalacao'
  posse: 'propria' | 'arrendada' | 'parceria'
  geometria: GeoJSON.Polygon | GeoJSON.MultiPolygon
  areaHa: number
}
export interface Cultura {
  id: string
  nome: string
  cor: string
  kgSaca: number
  umidadePadrao: number
  precoRef: Num
}
export interface Cultivo {
  id: string
  areaId: string
  culturaId: string
  variedade: string
  areaHa: number
  plantioPrevisto: string
  plantioReal: string | null
  colheitaPrevista: string
  colheitaFinal: string | null
  metaScHa: number
  orcamentoHa: Num
  situacao: 'planejado' | 'em_campo' | 'colhido' | 'perdido'
  producaoKg: number
  custoInsumos: Num
  custoMaquinas: Num
  custoCombustivel: Num
  custoMaoObra: Num
  custoOutros: Num
}
export interface Operacao {
  id: string
  areaId: string
  cultivoId: string | null
  tipo: string
  titulo: string
  dataPrevista: string
  prioridade: 'normal' | 'alta'
  areaPrevistaHa: number
  maquinaId: string | null
  operadorId: string | null
  situacao: 'planejada' | 'em_andamento' | 'concluida' | 'validada'
  iniciadaEm: string | null
  concluidaEm: string | null
  areaFeitaHa: Num
  horas: Num
  combustivelL: Num
  custoInsumos: Num
  custoMaquina: Num
  custoCombustivel: Num
  custoMaoObra: Num
  obs: string
  insumos: { produtoId: string; doseHa: number; usado: Num; custo: Num; lotes: string | null }[]
  pendente?: boolean
}
export interface Produto {
  id: string
  nome: string
  categoria: string
  unidade: string
  principioAtivo: string | null
  estoqueMinimo: number
  carenciaDias: Num
  saldo: number
  custoMedio: Num
}
export interface Lote {
  id: string
  produtoId: string
  codigo: string
  validade: string | null
  local: string
  fornecedor: string | null
  nota: string | null
  custoUnit: Num
  saldo: number
}
export interface Maquina {
  id: string
  nome: string
  tipo: string
  modelo: string
  ano: Num
  horimetro: number
  custoHora: Num
  revisaoIntervalo: number
  revisaoUltima: number
  horasSafra: number
  haSafra: number
  litrosSafra: number
  custoManutencao: Num
}
export interface Ocorrencia {
  id: string
  areaId: string
  tipo: string
  descricao: string
  severidade: number
  lng: Num
  lat: Num
  fotoId: string | null
  situacao: 'aberta' | 'resolvida'
  em: string
  usuario: string | null
  pendente?: boolean
  fotoLocal?: string
}
export interface Carga {
  id: string
  numero: number
  cultivoId: string
  siloId: string
  data: string
  placa: string
  motorista: string
  pesoBruto: number
  tara: number
  umidade: number
  impureza: number
  pesoLiquido: number
  pesoFinal: number
  pendente?: boolean
}
export interface Contrato {
  id: string
  culturaId: string
  comprador: string
  sacas: number
  precoSc: number
  entregaAte: string
  entregue: number
  entregas: { id: string; data: string; sacas: number; siloId: string }[]
}
export interface Lancamento {
  id: string
  tipo: 'pagar' | 'receber'
  categoria: string
  descricao: string
  valor: number
  vencimento: string
  pagoEm: string | null
  safraId: string | null
  cultivoId: string | null
  noCusto: boolean
}
export interface Documento {
  id: string
  fazendaId: string | null
  areaId: string | null
  tipo: string
  nome: string
  numero: string | null
  validade: string | null
  obs: string
  em: string
  arquivoId: string | null
  arquivoNome: string | null
  arquivoTipo: string | null
  arquivoTamanho: Num
  usuario: string | null
}
export interface Solo {
  id: string
  areaId: string
  data: string
  ph: Num
  fosforo: Num
  potassio: Num
  materiaOrganica: Num
  argila: Num
  ctc: Num
  vBases: Num
}
export interface Historico {
  id: string
  areaId: string
  culturaId: string
  safra: string
  variedade: string
  areaHa: number
  inicio: string
  fim: string
  situacao: Cultivo['situacao']
  producaoKg: number
  operacoes: number
}
export interface Retrato {
  versao: string
  geradoEm: string
  safraId: string | null
  org: { id: string; nome: string; demo?: boolean }
  usuario: { id: string; nome: string; email: string; papel: Papel }
  veValores: boolean
  rateioHa: Num
  fazendas: {
    id: string
    nome: string
    municipio: string
    uf: string
    car: string | null
    matriculas: string | null
    areaDocumentoHa: Num
  }[]
  areas: Area[]
  solo: Solo[]
  safras: { id: string; nome: string; inicio: string; fim: string }[]
  culturas: Cultura[]
  cultivos: Cultivo[]
  historico: Historico[]
  produtos: Produto[]
  lotes: Lote[]
  movimentos: {
    id: string
    produtoId: string
    quantidade: number
    motivo: string
    em: string
    obs: string
    usuario: string | null
    talhao: string | null
  }[]
  maquinas: Maquina[]
  manutencoes: { id: string; maquinaId: string; tipo: string; data: string; horimetro: number; descricao: string; custo: Num }[]
  abastecimentos: { id: string; maquinaId: string; data: string; litros: number; custoTotal: Num; horimetro: number }[]
  operacoes: Operacao[]
  ocorrencias: Ocorrencia[]
  silos: { id: string; nome: string; capacidadeT: number; graos: { culturaId: string; kg: number }[] }[]
  cargas: Carga[]
  contratos: Contrato[]
  lancamentos: Lancamento[]
  chuvas: { fazendaId: string; data: string; mm: number }[]
  documentos: Documento[]
  notas: { id: string; numero: string; fornecedor: string; emitida: string; valor: number; em: string }[]
  ndvi: { areaId: string; data: string; media: number; p10: Num; p90: Num; cena: string }[]
  equipe: { id: string; nome: string; papel: Papel; email?: string; custoHora: Num; ativo: boolean }[]
}
