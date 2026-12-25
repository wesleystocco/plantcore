// Ordens de serviço: linha da lista, detalhes, planejamento, edição e conclusão.
import { Check, Play, ShieldCheck, WifiOff } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { TIPOS_OPERACAO } from '../../../shared/nomes.ts'
import { diasEntre, somarDias } from '../../../shared/regras.ts'
import { corArea, useAgir, useChave, useDados, useIndice } from '../dados.tsx'
import { data, dataAno, digitado, fino, lerNumero, n1, plural, qtd, quando, reais } from '../formato.ts'
import { janelaDoDia } from '../previsao.ts'
import type { Operacao } from '../tipos.ts'
import { BotaoSeguro, Gaveta, Selo, Silhueta } from './base.tsx'
import { useClima } from './clima.tsx'
import { type Campo, Formulario } from './formulario.tsx'
import { fotoServico } from './vidro.tsx'

export const custoOperacao = (o: Operacao) =>
  (o.custoInsumos ?? 0) + (o.custoMaquina ?? 0) + (o.custoCombustivel ?? 0) + (o.custoMaoObra ?? 0)
export const foiFeita = (o: Operacao) => o.situacao === 'concluida' || o.situacao === 'validada'

/** Previsão para o dia da pulverização. Fora dos sete dias previstos não mostra nada. */
function HorarioPulverizar({ dia }: { dia: string }) {
  const { data: c } = useClima(),
    j = c && janelaDoDia(c, dia)
  return j ? <span className={j.bom ? 'pos' : 'neg'}>{j.texto}</span> : null
}

/** Quem pode executar: o operador só mexe no que é dele ou está sem dono. */
function useExecutar(o: Operacao) {
  const { r, pode } = useDados()
  return pode('executar') && (r.usuario.papel !== 'operador' || !o.operadorId || o.operadorId === r.usuario.id)
}

export function AcoesOperacao({ o }: { o: Operacao }) {
  const ix = useIndice(),
    { pode } = useDados(),
    { agir, ocupado } = useAgir(),
    executa = useExecutar(o),
    [concluir, setConcluir] = useState(false)
  const resumo = `${o.titulo}, ${ix.area.get(o.areaId)?.nome}`
  return (
    <>
      {o.situacao === 'planejada' && executa && (
        <button
          className="bt claro p"
          disabled={ocupado}
          onClick={() => agir('iniciarOperacao', { id: o.id, em: new Date().toISOString() }, resumo, 'Operação iniciada.')}
        >
          <Play size={15} />
          Iniciar
        </button>
      )}
      {o.situacao === 'em_andamento' && executa && (
        <button className="bt p" onClick={() => setConcluir(true)}>
          <Check size={16} />
          Concluir
        </button>
      )}
      {o.situacao === 'concluida' && !o.pendente && pode('operar') && (
        <button
          className="bt claro p"
          disabled={ocupado}
          onClick={() => agir('validarOperacao', { id: o.id }, resumo, 'Operação validada.')}
        >
          <ShieldCheck size={16} />
          Validar
        </button>
      )}
      {concluir && <Concluir o={o} fechar={() => setConcluir(false)} />}
    </>
  )
}

