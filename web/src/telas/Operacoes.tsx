import { Clock, Download, Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { TIPOS_OPERACAO } from '../../../shared/nomes.ts'
import { somarDias } from '../../../shared/regras.ts'
import { csv, Faixa, Opcoes, Secao, Silhueta, useAbrirPorLink, Vazio } from '../comp/base.tsx'
import { Comeco } from '../comp/comeco.tsx'
import { Horas, IconeTempo, useClima } from '../comp/clima.tsx'
import { LinhaOcorrencia, NovaOcorrencia, VerOcorrencia } from '../comp/ocorrencia.tsx'
import { AcoesOperacao, custoOperacao, foiFeita, LinhaOperacao, NovaOperacao, VerOperacao } from '../comp/operacao.tsx'
import { Cartao, FotoCartao, fotoMaquina, fotoServico, Medida } from '../comp/vidro.tsx'
import { corArea, useDados, useIndice } from '../dados.tsx'
import { data, fino, ha as txtHa, n0, plural, quando, semana as diaSemana } from '../formato.ts'
import { janelaDoDia, melhorJanela, proximas } from '../previsao.ts'
import type { Ocorrencia, Operacao } from '../tipos.ts'

type Ver = 'abertas' | 'validar' | 'feitas' | 'ocorrencias'
const POR_VEZ = 40
const COMECO: [string, string, string, string][] = [
  ['Preparo de solo', 'maquinas', 'preparo', 'Gradagem, descompactação e correção.'],
  ['Plantio', 'maquina-plantadeira', 'plantio', 'Semente, adubo na linha e população.'],
  ['Adubação', 'maquina-distribuidor', 'adubacao', 'Cobertura na dose de cada talhão.'],
  ['Pulverização', 'maquina-pulverizador', 'pulverizacao', 'Com o melhor horário para aplicar.'],
  ['Colheita', 'maquina-colheitadeira', 'colheita', 'Área colhida, horas e diesel.'],
]

export default function Operacoes() {
  const { r, safra, pode } = useDados(),
    ix = useIndice(),
    [busca, setBusca] = useSearchParams()
  const ver = (busca.get('ver') as Ver) || 'abertas',
    [pessoa, setPessoa] = useState(r.usuario.papel === 'operador' ? r.usuario.id : ''),
    [tipo, setTipo] = useState('')
  const [nova, setNova] = useState<keyof typeof TIPOS_OPERACAO | 'operacao' | 'ocorrencia' | null>(null),
    [oc, setOc] = useState<Ocorrencia | null>(null),
    [mostrar, setMostrar] = useState(POR_VEZ),
    [dia, setDia] = useState(''),
    [longe, setLonge] = useState(12),
    [aberta, setAberta] = useState('')
  useAbrirPorLink('op', setAberta)
  const daBusca = r.operacoes.find(o => o.id === aberta),
    novata = !r.operacoes.length,
    falta = !ix.talhoes.length ? 'talhoes' : !r.safraId ? 'safra' : ''

  const passa = (o: Operacao) =>
    (!pessoa || o.operadorId === pessoa || (pessoa === r.usuario.id && !o.operadorId)) && (!tipo || o.tipo === tipo)
  const abertas = ix.abertas.filter(o => passa(o) && (!dia || diaDe(o, ix.hoje) === dia)),
    agora = ix.abertas.filter(o => o.situacao === 'em_andamento'),
    semana = somarDias(ix.hoje, 7),
    quinzena = somarDias(ix.hoje, 14)
  const feitas = r.operacoes.filter(o => foiFeita(o) && passa(o)).sort((a, b) => b.concluidaEm!.localeCompare(a.concluidaEm!))
  const validar = feitas.filter(o => o.situacao === 'concluida'),
    validadas = feitas.filter(o => o.situacao === 'validada'),
    ocs = r.ocorrencias,
    ocAbertas = ocs.filter(o => o.situacao === 'aberta')
  const grupos: [string, Operacao[]][] = [
    // Uma só já aparece inteira no cartão com foto.
    ['Em andamento', agora.length > 1 ? abertas.filter(o => o.situacao === 'em_andamento') : []],
    ['Atrasadas', abertas.filter(o => ix.atrasadas.includes(o))],
    ['Próximos 14 dias', abertas.filter(o => o.situacao === 'planejada' && o.dataPrevista >= ix.hoje && o.dataPrevista <= quinzena)],
    ['Mais adiante', abertas.filter(o => o.situacao === 'planejada' && o.dataPrevista > quinzena)],
  ]
  const baixar = () =>
    csv(`operacoes-${safra?.nome.replace('/', '-') ?? 'safra'}`, [
      [
        'Talhão',
        'Operação',
        'Tipo',
        'Situação',
        'Prevista',
        'Concluída',
        'Área (ha)',
        'Máquina',
        'Responsável',
        'Horas',
        'Diesel (L)',
        'Insumos',
        ...(r.veValores ? ['Custo (R$)'] : []),
      ],
      ...r.operacoes.map(o => [
        ix.area.get(o.areaId)?.nome,
        o.titulo,
        TIPOS_OPERACAO[o.tipo as keyof typeof TIPOS_OPERACAO],
        { planejada: 'Planejada', em_andamento: 'Em andamento', concluida: 'Concluída', validada: 'Validada' }[o.situacao],
        o.dataPrevista,
        o.concluidaEm?.slice(0, 10),
        o.areaFeitaHa ?? o.areaPrevistaHa,
        ix.maquina.get(o.maquinaId ?? '')?.nome,
        ix.pessoa.get(o.operadorId ?? '')?.nome,
        o.horas,
        o.combustivelL,
        o.insumos
          .map(
            i =>
              `${ix.produto.get(i.produtoId)?.nome} ${String(i.usado ?? i.doseHa * o.areaPrevistaHa).replace('.', ',')} ${ix.produto.get(i.produtoId)?.unidade}`,
          )
          .join(', '),
        ...(r.veValores ? [foiFeita(o) ? Math.round(custoOperacao(o) * 100) / 100 : null] : []),
      ]),
    ])

  return (
    <>
      <Faixa
        foto="operacoes"
        titulo="Operações"
        sub={`Do planejamento à conferência, com insumos, máquina ${r.veValores ? 'e custo' : 'e horas'} de cada serviço.`}
        numeros={[
          [n0(ix.abertas.filter(o => o.situacao === 'em_andamento').length), 'em andamento'],
          [n0(ix.atrasadas.length), ix.atrasadas.length === 1 ? 'atrasada' : 'atrasadas'],
          [
            n0(ix.abertas.filter(o => o.situacao === 'planejada' && o.dataPrevista >= ix.hoje && o.dataPrevista <= semana).length),
            'nos próximos 7 dias',
          ],
          [n0(r.operacoes.filter(o => o.situacao === 'concluida').length), 'para validar'],
        ]}
      />
      {daBusca && <VerOperacao o={daBusca} fechar={() => setAberta('')} />}
      <div className="conteudo">
        {r.safraId && ix.talhoes.length > 0 && !novata && (
          <div className="ao-vivo">
            <AoVivo o={agora[0] ?? ix.abertas.find(o => o.situacao === 'planejada')} planejar={() => setNova('operacao')} />
            <Semana
              dia={dia}
              mudar={d => {
                setDia(d)
                setBusca({}, { replace: true })
              }}
            />
          </div>
        )}
        <div className="barra">
          <Opcoes<Ver>
            rotulo="O que mostrar"
            valor={ver}
            mudar={v => {
              setBusca(v === 'abertas' ? {} : { ver: v }, { replace: true })
              setMostrar(POR_VEZ)
            }}
            itens={[
              ['abertas', 'Em aberto'],
              ['validar', `Para validar${validar.length ? ` (${validar.length})` : ''}`],
              ['feitas', 'Validadas'],
              ['ocorrencias', `Ocorrências${ocAbertas.length ? ` (${ocAbertas.length})` : ''}`],
            ]}
          />
          <div className="linha quebra">
            {ver !== 'ocorrencias' && !novata && (
              <>
                <select className="filtro" aria-label="Responsável" value={pessoa} onChange={e => setPessoa(e.target.value)}>
                  <option value="">Toda a equipe</option>
                  {r.equipe.map(p => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
                <select className="filtro" aria-label="Tipo de operação" value={tipo} onChange={e => setTipo(e.target.value)}>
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
              : pode('operar') &&
                !falta && (
                  <button className="bt" onClick={() => setNova('operacao')}>
                    <Plus size={17} />
                    Planejar operação
                  </button>
                )}
          </div>
        </div>

        {ver === 'abertas' && dia && (
          <p className="linha quebra">
            <Medida cor="var(--canola)">{`Só o que está marcado para ${quando(dia)}`}</Medida>
            <button className="link" onClick={() => setDia('')}>
              Mostrar todas
            </button>
          </p>
        )}
        {novata && ver !== 'ocorrencias' && (
          <Comeco
            titulo={
              falta === 'talhoes'
                ? 'Desenhe os talhões e planeje o primeiro serviço'
                : falta
                  ? 'Crie a safra e planeje o primeiro serviço'
                  : pode('operar')
                    ? 'Qual serviço vem primeiro?'
                    : 'Nenhum serviço planejado ainda'
            }
            texto="Cada serviço guarda talhão, máquina, insumos e horas. Quando termina, o estoque baixa e o custo entra no talhão sozinho."
            itens={COMECO.map(([titulo, foto, tipo, texto]) => ({
              titulo,
              foto,
              texto,
              tocar: pode('operar') && !falta ? () => setNova(tipo as keyof typeof TIPOS_OPERACAO) : undefined,
            }))}
            acao={
              falta === 'talhoes' ? (
                <Link className="bt" to="/">
                  Abrir o mapa
                </Link>
              ) : falta ? (
                <Link className="bt" to="/safra">
                  Criar safra
                </Link>
              ) : undefined
            }
          />
        )}
        {ver === 'abertas' &&
          !novata &&
          (abertas.length > (agora.length === 1 && abertas.includes(agora[0]) ? 1 : 0) ? (
            grupos
              .filter(([, l]) => l.length)
              .map(([titulo, l]) => (
                <Secao
                  key={titulo}
                  titulo={titulo}
                  sub={`${plural(l.length, 'operação', 'operações')}, ${txtHa(l.reduce((s, o) => s + o.areaPrevistaHa, 0))} ha`}
                >
                  <ul className="lista">
                    {(titulo === 'Mais adiante' ? l.slice(0, longe) : l).map(o => (
                      <LinhaOperacao key={o.id} o={o} />
                    ))}
                  </ul>
                  {titulo === 'Mais adiante' && l.length > longe && (
                    <button className="bt claro mais-itens" onClick={() => setLonge(l.length)}>
                      Mostrar as outras {l.length - longe}
                    </button>
                  )}
                </Secao>
              ))
          ) : (
            <Vazio
              titulo={pessoa || tipo || dia ? 'Nada em aberto com estes filtros' : 'Nenhuma outra operação em aberto'}
              acao={
                pessoa || tipo || dia ? (
                  <button
                    className="bt claro"
                    onClick={() => {
                      setPessoa('')
                      setTipo('')
                      setDia('')
                    }}
                  >
                    Limpar filtros
                  </button>
                ) : undefined
              }
            >
              {!pessoa &&
                !tipo &&
                !dia &&
                (ix.talhoes.length
                  ? 'Planeje a próxima aplicação, plantio ou colheita.'
                  : 'Desenhe os talhões no mapa para começar a planejar.')}
            </Vazio>
          ))}

        {ver === 'validar' && !novata && (
          <Secao
            titulo="Para validar"
            sub="Confira área, insumos e horas antes de fechar o custo do talhão. Toque no nome para ver os detalhes ou corrigir."
          >
            <Lista l={validar} vazio="Tudo conferido" />
          </Secao>
        )}
        {ver === 'feitas' && !novata && (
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
                {[...ocAbertas, ...ocs.filter(o => o.situacao === 'resolvida')].map(o => (
                  <LinhaOcorrencia key={o.id} o={o} abrir={() => setOc(o)} />
                ))}
              </ul>
            ) : (
              <Vazio foto="talhao" titulo="Nenhuma ocorrência registrada">
                Pragas, doenças, falhas de plantio e danos do clima aparecem aqui e no mapa.
              </Vazio>
            )}
          </Secao>
        )}
      </div>
      {nova && nova !== 'ocorrencia' && <NovaOperacao tipo={nova === 'operacao' ? undefined : nova} fechar={() => setNova(null)} />}
      {nova === 'ocorrencia' && <NovaOcorrencia fechar={() => setNova(null)} />}
      {oc && <VerOcorrencia o={oc} fechar={() => setOc(null)} />}
    </>
  )
}

/** Dia em que a operação entra na agenda: o que atrasou precisa ser feito hoje. */
const diaDe = (o: Operacao, hoje: string) => (o.situacao === 'em_andamento' || o.dataPrevista < hoje ? hoje : o.dataPrevista)
const duracao = (h: number) =>
  h < 1
    ? `${Math.max(1, Math.round(h * 60))} min`
    : `${Math.floor(h)} h${Math.round((h % 1) * 60) >= 5 ? ` ${Math.round((h % 1) * 60)} min` : ''}`

/** O serviço que está acontecendo agora ou, se nada começou, o próximo da fila. */
function AoVivo({ o, planejar }: { o?: Operacao; planejar(): void }) {
  const ix = useIndice(),
    { pode } = useDados(),
    [ver, setVer] = useState(false),
    [agora, setAgora] = useState(Date.now)
  useEffect(() => {
    const t = setInterval(() => setAgora(Date.now()), 30_000)
    return () => clearInterval(t)
  }, [])
  if (!o)
    return (
      <section className="vivo escuro">
        <FotoCartao nome="maquina-trator" sizes="(max-width: 1080px) 100vw, 760px" />
        <div className="vivo-pe">
          <h2>Nada marcado para o campo</h2>
          <p>Planeje a próxima aplicação, plantio ou adubação. O insumo sai do estoque quando o serviço termina.</p>
          {pode('operar') && (
            <button className="bt" onClick={planejar}>
              <Plus size={17} />
              Planejar operação
            </button>
          )}
        </div>
      </section>
    )
  const m = ix.maquina.get(o.maquinaId ?? ''),
    a = ix.area.get(o.areaId),
    p = ix.pessoa.get(o.operadorId ?? ''),
    andando = o.situacao === 'em_andamento'
  const passou = andando && o.iniciadaEm ? Math.max(0, (agora - Date.parse(o.iniciadaEm)) / 3_600_000) : 0,
    previsto = m?.horasSafra ? o.areaPrevistaHa / (m.haSafra / m.horasSafra) : 0
  const itens: [string, string][] = [
    [fino(o.areaPrevistaHa), 'hectares'],
    ...(previsto ? [[duracao(previsto), 'de serviço, pelo ritmo da máquina'] as [string, string]] : []),
    [String(o.insumos.length || 'nenhum'), o.insumos.length > 1 ? 'insumos na receita' : 'insumo na receita'],
  ]
  return (
    <section className="vivo escuro">
      <FotoCartao nome={m ? fotoMaquina(m) : fotoServico(o.tipo)} sizes="(max-width: 1080px) 100vw, 760px" />
      <header>
        <Medida cor={andando ? '#8fe07a' : o.dataPrevista < ix.hoje ? '#ff8a66' : '#f2cf3a'} className={andando ? 'viva' : ''}>
          {andando
            ? 'no campo agora'
            : o.dataPrevista < ix.hoje
              ? `atrasada ${quando(o.dataPrevista)}`
              : `a próxima, ${quando(o.dataPrevista)}`}
        </Medida>
        {andando && !!passou && <Medida Icone={Clock}>{`há ${duracao(passou)}`}</Medida>}
      </header>
      <div className="vivo-pe">
        <div className="linha entre fim-linha">
          <div>
            <h2>{o.titulo}</h2>
            <p>{[a && `Talhão ${a.nome}`, m?.nome, p?.nome].filter(Boolean).join(', ')}</p>
          </div>
          {a && <Silhueta area={a} cor={corArea(a, ix)} tam={74} contorno="#fff" />}
        </div>
        {andando && previsto > 0 && (
          <div className="trilho grosso" role="img" aria-label={`Passaram ${duracao(passou)} de cerca de ${duracao(previsto)}`}>
            <i style={{ width: `${Math.min(100, (passou / previsto) * 100)}%` }} />
          </div>
        )}
        <div className="linha quebra entre">
          <dl className="tres-numeros">
            {itens.map(([v, t]) => (
              <div key={t}>
                <dd>{v}</dd>
                <dt>{t}</dt>
              </div>
            ))}
          </dl>
          <span className="linha">
            <button className="bt vidrado p" onClick={() => setVer(true)}>
              Ver detalhes
            </button>
            <AcoesOperacao o={o} />
          </span>
        </div>
      </div>
      {ver && <VerOperacao o={o} fechar={() => setVer(false)} />}
    </section>
  )
}

/** Sete dias com o que há para fazer e se o tempo deixa. */
function Semana({ dia, mudar }: { dia: string; mudar(d: string): void }) {
  const ix = useIndice(),
    { data: c } = useClima(),
    h = c && proximas(c, 48),
    j = h && melhorJanela(h)
  const dias = Array.from({ length: 7 }, (_, i) => {
    const d = somarDias(ix.hoje, i),
      l = ix.abertas.filter(o => diaDe(o, ix.hoje) === d),
      t = c?.dias.find(x => x.data === d),
      janela = c && janelaDoDia(c, d),
      aplica = l.some(o => o.tipo === 'pulverizacao')
    return {
      d,
      l,
      t,
      ha: l.reduce((s, o) => s + o.areaPrevistaHa, 0),
      alerta: aplica && janela ? (janela.bom ? 'bom' : 'ruim') : null,
      janela,
    }
  })
  const semHora = dias.filter(x => x.alerta === 'ruim').length
  return (
    <Cartao titulo="Sua semana" para="/clima" className="semana-op">
      <div className="bolhas sete">
        {dias.map((x, i) => (
          <button
            key={x.d}
            aria-pressed={dia === x.d}
            onClick={() => mudar(dia === x.d ? '' : x.d)}
            title={`${data(x.d)}: ${plural(x.l.length, 'operação', 'operações')}${x.alerta ? `, ${x.janela!.texto}` : ''}`}
          >
            <span>{i ? diaSemana(x.d) : 'hoje'}</span>
            {x.t ? <IconeTempo codigo={x.t.codigo} tam={21} /> : <i className="sem-icone" />}
            <b>{x.l.length || '–'}</b>
            <small>{x.ha ? `${txtHa(x.ha)} ha` : 'livre'}</small>
            <i className="ponto-dia" data-estado={x.alerta ?? undefined} />
          </button>
        ))}
      </div>
      <ul className="legenda legenda-linha">
        <li>
          <i className="ponto cond-boa" />
          <span>tem horário bom para pulverizar</span>
        </li>
        <li>
          <i className="ponto cond-ruim" />
          <span>o tempo não deixa</span>
        </li>
      </ul>
      {h && (
        <div className="tempo-pulveriza">
          <p>
            <b>{j ? `Melhor horário: ${j}` : 'Sem horário bom para pulverizar em 48 horas'}</b>
            <small>
              {semHora
                ? `${plural(semHora, 'dia', 'dias')} com aplicação marcada e tempo ruim. Vale adiantar ou adiar.`
                : dias.some(x => x.alerta)
                  ? 'As aplicações da semana têm horário bom.'
                  : 'Nenhuma aplicação marcada para esta semana.'}
            </small>
          </p>
          <Horas hs={h} />
          <p className="linha entre fraco">
            <span>agora</span>
            <span>daqui a 48 horas</span>
          </p>
        </div>
      )}
    </Cartao>
  )
}

const Lista = ({ l, vazio }: { l: Operacao[]; vazio: string }) =>
  l.length ? (
    <ul className="lista">
      {l.map(o => (
        <LinhaOperacao key={o.id} o={o} />
      ))}
    </ul>
  ) : (
    <Vazio titulo={vazio} />
  )
