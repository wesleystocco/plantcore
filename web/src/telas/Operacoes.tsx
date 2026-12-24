import { Download, Plus } from 'lucide-react'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { TIPOS_OPERACAO } from '../../../shared/esquemas.ts'
import { somarDias } from '../../../shared/regras.ts'
import { csv, Faixa, Opcoes, Secao, Vazio } from '../comp/base.tsx'
import { LinhaOcorrencia, NovaOcorrencia, VerOcorrencia } from '../comp/ocorrencia.tsx'
import { custoOperacao, foiFeita, LinhaOperacao, NovaOperacao } from '../comp/operacao.tsx'
import { useDados, useIndice } from '../dados.tsx'
import { n0, plural } from '../formato.ts'
import type { Ocorrencia, Operacao } from '../tipos.ts'

type Ver = 'abertas' | 'validar' | 'feitas' | 'ocorrencias'
const POR_VEZ = 40

export default function Operacoes() {
  const { r, safra, pode } = useDados(), ix = useIndice(), [busca, setBusca] = useSearchParams()
  const ver = (busca.get('ver') as Ver) || 'abertas', [pessoa, setPessoa] = useState(r.usuario.papel === 'operador' ? r.usuario.id : ''), [tipo, setTipo] = useState('')
  const [nova, setNova] = useState<'operacao' | 'ocorrencia' | null>(null), [oc, setOc] = useState<Ocorrencia | null>(null), [mostrar, setMostrar] = useState(POR_VEZ)

  const passa = (o: Operacao) => (!pessoa || o.operadorId === pessoa || (pessoa === r.usuario.id && !o.operadorId)) && (!tipo || o.tipo === tipo)
  const abertas = ix.abertas.filter(passa), semana = somarDias(ix.hoje, 7), quinzena = somarDias(ix.hoje, 14)
  const feitas = r.operacoes.filter((o) => foiFeita(o) && passa(o)).sort((a, b) => b.concluidaEm!.localeCompare(a.concluidaEm!))
  const validar = feitas.filter((o) => o.situacao === 'concluida'), validadas = feitas.filter((o) => o.situacao === 'validada'), ocs = r.ocorrencias, ocAbertas = ocs.filter((o) => o.situacao === 'aberta')
  const grupos: [string, Operacao[]][] = [
    ['Em andamento', abertas.filter((o) => o.situacao === 'em_andamento')],
    ['Atrasadas', abertas.filter((o) => ix.atrasadas.includes(o))],
    ['Próximos 14 dias', abertas.filter((o) => o.situacao === 'planejada' && o.dataPrevista >= ix.hoje && o.dataPrevista <= quinzena)],
    ['Mais adiante', abertas.filter((o) => o.situacao === 'planejada' && o.dataPrevista > quinzena)],
  ]
  const baixar = () =>
    csv(`operacoes-${safra?.nome.replace('/', '-') ?? 'safra'}`, [
      ['Talhão', 'Operação', 'Tipo', 'Situação', 'Prevista', 'Concluída', 'Área (ha)', 'Máquina', 'Responsável', 'Horas', 'Diesel (L)', 'Insumos', ...(r.veValores ? ['Custo (R$)'] : [])],
      ...r.operacoes.map((o) => [
        ix.area.get(o.areaId)?.nome, o.titulo, TIPOS_OPERACAO[o.tipo as keyof typeof TIPOS_OPERACAO], { planejada: 'Planejada', em_andamento: 'Em andamento', concluida: 'Concluída', validada: 'Validada' }[o.situacao],
        o.dataPrevista, o.concluidaEm?.slice(0, 10), o.areaFeitaHa ?? o.areaPrevistaHa, ix.maquina.get(o.maquinaId ?? '')?.nome, ix.pessoa.get(o.operadorId ?? '')?.nome, o.horas, o.combustivelL,
        o.insumos.map((i) => `${ix.produto.get(i.produtoId)?.nome} ${String(i.usado ?? i.doseHa * o.areaPrevistaHa).replace('.', ',')} ${ix.produto.get(i.produtoId)?.unidade}`).join(', '),
        ...(r.veValores ? [foiFeita(o) ? Math.round(custoOperacao(o) * 100) / 100 : null] : []),
      ]),
    ])

  return (
    <>
      <Faixa
        foto="operacoes"
        titulo="Operações"
        sub="Do planejamento à conferência, com insumos, máquina e custo de cada serviço."
        numeros={[
          [n0(ix.abertas.filter((o) => o.situacao === 'em_andamento').length), 'em andamento'],
          [n0(ix.atrasadas.length), ix.atrasadas.length === 1 ? 'atrasada' : 'atrasadas'],
          [n0(ix.abertas.filter((o) => o.situacao === 'planejada' && o.dataPrevista >= ix.hoje && o.dataPrevista <= semana).length), 'nos próximos 7 dias'],
          [n0(r.operacoes.filter((o) => o.situacao === 'concluida').length), 'para validar'],
        ]}
      />
      <div className="conteudo">
        <div className="barra">
          <Opcoes<Ver>
            rotulo="O que mostrar"
            valor={ver}
            mudar={(v) => { setBusca(v === 'abertas' ? {} : { ver: v }, { replace: true }); setMostrar(POR_VEZ) }}
            itens={[['abertas', 'Em aberto'], ['validar', `Para validar${validar.length ? ` (${validar.length})` : ''}`], ['feitas', 'Validadas'], ['ocorrencias', `Ocorrências${ocAbertas.length ? ` (${ocAbertas.length})` : ''}`]]}
          />
          <div className="linha quebra">
            {ver !== 'ocorrencias' && (
              <>
                <select className="filtro" aria-label="Responsável" value={pessoa} onChange={(e) => setPessoa(e.target.value)}>
                  <option value="">Toda a equipe</option>
                  {r.equipe.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
                <select className="filtro" aria-label="Tipo de operação" value={tipo} onChange={(e) => setTipo(e.target.value)}>
                  <option value="">Todos os tipos</option>
                  {Object.entries(TIPOS_OPERACAO).map(([k, n]) => (
                    <option key={k} value={k}>
                      {n}
                    </option>
                  ))}
                </select>
                <button className="bt claro" onClick={baixar}>
                  <Download size={16} />
                  Baixar planilha
                </button>
              </>
            )}
            {ver === 'ocorrencias'
              ? pode('monitorar') && (
                  <button className="bt" onClick={() => setNova('ocorrencia')}>
                    <Plus size={17} />
                    Registrar ocorrência
                  </button>
                )
              : pode('operar') && (
                  <button className="bt" onClick={() => setNova('operacao')} disabled={!ix.talhoes.length || !r.safraId}>
                    <Plus size={17} />
                    Planejar operação
                  </button>
                )}
          </div>
        </div>

        {ver === 'abertas' &&
          (abertas.length ? (
            grupos
              .filter(([, l]) => l.length)
              .map(([titulo, l]) => (
                <Secao key={titulo} titulo={titulo} sub={`${plural(l.length, 'operação', 'operações')}, ${n0(l.reduce((s, o) => s + o.areaPrevistaHa, 0))} ha`}>
                  <ul className="lista">
                    {l.map((o) => (
                      <LinhaOperacao key={o.id} o={o} />
                    ))}
                  </ul>
                </Secao>
              ))
          ) : (
            <Vazio
              titulo={pessoa || tipo ? 'Nada em aberto com estes filtros' : 'Nenhuma operação em aberto'}
              acao={
                pessoa || tipo ? (
                  <button className="bt claro" onClick={() => { setPessoa(''); setTipo('') }}>
                    Limpar filtros
                  </button>
                ) : undefined
              }
            >
              {!pessoa && !tipo && (ix.talhoes.length ? 'Planeje a próxima aplicação, plantio ou colheita.' : 'Desenhe os talhões no mapa para começar a planejar.')}
            </Vazio>
          ))}

        {ver === 'validar' && (
          <Secao titulo="Para validar" sub="Confira área, insumos e horas antes de fechar o custo do talhão. Toque no nome para ver os detalhes ou corrigir.">
            <Lista l={validar} vazio="Tudo conferido" />
          </Secao>
        )}
        {ver === 'feitas' && (
          <Secao titulo="Validadas" sub={plural(validadas.length, 'operação nesta safra', 'operações nesta safra')}>
            <Lista l={validadas.slice(0, mostrar)} vazio="Nenhuma operação validada com estes filtros" />
            {validadas.length > mostrar && (
              <button className="bt claro mais-itens" onClick={() => setMostrar(mostrar + POR_VEZ)}>
                Mostrar mais {Math.min(POR_VEZ, validadas.length - mostrar)}
              </button>
            )}
          </Secao>
        )}
        {ver === 'ocorrencias' && (
          <Secao titulo="Ocorrências" sub="O que foi visto no campo, com foto e local no mapa.">
            {ocs.length ? (
              <ul className="lista">
                {[...ocAbertas, ...ocs.filter((o) => o.situacao === 'resolvida')].map((o) => (
                  <LinhaOcorrencia key={o.id} o={o} abrir={() => setOc(o)} />
                ))}
              </ul>
            ) : (
              <Vazio titulo="Nenhuma ocorrência registrada">Pragas, doenças, falhas de plantio e danos do clima aparecem aqui e no mapa.</Vazio>
            )}
          </Secao>
        )}
      </div>
      {nova === 'operacao' && <NovaOperacao fechar={() => setNova(null)} />}
      {nova === 'ocorrencia' && <NovaOcorrencia fechar={() => setNova(null)} />}
      {oc && <VerOcorrencia o={oc} fechar={() => setOc(null)} />}
    </>
  )
}

const Lista = ({ l, vazio }: { l: Operacao[]; vazio: string }) =>
  l.length ? (
    <ul className="lista">
      {l.map((o) => (
        <LinhaOperacao key={o.id} o={o} />
      ))}
    </ul>
  ) : (
    <Vazio titulo={vazio} />
  )