export function LinhaOperacao({ o, semTalhao }: { o: Operacao; semTalhao?: boolean }) {
  const ix = useIndice(),
    { r } = useDados(),
    [ver, setVer] = useState(false)
  const a = ix.area.get(o.areaId),
    feita = foiFeita(o),
    atrasada = o.situacao === 'planejada' && o.dataPrevista < ix.hoje
  const detalhes = [
    `${fino(o.areaFeitaHa ?? o.areaPrevistaHa)} ha`,
    o.maquinaId && ix.maquina.get(o.maquinaId)?.nome,
    o.operadorId && ix.pessoa.get(o.operadorId)?.nome,
  ].filter(Boolean)
  return (
    <li className={`linha-op ${semTalhao ? 'simples' : ''} ${feita ? 'feita' : ''}`}>
      {!semTalhao && <Silhueta area={a} cor={corArea(a, ix)} />}
      <div className="cresce oper">
        <button onClick={() => setVer(true)}>
          <b>{o.titulo}</b>
        </button>
        {o.prioridade === 'alta' && !feita && <Selo tipo="atencao">prioridade</Selo>}
        <div className="fraco">
          {!semTalhao && a && (
            <>
              <Link to={`/talhao/${o.areaId}`} className="link">
                {a.nome}
              </Link>
              {', '}
            </>
          )}
          {detalhes.join(', ')}
          {o.tipo === 'pulverizacao' && o.situacao === 'planejada' && (
            <small className="horario">
              <HorarioPulverizar dia={atrasada ? ix.hoje : o.dataPrevista} />
            </small>
          )}
        </div>
      </div>
      <ul className="receita">
        {o.insumos.slice(0, 3).map(i => {
          const p = ix.produto.get(i.produtoId),
            ha = o.areaFeitaHa ?? o.areaPrevistaHa,
            total = feita ? (i.usado ?? 0) : i.doseHa * ha
          return (
            p && (
              <li key={i.produtoId}>
                <span>{p.nome}</span>
                <span className="fraco">{`${fino(feita ? total / (ha || 1) : i.doseHa)} ${p.unidade}/ha`}</span>
                <b>{qtd(total, p.unidade)}</b>
              </li>
            )
          )
        })}
      </ul>
      <div className="quando">
        {feita ? (
          <>
            {data(o.concluidaEm!)}
            {r.veValores && !o.pendente && <div className="fraco">{reais(custoOperacao(o) / (o.areaFeitaHa || 1))}/ha</div>}
          </>
        ) : o.situacao === 'em_andamento' ? (
          <Selo tipo="bom">em andamento</Selo>
        ) : atrasada ? (
          <Selo tipo="ruim">atrasada {quando(o.dataPrevista)}</Selo>
        ) : (
          quando(o.dataPrevista)
        )}
      </div>
      {o.pendente && <WifiOff size={17} aria-label="Aguardando internet para enviar" />}
      <AcoesOperacao o={o} />
      {ver && <VerOperacao o={o} fechar={() => setVer(false)} />}
    </li>
  )
}

