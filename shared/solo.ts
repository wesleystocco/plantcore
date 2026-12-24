// Leitura da análise de solo: diz em que faixa cada número está, pela referência usada na região da fazenda.
// Fontes conferidas:
//  - RS e SC: Manual de Calagem e Adubação (CQFS RS/SC, 2016), fósforo e potássio por Mehlich-1 para grãos.
//  - Cerrado: Embrapa Cerrados, Circular Técnica 33 (adaptado de Sousa et al., 2004), fósforo por Mehlich-1.
//  - Demais casos: Embrapa Milho e Sorgo, Cultivo do Milho (Alvarez V. et al., 1999).

export const CLASSES = ['muito baixo', 'baixo', 'médio', 'alto', 'muito alto'] as const
export type Estado = 'ruim' | 'atencao' | 'bom'
export type Chave = 'ph' | 'vBases' | 'fosforo' | 'potassio' | 'materiaOrganica'
export interface Leitura {
  chave: Chave
  nome: string
  un: string
  valor: number
  antes: number | null
  /** Quatro cortes: até o primeiro é "muito baixo", acima do último é "muito alto". */
  cortes: number[]
  classe: (typeof CLASSES)[number]
  estado: Estado
  /** Lugar na régua de cinco partes iguais, de 0 a 1. */
  pos: number
}
type Analise = { [k in Chave | 'argila' | 'ctc']: number | null }

const SUL = ['RS', 'SC'],
  CERRADO = ['GO', 'DF', 'MT', 'MS', 'TO', 'BA', 'MA', 'PI']
/** Primeira linha cuja condição vale; a última serve para todo o resto. */
const linha = (v: number, t: [number, number[]][]) => t.find(([min]) => v >= min)![1]

function cortesFosforo(argila: number, uf: string) {
  if (SUL.includes(uf))
    return linha(argila, [
      [60.01, [3, 6, 9, 18]],
      [41, [4, 8, 12, 24]],
      [21, [6, 12, 18, 36]],
      [-1, [10, 20, 30, 60]],
    ])
  if (CERRADO.includes(uf))
    return linha(argila, [
      [60.01, [2, 3, 4, 6]],
      [36, [3, 5, 8, 12]],
      [16, [5, 10, 15, 20]],
      [-1, [6, 12, 18, 25]],
    ])
  return linha(argila, [
    [60, [2.7, 5.4, 8, 12]],
    [35, [4, 8, 12, 18]],
    [15, [6.6, 12, 20, 30]],
    [-1, [10, 20, 30, 45]],
  ])
}
const cortesPotassio = (ctc: number, uf: string) =>
  SUL.includes(uf)
    ? linha(ctc, [
        [30.01, [45, 90, 135, 270]],
        [15.01, [40, 80, 120, 240]],
        [7.51, [30, 60, 90, 180]],
        [-1, [20, 40, 60, 120]],
      ])
    : [15, 40, 70, 120]

export const textura = (argila: number) =>
  argila > 60 ? 'muito argiloso' : argila >= 35 ? 'argiloso' : argila >= 15 ? 'textura média' : 'arenoso'

export function lerSolo(
  s: Analise,
  antes: Analise | null | undefined,
  uf: string,
): { leituras: Leitura[]; fonte: string; limita: Leitura | null } {
  const e = uf.trim().toUpperCase()
  const itens: [Chave, string, string, number[] | null, Estado[]][] = [
    ['ph', 'pH em água', '', [4.49, 5.49, 6.0, 7.0], ['ruim', 'atencao', 'bom', 'bom', 'atencao']],
    ['vBases', 'Saturação por bases', '%', [20, 40, 60, 80], ['ruim', 'ruim', 'atencao', 'bom', 'bom']],
    ['fosforo', 'Fósforo', 'mg/dm³', s.argila == null ? null : cortesFosforo(s.argila, e), ['ruim', 'ruim', 'atencao', 'bom', 'bom']],
    [
      'potassio',
      'Potássio',
      'mg/dm³',
      s.ctc == null && SUL.includes(e) ? null : cortesPotassio(s.ctc ?? 0, e),
      ['ruim', 'ruim', 'atencao', 'bom', 'bom'],
    ],
    ['materiaOrganica', 'Matéria orgânica', '%', [0.7, 2, 4, 7], ['ruim', 'atencao', 'bom', 'bom', 'bom']],
  ]
  const leituras = itens.flatMap(([chave, nome, un, cortes, estados]): Leitura[] => {
    const valor = s[chave]
    if (valor == null || !cortes) return []
    const i = cortes.findIndex(c => valor <= c),
      n = i < 0 ? 4 : i
    const de = n ? cortes[n - 1] : 0,
      ate = n < 4 ? cortes[n] : cortes[3] + (cortes[3] - cortes[2])
    return [
      {
        chave,
        nome,
        un,
        valor,
        antes: antes?.[chave] ?? null,
        cortes,
        classe: CLASSES[n],
        estado: estados[n],
        pos: (n + Math.max(0.06, Math.min(0.94, (valor - de) / (ate - de || 1)))) / 5,
      },
    ]
  })
  const peso = { ruim: 0, atencao: 1, bom: 2 },
    pior = [...leituras].sort((a, b) => peso[a.estado] - peso[b.estado] || a.pos - b.pos)[0]
  return {
    leituras,
    limita: pior && pior.estado !== 'bom' ? pior : null,
    fonte: SUL.includes(e)
      ? 'Fósforo e potássio pelo manual de calagem e adubação do RS e SC de 2016, para grãos. Os demais pela Embrapa Milho e Sorgo.'
      : CERRADO.includes(e)
        ? 'Fósforo pela Embrapa Cerrados. Os demais pela Embrapa Milho e Sorgo.'
        : 'Faixas publicadas pela Embrapa Milho e Sorgo.',
  }
}
