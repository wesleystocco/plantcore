// Um sinal por talhão e por assunto, para enxergar a fazenda inteira de uma vez.
import { diasEntre, somarDias } from '../../../shared/regras.ts'
import { useDados, useIndice } from '../dados.tsx'
import { n0, n1, plural, quando, reais } from '../formato.ts'
import type { Celula } from './vidro.tsx'
import { ndviTxt } from './vigor.ts'

/** Saturação por bases buscada para grãos. Abaixo dela o sistema sugere calcário. */
export const V_ALVO = 60
export function useSituacao(): { colunas: string[]; linhas: { id: string; nome: string; celulas: Celula[] }[] } {
  const { r } = useDados(),
    ix = useIndice(),
    breve = somarDias(ix.hoje, 3)
  const cel = (estado: Celula['estado'], dica: string): Celula => ({ estado, dica })

  const vigor = (id: string): Celula => {
    const n = ix.ndvi.get(id)?.at(-1),
      k = ix.atual.get(id),
      baixo = ix.vigorBaixo.find(v => v.areaId === id)
    if (!n || k?.situacao !== 'em_campo' || diasEntre(n.data, ix.hoje) > 25)
      return cel('nada', k?.situacao === 'em_campo' ? 'Sem leitura recente do satélite' : 'Sem lavoura em campo')
    if (baixo) return cel('ruim', `${ndviTxt(baixo.media)}, abaixo dos ${ndviTxt(baixo.esperado)} de talhões parecidos`)
    const p = ix.progresso(k).p
    return n.media < 0.45 && p > 0.35 && p < 0.75
      ? cel('atencao', `${ndviTxt(n.media)}, baixo para esta fase da lavoura`)
      : cel('bom', `${ndviTxt(n.media)}, dentro do esperado`)
  }
  const alertas = (id: string): Celula => {
    const l = r.ocorrencias.filter(o => o.areaId === id && o.situacao === 'aberta'),
      pior = Math.max(0, ...l.map(o => o.severidade))
    return l.length
      ? cel(
          pior === 3 ? 'ruim' : 'atencao',
          `${plural(l.length, 'ocorrência aberta', 'ocorrências abertas')}${pior === 3 ? ', com caso grave' : ''}`,
        )
      : cel('bom', 'Nenhuma ocorrência aberta')
  }
  const tarefas = (id: string): Celula => {
    const o = ix.abertas.find(x => x.areaId === id)
    if (!o) return cel('bom', 'Nada pendente')
    if (ix.atrasadas.includes(o)) return cel('ruim', `${o.titulo} atrasou, era para ${quando(o.dataPrevista)}`)
    return o.situacao === 'em_andamento' || o.dataPrevista <= breve
      ? cel('atencao', `${o.titulo}, ${o.situacao === 'em_andamento' ? 'em andamento' : quando(o.dataPrevista)}`)
      : cel('bom', `${o.titulo}, ${quando(o.dataPrevista)}`)
  }
  const solo = (id: string): Celula => {
    const s = r.solo.filter(x => x.areaId === id).sort((a, b) => b.data.localeCompare(a.data))[0]
    if (!s || s.vBases == null) return cel('nada', 'Sem análise de solo')
    if (diasEntre(s.data, ix.hoje) > 1095) return cel('atencao', 'Análise com mais de 3 anos')
    const t = `Saturação por bases em ${n0(s.vBases)} %${s.ph != null ? `, pH ${n1(s.ph)}` : ''}`
    return s.vBases < V_ALVO - 15
      ? cel('ruim', `${t}. Precisa de calcário`)
      : s.vBases < V_ALVO - 3
        ? cel('atencao', `${t}. Vale corrigir`)
        : cel('bom', t)
  }
  const margem = (id: string, ha: number): Celula => {
    const ks = ix.ciclos.get(id) ?? []
    if (!ks.length) return cel('nada', 'Sem cultivo nesta safra')
    const rs = ks.map(k => ix.resultado(k)),
      m = rs.reduce((s, x) => s + x.margem, 0),
      custo = rs.reduce((s, x) => s + x.custo, 0)
    return cel(m < 0 ? 'ruim' : m < custo * 0.15 ? 'atencao' : 'bom', `${reais(m / ha)} por hectare na safra`)
  }
  return {
    colunas: ['Vigor', 'Alerta', 'Tarefa', 'Solo', ...(r.veValores ? ['Margem'] : [])],
    linhas: ix.talhoes.map(t => ({
      id: t.id,
      nome: t.nome,
      celulas: [vigor(t.id), alertas(t.id), tarefas(t.id), solo(t.id), ...(r.veValores ? [margem(t.id, t.areaHa)] : [])],
    })),
  }
}