export function VerOperacao({ o, fechar }: { o: Operacao; fechar(): void }) {
  const ix = useIndice(),
    { r, pode } = useDados(),
    { agir } = useAgir(),
    [editar, setEditar] = useState(false)
  if (editar) return <EditarOperacao o={o} fechar={fechar} />
  const a = ix.area.get(o.areaId),
    feita = foiFeita(o)
  const pares: [string, React.ReactNode][] = [
    ['Tipo', TIPOS_OPERACAO[o.tipo as keyof typeof TIPOS_OPERACAO]],
    [feita ? 'Área feita' : 'Área prevista', `${fino(o.areaFeitaHa ?? o.areaPrevistaHa)} ha`],
    [feita ? 'Concluída em' : 'Prevista para', dataAno(feita ? o.concluidaEm! : o.dataPrevista)],
    ['Máquina', ix.maquina.get(o.maquinaId ?? '')?.nome ?? 'Não definida'],
    ['Responsável', ix.pessoa.get(o.operadorId ?? '')?.nome ?? 'Não definido'],
  ]
  if (feita) pares.push(['Trabalho', `${n1(o.horas ?? 0)} h, ${n1(o.combustivelL ?? 0)} L de diesel`])
  const custos: [string, number | null][] = [
    ['Insumos', o.custoInsumos],
    ['Máquina', o.custoMaquina],
    ['Diesel', o.custoCombustivel],
    ['Mão de obra', o.custoMaoObra],
  ]
  return (
    <Gaveta foto={fotoServico(o.tipo)} titulo={o.titulo} sub={`Talhão ${a?.nome ?? 'arquivado'}`} fechar={fechar}>
      <div className="meio pilha-v">
        <dl className="pares pares-texto">
          {pares.map(([t, d]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
        {o.obs && <p className="texto">{o.obs}</p>}
        {o.insumos.length > 0 && (
          <div>
            <h3>Insumos</h3>
            <ul className="lista-simples">
              {o.insumos.map(i => {
                const p = ix.produto.get(i.produtoId),
                  un = p?.unidade ?? ''
                return (
                  <li key={i.produtoId}>
                    <div className="cresce">
                      {p?.nome ?? 'Produto excluído'}
                      <small>
                        {feita
                          ? `Dose usada: ${fino((i.usado ?? 0) / (o.areaFeitaHa || 1))} ${un}/ha, planejada: ${fino(i.doseHa)}`
                          : `${fino(i.doseHa)} ${un}/ha`}
                        {i.lotes && `. Lote ${i.lotes}`}
                      </small>
                    </div>
                    {qtd(i.usado ?? i.doseHa * o.areaPrevistaHa, un)}
                  </li>
                )
              })}
            </ul>
          </div>
        )}
        {feita && r.veValores && !o.pendente && (
          <div>
            <h3>Custo</h3>
            <ul className="lista-simples">
              {custos.map(([n, v]) => (
                <li key={n}>
                  <span className="cresce">{n}</span>
                  {reais(v ?? 0)}
                </li>
              ))}
              <li>
                <b className="cresce">Total, {reais(custoOperacao(o) / (o.areaFeitaHa || 1))}/ha</b>
                <b>{reais(custoOperacao(o))}</b>
              </li>
            </ul>
          </div>
        )}
        {o.pendente && <p className="recado">Guardada neste aparelho. Será enviada quando a internet voltar.</p>}
        {o.situacao === 'concluida' && !o.pendente && pode('operar') && (
          <div>
            <BotaoSeguro
              className="bt claro"
              confirmar="Tocar de novo para reabrir"
              fazer={async () => {
                if (
                  await agir('reabrirOperacao', { id: o.id }, o.titulo, 'Operação reaberta. Estoque e horas da máquina foram devolvidos.')
                )
                  fechar()
              }}
            >
              Corrigir conclusão
            </BotaoSeguro>
          </div>
        )}
        {o.situacao === 'em_andamento' && !o.pendente && pode('operar') && (
          <div>
            <BotaoSeguro
              confirmar="Tocar de novo para cancelar"
              fazer={async () => {
                if (await agir('cancelarOperacao', { id: o.id }, o.titulo, 'Operação cancelada.')) fechar()
              }}
            >
              Cancelar operação
            </BotaoSeguro>
          </div>
        )}
      </div>
      <footer>
        {o.situacao === 'planejada' && pode('operar') ? (
          <button className="bt" onClick={() => setEditar(true)}>
            Editar operação
          </button>
        ) : (
          <AcoesOperacao o={o} />
        )}
        <button className="bt claro" onClick={fechar}>
          Fechar
        </button>
      </footer>
    </Gaveta>
  )
}

// ───────────── Conclusão ─────────────
/** O horímetro marca décimos de hora. Só um serviço de minutos pede mais do que isso. */
const emHoras = (v: number) => digitado(+v.toFixed(v < 1 ? 2 : 1))

function Concluir({ o, fechar }: { o: Operacao; fechar(): void }) {
  const ix = useIndice(),
    { enviar, avisar } = useDados(),
    chave = useChave(),
    a = ix.area.get(o.areaId),
    m = ix.maquina.get(o.maquinaId ?? '')
  // Horas: o tempo desde o início, se foi hoje, ou o ritmo médio desta máquina na safra.
  const desde = o.iniciadaEm ? (Date.now() - Date.parse(o.iniciadaEm)) / 3_600_000 : 0
  const ritmo = m?.haSafra ? m.horasSafra / m.haSafra : 0
  const [estimada] = useState(() => (desde > 0.2 && desde < 14 ? desde : ritmo * o.areaPrevistaHa))
  const [ha, setHa] = useState(digitado(o.areaPrevistaHa)),
    [dia, setDia] = useState(ix.hoje),
    [horas, setHoras] = useState(estimada ? emHoras(estimada) : ''),
    [diesel, setDiesel] = useState(''),
    [obs, setObs] = useState('')
  const [ins, setIns] = useState<Record<string, string>>(() =>
    Object.fromEntries(o.insumos.map(i => [i.produtoId, digitado(i.doseHa * o.areaPrevistaHa)])),
  )
  const [erro, setErro] = useState(''),
    [ocupado, setOcupado] = useState(false),
    [mexeu, setMexeu] = useState(false),
    [agora] = useState(() => new Date().toISOString())

  const mudarHa = (v: string) => {
    setHa(v)
    const x = lerNumero(v)
    if (!x || !(x > 0)) return
    setIns(Object.fromEntries(o.insumos.map(i => [i.produtoId, digitado(i.doseHa * x)])))
    if (estimada && horas === emHoras(estimada * ((lerNumero(ha) || o.areaPrevistaHa) / o.areaPrevistaHa)))
      setHoras(emHoras(estimada * (x / o.areaPrevistaHa)))
  }
  const enviarForm = async (e: FormEvent) => {
    e.preventDefault()
    if (ocupado) return
    setErro('')
    const areaFeitaHa = lerNumero(ha),
      h = lerNumero(horas),
      combustivelL = diesel.trim() ? lerNumero(diesel) : 0
    const insumos = o.insumos.map(i => ({ produtoId: i.produtoId, quantidade: lerNumero(ins[i.produtoId] || '0') ?? 0 }))
    if (!areaFeitaHa || !(areaFeitaHa > 0)) return setErro('Informe a área feita.')
    if (h == null || Number.isNaN(h)) return setErro('Informe as horas trabalhadas.')
    if (combustivelL == null || Number.isNaN(combustivelL) || insumos.some(i => Number.isNaN(i.quantidade)))
      return setErro('Confira os números informados.')
    if (!dia || dia > ix.hoje) return setErro('Informe o dia em que a operação terminou, até hoje.')
    const dados = {
      id: o.id,
      em: dia === ix.hoje ? agora : new Date(`${dia}T12:00:00`).toISOString(),
      areaFeitaHa,
      horas: h,
      combustivelL,
      insumos,
      obs,
    }
    setOcupado(true)
    try {
      const x = await enviar('concluirOperacao', dados, `${o.titulo}, ${a?.nome}`, chave(dados))
      if (!x?.naFila)
        avisar(
          x.semSaldo?.length
            ? `Operação concluída. Faltou saldo de ${x.semSaldo.join(' e ')}: confira o estoque.`
            : 'Operação concluída. Estoque e custos atualizados.',
        )
      fechar()
    } catch (x) {
      setErro((x as Error).message)
      setOcupado(false)
    }
  }
  const numero = (k: string, rotulo: string, v: string, mudar: (s: string) => void, sufixo: string, dica?: string) => (
    <div className="campo meio-campo">
      <label htmlFor={k}>{rotulo}</label>
      <div className="com-sufixo">
        <input id={k} className="entrada" inputMode="decimal" autoComplete="off" value={v} onChange={e => mudar(e.target.value)} />
        <span>{sufixo}</span>
      </div>
      {dica && <small>{dica}</small>}
    </div>
  )
  return (
    <Gaveta foto={fotoServico(o.tipo)} titulo="Concluir operação" sub={`${o.titulo}, talhão ${a?.nome}`} fechar={fechar} travada={mexeu}>
      <form className="sem-caixa" noValidate onSubmit={enviarForm} onChange={() => setMexeu(true)}>
        <div className="meio">
          <div className="campos">
            {numero('ha', 'Área feita', ha, mudarHa, 'ha')}
            <div className="campo meio-campo">
              <label htmlFor="dia">Terminou em</label>
              <input id="dia" type="date" className="entrada" max={ix.hoje} value={dia} onChange={e => setDia(e.target.value)} />
            </div>
            {numero('horas', 'Horas trabalhadas', horas, setHoras, 'h', estimada ? 'Estimativa. Corrija se precisar.' : undefined)}
            {numero('diesel', 'Diesel usado', diesel, setDiesel, 'L', 'Em branco conta zero.')}
            {o.insumos.length > 0 && <h3 className="titulo-campos">Insumos usados</h3>}
            {o.insumos.map(i => {
              const p = ix.produto.get(i.produtoId),
                usado = lerNumero(ins[i.produtoId] || '0') || 0
              return (
                <div className="campo" key={i.produtoId}>
                  <label htmlFor={i.produtoId}>{p?.nome}</label>
                  <div className="com-sufixo">
                    <input
                      id={i.produtoId}
                      className="entrada"
                      inputMode="decimal"
                      autoComplete="off"
                      value={ins[i.produtoId]}
                      onChange={e => setIns(s => ({ ...s, [i.produtoId]: e.target.value }))}
                    />
                    <span>{p?.unidade}</span>
                  </div>
                  <small>
                    Planejado: {fino(i.doseHa)} {p?.unidade}/ha. Em estoque: {p && qtd(p.saldo, p.unidade)}.
                    {p && usado > p.saldo && <b className="neg"> O uso passa do saldo. A diferença ficará para conferir.</b>}
                  </small>
                </div>
              )
            })}
            <div className="campo">
              <label htmlFor="obs">
                Observações<small> (opcional)</small>
              </label>
              <textarea id="obs" className="entrada" value={obs} onChange={e => setObs(e.target.value)} />
            </div>
            <div role="alert" className="largura-toda">
              {erro && <p className="recado erro">{erro}</p>}
            </div>
          </div>
        </div>
        <footer>
          <button className="bt" disabled={ocupado}>
            {ocupado ? 'Salvando' : 'Concluir operação'}
          </button>
          <button type="button" className="bt claro" onClick={fechar}>
            Cancelar
          </button>
        </footer>
      </form>
    </Gaveta>
  )
}

// ───────────── Planejamento ─────────────
/** Confere, antes de salvar, a carência dos produtos contra a data da colheita e o tempo do dia. */
function Conferir({ v }: { v: any }) {
  const { r } = useDados(),
    ix = useIndice()
  if (!v.dataPrevista) return null
  const ha = ((v.areaIds ?? []) as string[]).reduce((s, id) => s + (ix.area.get(id)?.areaHa ?? 0), 0),
    custoHa = ((v.insumos ?? []) as { produtoId: string; doseHa: number | string }[]).reduce(
      (s, i) => s + (Number(String(i.doseHa).replace(',', '.')) || 0) * (ix.produto.get(i.produtoId)?.custoMedio ?? 0),
      0,
    )
  const avisos = ((v.areaIds ?? []) as string[]).flatMap(id => {
    const k = ix.atual.get(id),
      nome = ix.area.get(id)?.nome,
      preso = ix.carencia.get(id)
    if (v.tipo === 'colheita')
      return preso && preso.ate > v.dataPrevista
        ? [`${nome}: a colheita só está liberada em ${data(preso.ate)}, pela carência de ${preso.produto}.`]
        : []
    if (!k || k.situacao === 'colhido' || k.situacao === 'perdido') return []
    return ((v.insumos ?? []) as { produtoId: string }[]).flatMap(i => {
      const p = ix.produto.get(i.produtoId),
        ate = p?.carenciaDias ? somarDias(v.dataPrevista, p.carenciaDias) : ''
      return ate > k.colheitaPrevista
        ? [`${nome}: a colheita está prevista para ${data(k.colheitaPrevista)}, mas ${p!.nome} exige esperar até ${data(ate)}.`]
        : []
    })
  })
  const dias = diasEntre(ix.hoje, v.dataPrevista)
  return (
    <>
      {v.tipo === 'pulverizacao' && dias >= 0 && dias < 7 && (
        <p className="recado">
          Previsão do tempo para {quando(v.dataPrevista)}: <HorarioPulverizar dia={v.dataPrevista} />
        </p>
      )}
      {r.veValores && ha > 0 && custoHa > 0 && (
        <div className="previa-plano">
          <p className="numero-grande">
            {reais(ha * custoHa)}
            <small>em insumos</small>
          </p>
          <p className="fraco">
            {reais(custoHa)} por hectare em {fino(ha)} ha, pelo custo médio do estoque.
          </p>
        </div>
      )}
      {avisos.length > 0 && (
        <div className="recado atencao">
          {avisos.slice(0, 3).map(t => (
            <p key={t}>{t}</p>
          ))}
          {avisos.length > 3 && <p>E mais {plural(avisos.length - 3, 'aviso', 'avisos')} de carência.</p>}
        </div>
      )}
    </>
  )
}
const EXEMPLO: Record<string, string> = {
  preparo: 'dessecação antes do plantio, gradagem',
  plantio: 'soja a 14 sementes por metro',
  adubacao: 'ureia em cobertura',
  pulverizacao: 'segunda aplicação de fungicida',
  irrigacao: 'lâmina de 12 mm',
  colheita: 'colheita com umidade de 14%',
}
function useCampos(): Campo[] {
  const { r } = useDados()
  return [
    { k: 'titulo', rotulo: 'O que será feito', opcional: true, dica: v => `Exemplo: ${EXEMPLO[v.tipo as string] ?? 'roçada das bordas'}` },
    { k: 'insumos', rotulo: 'Insumos', tipo: 'insumos', opcional: true },
    { k: 'maquinaId', rotulo: 'Máquina', tipo: 'escolha', opcoes: r.maquinas.map(m => [m.id, m.nome]), meia: true, opcional: true },
    {
      k: 'operadorId',
      rotulo: 'Responsável',
      tipo: 'escolha',
      opcoes: r.equipe.filter(p => p.ativo).map(p => [p.id, p.nome]),
      meia: true,
      opcional: true,
    },
    {
      k: 'prioridade',
      rotulo: 'Prioridade',
      tipo: 'escolha',
      opcoes: [
        ['normal', 'Normal'],
        ['alta', 'Alta'],
      ],
      meia: true,
    },
    { k: 'obs', rotulo: 'Orientações', tipo: 'longo', opcional: true },
  ]
}
const comTitulo = (v: any) => ({ ...v, titulo: v.titulo || TIPOS_OPERACAO[v.tipo as keyof typeof TIPOS_OPERACAO] })

export function NovaOperacao({ fechar, areaIds = [], tipo = 'pulverizacao' }: { fechar(): void; areaIds?: string[]; tipo?: string }) {
  const { r } = useDados(),
    ix = useIndice(),
    campos = useCampos()
  return (
    <Formulario
      acao="operacao"
      titulo="Planejar operação"
      sub="Cada talhão escolhido recebe a sua ordem de serviço."
      botao="Planejar operação"
      fechar={fechar}
      inicial={{
        safraId: r.safraId,
        areaIds: areaIds.length || ix.talhoes.length > 1 ? areaIds : ix.talhoes.map(t => t.id),
        dataPrevista: ix.hoje,
        tipo,
        prioridade: 'normal',
      }}
      montar={comTitulo}
      feito={x => (x.ids.length === 1 ? 'Operação planejada.' : `${x.ids.length} operações planejadas.`)}
      campos={[
        { k: 'areaIds', rotulo: 'Talhões', tipo: 'talhoes' },
        { k: 'tipo', rotulo: 'Tipo', tipo: 'escolha', opcoes: Object.entries(TIPOS_OPERACAO), meia: true },
        { k: 'dataPrevista', rotulo: 'Data prevista', tipo: 'data', meia: true },
        ...campos,
      ]}
      previa={v => <Conferir v={v} />}
    />
  )
}
function EditarOperacao({ o, fechar }: { o: Operacao; fechar(): void }) {
  const campos = useCampos()
  return (
    <Formulario
      acao="operacaoEditar"
      titulo="Editar operação"
      sub={TIPOS_OPERACAO[o.tipo as keyof typeof TIPOS_OPERACAO]}
      botao="Salvar"
      feito="Operação salva."
      fechar={fechar}
      inicial={{
        id: o.id,
        tipo: o.tipo,
        areaIds: [o.areaId],
        titulo: o.titulo,
        dataPrevista: o.dataPrevista,
        prioridade: o.prioridade,
        maquinaId: o.maquinaId,
        operadorId: o.operadorId,
        obs: o.obs,
        insumos: o.insumos.map(i => ({ produtoId: i.produtoId, doseHa: texto2(i.doseHa) })),
      }}
      montar={comTitulo}
      campos={[{ k: 'dataPrevista', rotulo: 'Data prevista', tipo: 'data' }, ...campos]}
      previa={v => <Conferir v={{ tipo: o.tipo, areaIds: [o.areaId], ...v }} />}
      perigo={{
        acao: 'cancelarOperacao',
        rotulo: 'Cancelar operação',
        confirmar: 'Tocar de novo para cancelar',
        feito: 'Operação cancelada.',
      }}
    />
  )
}
const texto2 = (v: number) => String(Math.round(v * 1000) / 1000).replace('.', ',')
