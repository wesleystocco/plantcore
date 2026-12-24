import { useDados, useIndice } from '../dados.tsx'
import type { Cultivo } from '../tipos.ts'

const GRUPOS: [nome: string, cor: string, categorias: string[]][] = [
  ['Adubo e calcário', '#2B8C4B', ['Fertilizantes', 'Corretivos']],
  ['Defensivos', '#C98F00', ['Herbicidas', 'Fungicidas', 'Inseticidas', 'Adjuvantes']],
  ['Sementes', '#9B67B1', ['Sementes']],
  ['Máquinas e diesel', '#CC5C33', []],
  ['Mão de obra e outros', '#4489C9', []],
]

/** Divide o que já foi gasto nos cultivos. Só "insumos" esconderia quase tudo em uma fatia. */
export function useCustos() {
  const { r } = useDados(),
    ix = useIndice()
  return (ks: Cultivo[]) => {
    const ids = new Set(ks.map(k => k.id)),
      soma = (f: (k: Cultivo) => number | null) => ks.reduce((s, k) => s + (f(k) ?? 0), 0)
    const insumos = r.operacoes.filter(o => o.cultivoId && ids.has(o.cultivoId)).flatMap(o => o.insumos)
    const v = GRUPOS.map(([, , cats]) =>
      insumos.reduce((s, i) => s + (cats.includes(ix.produto.get(i.produtoId)?.categoria ?? '') ? (i.custo ?? 0) : 0), 0),
    )
    const sobra = soma(k => k.custoInsumos) - v.reduce((a, b) => a + b, 0)
    v[3] = soma(k => k.custoMaquinas) + soma(k => k.custoCombustivel)
    v[4] = soma(k => k.custoMaoObra) + soma(k => k.custoOutros) + Math.max(0, sobra)
    return GRUPOS.map(([nome, cor], i) => ({ nome, cor, v: v[i] })).filter(p => p.v > 0.5)
  }
}
