// Roteiro de caminhada: o que costuma aparecer em cada fase da cultura no Brasil e onde procurar.
// É um lembrete geral para não esquecer nada; quem confirma e recomenda é o agrônomo.
import type { TIPOS_OCORRENCIA } from './nomes.ts'

export interface Olhar {
  /** Tipo da ocorrência, para abrir o registro já preenchido. */
  tipo: keyof typeof TIPOS_OCORRENCIA
  nome: string
  onde: string
}
interface Fase {
  /** Vale até esta parte do ciclo, de 0 a 1. */
  ate: number
  nome: string
  itens: Olhar[]
}
const p = (nome: string, onde: string): Olhar => ({ tipo: 'praga', nome, onde })
const d = (nome: string, onde: string): Olhar => ({ tipo: 'doenca', nome, onde })
const m = (nome: string, onde: string): Olhar => ({ tipo: 'daninha', nome, onde })
const f = (nome: string, onde: string): Olhar => ({ tipo: 'falha', nome, onde })
const a = (nome: string, onde: string): Olhar => ({ tipo: 'agua', nome, onde })
const o = (nome: string, onde: string): Olhar => ({ tipo: 'outro', nome, onde })

const ROTEIROS: [RegExp, Fase[]][] = [
  [
    /soja/i,
    [
      {
        ate: 0.14,
        nome: 'emergência',
        itens: [
          f('Falhas de estande', 'conte as plantas em 2 metros de linha'),
          p('Lagarta-elasmo e corós', 'plantas murchas ou cortadas rente ao chão'),
          m('Buva e capim-amargoso', 'escapes da dessecação'),
        ],
      },
      {
        ate: 0.4,
        nome: 'crescimento',
        itens: [
          p('Lagartas desfolhadoras', 'pano de batida, folhas do meio da planta'),
          m('Mato antes de fechar as linhas', 'entrelinhas e bordaduras'),
          d('Oídio', 'pó branco nas folhas de baixo'),
        ],
      },
      {
        ate: 0.6,
        nome: 'floração',
        itens: [
          d('Ferrugem asiática', 'verso das folhas de baixo, contra a luz'),
          p('Falsa-medideira e helicoverpa', 'folhas, flores e vagens novas'),
          d('Mofo-branco', 'hastes, em baixadas úmidas'),
        ],
      },
      {
        ate: 0.86,
        nome: 'enchimento de grãos',
        itens: [
          p('Percevejos', 'pano de batida cedo, começando pela bordadura'),
          d('Ferrugem asiática', 'verso das folhas do terço médio'),
          d('Mancha-alvo', 'manchas em anéis nas folhas'),
        ],
      },
      {
        ate: 1.01,
        nome: 'maturação',
        itens: [
          p('Percevejos tardios', 'vagens ainda verdes'),
          o('Ponto de colheita', 'umidade perto de 14 %'),
          o('Vagens abrindo', 'plantas com grãos no chão'),
        ],
      },
    ],
  ],
  [
    /milho|sorgo/i,
    [
      {
        ate: 0.14,
        nome: 'emergência',
        itens: [
          p('Percevejo barriga-verde', 'palhada, na base das plantas novas'),
          p('Cigarrinha-do-milho', 'cartucho das plantas, nas horas frescas'),
          f('Falhas de estande', 'conte as plantas em 5 metros de linha'),
        ],
      },
      {
        ate: 0.42,
        nome: 'crescimento',
        itens: [
          p('Lagarta-do-cartucho', 'folhas raspadas e cartucho'),
          p('Cigarrinha-do-milho', 'cartucho, até oito folhas'),
          m('Mato na linha', 'antes de o milho sombrear o chão'),
        ],
      },
      {
        ate: 0.62,
        nome: 'pendoamento',
        itens: [
          d('Ferrugens e manchas de folha', 'folhas perto da espiga'),
          p('Lagarta-da-espiga', 'cabelo e ponta da espiga'),
          a('Falta de água', 'folhas enroladas nas horas quentes'),
        ],
      },
      {
        ate: 0.88,
        nome: 'enchimento de grãos',
        itens: [
          d('Enfezamento', 'plantas baixas, avermelhadas, com várias espigas'),
          d('Podridão de espiga e colmo', 'aperte o colmo na base'),
          p('Lagarta-da-espiga', 'ponta das espigas'),
        ],
      },
      {
        ate: 1.01,
        nome: 'maturação',
        itens: [
          f('Plantas tombadas', 'empurre de leve dez plantas seguidas'),
          o('Ponto de colheita', 'umidade do grão e camada preta'),
          p('Carunchos', 'espigas mal cobertas pela palha'),
        ],
      },
    ],
  ],
  [
    /trigo|cevada|centeio|triticale/i,
    [
      {
        ate: 0.2,
        nome: 'emergência',
        itens: [
          p('Corós', 'manchas de plantas murchas'),
          p('Pulgões', 'base das plantas; transmitem virose'),
          m('Azevém e nabo', 'entrelinhas'),
        ],
      },
      {
        ate: 0.52,
        nome: 'perfilhamento e alongamento',
        itens: [d('Oídio', 'pó branco nas folhas de baixo'), d('Ferrugem da folha', 'pontos alaranjados'), p('Pulgões', 'folhas e colmos')],
      },
      {
        ate: 0.76,
        nome: 'espigamento',
        itens: [
          d('Giberela', 'espiguetas esbranquiçadas depois de chuva na flor'),
          d('Brusone', 'espiga branca acima de um ponto escuro'),
          p('Lagarta-do-trigo', 'espigas e chão, no fim da tarde'),
        ],
      },
      {
        ate: 1.01,
        nome: 'maturação',
        itens: [
          d('Grãos giberelados', 'grãos chochos e rosados'),
          a('Germinação na espiga', 'depois de vários dias de chuva'),
          f('Acamamento', 'baixadas e sobreposição de adubo'),
        ],
      },
    ],
  ],
  [
    /canola|colza/i,
    [
      {
        ate: 0.2,
        nome: 'emergência',
        itens: [
          f('Falhas de estande', 'conte as plantas em 2 metros de linha'),
          p('Corós e vaquinhas', 'folhas novas roídas'),
          m('Nabo e azevém', 'entrelinhas'),
        ],
      },
      {
        ate: 0.55,
        nome: 'roseta e floração',
        itens: [
          p('Traça-das-crucíferas', 'verso das folhas'),
          d('Canela-preta', 'manchas claras com pontos pretos nas folhas'),
          d('Mofo-branco', 'hastes, em plena flor'),
        ],
      },
      {
        ate: 1.01,
        nome: 'enchimento e maturação',
        itens: [
          p('Traça e pulgões', 'síliquas e ponta dos ramos'),
          o('Ponto de corte', 'metade das sementes mudando de cor'),
          o('Síliquas abrindo', 'perda por debulha com vento'),
        ],
      },
    ],
  ],
  [
    /aveia/i,
    [
      {
        ate: 0.3,
        nome: 'emergência e perfilhamento',
        itens: [p('Pulgões', 'base das plantas'), p('Corós', 'manchas de plantas murchas'), m('Azevém', 'entrelinhas')],
      },
      {
        ate: 0.7,
        nome: 'alongamento e panícula',
        itens: [
          d('Ferrugem da folha', 'pontos alaranjados nas folhas de cima'),
          d('Manchas de folha', 'folhas de baixo'),
          p('Lagartas', 'fim da tarde'),
        ],
      },
      { ate: 1.01, nome: 'maturação', itens: [f('Acamamento', 'baixadas e bordaduras'), o('Ponto de colheita', 'umidade do grão')] },
    ],
  ],
  [
    /feij/i,
    [
      {
        ate: 0.3,
        nome: 'emergência e crescimento',
        itens: [
          p('Mosca-branca', 'verso das folhas; transmite o mosaico-dourado'),
          p('Vaquinhas', 'folhas furadas'),
          m('Mato na linha', 'primeiros 30 dias'),
        ],
      },
      {
        ate: 0.65,
        nome: 'floração',
        itens: [
          d('Antracnose', 'nervuras escuras no verso da folha'),
          d('Mofo-branco', 'hastes e flores, com umidade'),
          p('Ácaro e tripes', 'flores e ponteiros'),
        ],
      },
      {
        ate: 1.01,
        nome: 'enchimento e maturação',
        itens: [
          d('Mancha-angular', 'folhas e vagens'),
          p('Percevejos e lagarta-da-vagem', 'vagens'),
          o('Ponto de arranquio', 'folhas amareladas e vagens secas'),
        ],
      },
    ],
  ],
]

/** Fases da cultura como partes do ciclo, para desenhar na linha do tempo. */
export const fasesDe = (cultura: string) =>
  (ROTEIROS.find(([r]) => r.test(cultura))?.[1] ?? []).map((x, i, l) => ({ nome: x.nome, de: l[i - 1]?.ate ?? 0, ate: Math.min(1, x.ate) }))

/** `ciclo` é a parte do ciclo já percorrida, de 0 a 1. Sem roteiro para a cultura, devolve null. */
export function oQueOlhar(cultura: string, ciclo: number): { fase: string; itens: Olhar[] } | null {
  const fases = ROTEIROS.find(([r]) => r.test(cultura))?.[1],
    fase = fases?.find(x => ciclo < x.ate) ?? fases?.at(-1)
  return fase ? { fase: fase.nome, itens: fase.itens } : null
}
