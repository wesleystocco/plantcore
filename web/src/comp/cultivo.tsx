// Formulários de cultivo, usados na safra e na página do talhão.
import { somarDias } from '../../../shared/regras.ts'
import { useDados, useIndice } from '../dados.tsx'
import { data, n1, plural } from '../formato.ts'
import type { Cultivo } from '../tipos.ts'
import { Selo } from './base.tsx'
import { type Campo, Formulario } from './formulario.tsx'

export function SeloCultivo({ k }: { k: Cultivo }) {
  if (k.situacao === 'colhido') return <Selo tipo="bom">colhido</Selo>
  if (k.situacao === 'perdido') return <Selo tipo="ruim">perdido</Selo>
  return k.situacao === 'em_campo' ? <Selo tipo="atencao">em campo</Selo> : <Selo>planejado</Selo>
}

function useCampos(): Campo[] {
  const { r } = useDados()
  return [
    { k: 'culturaId', rotulo: 'Cultura', tipo: 'escolha', opcoes: r.culturas.map((c) => [c.id, c.nome]), meia: true },
    { k: 'variedade', rotulo: 'Variedade ou híbrido', meia: true, opcional: true },
    { k: 'plantioPrevisto', rotulo: 'Plantio previsto', tipo: 'data', meia: true },
    { k: 'colheitaPrevista', rotulo: 'Colheita prevista', tipo: 'data', meia: true },
    { k: 'metaScHa', rotulo: 'Meta de produtividade', tipo: 'numero', sufixo: 'sc/ha', meia: true },
    { k: 'orcamentoHa', rotulo: 'Orçamento', tipo: 'numero', sufixo: 'R$/ha', meia: true, opcional: true },
  ]
}

export function PlanejarCultivo({ fechar, areaIds = [] }: { fechar(): void; areaIds?: string[] }) {
  const { r, safra } = useDados(), ix = useIndice(), campos = useCampos()
  // Cultivos de qualquer safra que já têm operações e podem servir de modelo.
  const modelos = r.historico.filter((h) => h.operacoes > 0).map((h): [string, string] => [h.id, `${ix.cultura.get(h.culturaId)?.nome}, ${ix.area.get(h.areaId)?.nome}, ${h.safra}: ${plural(h.operacoes, 'operação', 'operações')}`])
  return (
    <Formulario
      acao="cultivos"
      titulo="Planejar cultivo"
      sub={safra && `Safra ${safra.nome}`}
      botao="Planejar cultivo"
      fechar={fechar}
      feito={(x) => (x.ids.length === 1 ? 'Cultivo planejado.' : `${x.ids.length} cultivos planejados.`)}
      inicial={{ safraId: r.safraId, areaIds, plantioPrevisto: ix.hoje, colheitaPrevista: somarDias(ix.hoje, 130) }}
      montar={(v) => ({ ...v, orcamentoHa: v.orcamentoHa ?? 0, copiarDe: v.copiarDe || null })}
      campos={[
        { k: 'areaIds', rotulo: 'Talhões', tipo: 'talhoes' },
        ...campos,
        ...(modelos.length ? [{ k: 'copiarDe', rotulo: 'Repetir o manejo de', tipo: 'escolha' as const, opcoes: modelos, opcional: true, dica: 'Cria as mesmas operações, com as datas contadas a partir do novo plantio.' }] : []),
      ]}
    />
  )
}

export function EditarCultivo({ k, fechar }: { k: Cultivo; fechar(): void }) {
  const ix = useIndice(), campos = useCampos()
  return (
    <Formulario
      acao="cultivoEditar"
      titulo="Editar cultivo"
      sub={`Talhão ${ix.area.get(k.areaId)?.nome}, ${n1(k.areaHa)} ha`}
      botao="Salvar"
      feito="Cultivo salvo."
      fechar={fechar}
      inicial={k}
      montar={(v) => ({ ...v, orcamentoHa: v.orcamentoHa ?? 0 })}
      campos={campos.filter((c) => c.k !== 'culturaId' || k.situacao === 'planejado')}
      perigo={k.situacao === 'planejado' ? { acao: 'cultivoExcluir', rotulo: 'Excluir cultivo', confirmar: 'Excluir com as operações planejadas?', feito: 'Cultivo excluído.' } : undefined}
    />
  )
}

export function EncerrarCultivo({ k, fechar }: { k: Cultivo; fechar(): void }) {
  const ix = useIndice(), c = ix.cultura.get(k.culturaId)!, sc = k.producaoKg / c.kgSaca
  return (
    <Formulario
      acao="encerrarCultivo"
      titulo="Encerrar cultivo"
      sub={`${c.nome}, talhão ${ix.area.get(k.areaId)?.nome}`}
      botao="Encerrar cultivo"
      feito="Cultivo encerrado."
      fechar={fechar}
      inicial={{ id: k.id, data: ix.hoje, perdido: false }}
      campos={[
        { k: 'data', rotulo: 'Fim da colheita', tipo: 'data' },
        { k: 'perdido', rotulo: 'A lavoura foi perdida', tipo: 'sim', dica: 'Seca, granizo ou geada. O custo continua no resultado, sem receita.', quando: () => !k.producaoKg },
      ]}
      previa={() =>
        k.producaoKg > 0 ? (
          <p className="recado">
            Colhidas {n1(sc)} sacas, {n1(sc / k.areaHa)} por hectare. A meta era {n1(k.metaScHa)}. A partir daqui o resultado usa a produção real.
          </p>
        ) : (
          <p className="recado atencao">Nenhuma carga foi pesada neste cultivo desde o plantio, em {data(k.plantioReal ?? k.plantioPrevisto)}.</p>
        )
      }
    />
  )
}
