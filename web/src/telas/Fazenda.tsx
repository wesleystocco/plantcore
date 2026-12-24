import turfIntersect from '@turf/intersect'
import { ArrowUpRight, Bug, Download, FileUp, PencilLine, RefreshCw, Undo2, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { POSSES, TIPOS_AREA } from '../../../shared/esquemas.ts'
import { areaHa, somarDias } from '../../../shared/regras.ts'
import { Avisos, PrimeirosPassos } from '../comp/avisos.tsx'
import { Foto, Gaveta, Opcoes, Pilha, Silhueta } from '../comp/base.tsx'
import { CAMPOS_AREA, FormArea, FormFazenda } from '../comp/cadastro.tsx'
import { Dias, Horas, melhorJanela, proximas, useClima } from '../comp/clima.tsx'
import { Formulario } from '../comp/formulario.tsx'
import { exportarMapa, lerArquivo } from '../comp/importar.ts'
import Mapa, { type Desenho, type Rotulo } from '../comp/Mapa.tsx'
import { NovaOcorrencia, VerOcorrencia } from '../comp/ocorrencia.tsx'
import { corNdvi, ndviTxt, tendencia } from '../comp/vigor.ts'
import { api, COR_NEUTRA, corArea, useDados, useIndice } from '../dados.tsx'
import { data, n0, n1, plural, quando, reais } from '../formato.ts'
import type { Area, Ocorrencia } from '../tipos.ts'

type Camada = 'cultura' | 'vigor' | 'tarefas' | 'margem'
type Poli = GeoJSON.Polygon | GeoJSON.MultiPolygon
const COR_USO = { propria: '#8fc46a', arrendada: '#f2cf3a', parceria: '#d98a4e', preservacao: '#3c9a63', agua: '#6db3d9', instalacao: '#c9c2b2' }
const COR_TAREFA = { atrasada: '#e0603a', agora: '#8fc46a', semana: '#f2cf3a', depois: '#8b9a90' }
const COR_MARGEM = ['#dcebb0', '#abd37a', '#63b058', '#1f8443']
const PREJUIZO = '#d9482f'

/** Áreas já cadastradas que o novo contorno invade, com os hectares repetidos. */
function invade(g: Poli, areas: Area[], exceto?: string) {
  return areas.flatMap((a) => {
    if (a.id === exceto) return []
    try {
      const x = turfIntersect({ type: 'FeatureCollection', features: [g, a.geometria].map((geometry) => ({ type: 'Feature', properties: {}, geometry })) } as GeoJSON.FeatureCollection<Poli>)
      const ha = x ? areaHa(x.geometry) : 0
      return ha > 0.3 ? [`${a.nome} (${n1(ha)} ha)`] : []
    } catch {
      return []
    }
  })
}
const RecadoInvade = ({ l }: { l: string[] }) => (l.length ? <p className="recado atencao">Este contorno passa por cima de {l.join(', ')}. Confira antes de salvar para não contar a mesma terra duas vezes.</p> : null)

export default function Fazenda() {
  const { r, fazenda, pode, enviar, avisar, recarregar } = useDados(), ix = useIndice(), [busca, setBusca] = useSearchParams()
  const [camada, setCamada] = useState<Camada>((busca.get('ver') as Camada) ?? 'cultura')
  const [desenho, setDesenho] = useState<Desenho>(null), [traco, setTraco] = useState<{ g: GeoJSON.Polygon; ha: number } | null>(null), [sobre, setSobre] = useState<string[]>([])
  const [salvando, setSalvando] = useState(false), [salvas, setSalvas] = useState(0), [ocupado, setOcupado] = useState(false)
  const [oc, setOc] = useState<Ocorrencia | null>(null), [gaveta, setGaveta] = useState<'ocorrencia' | 'exportar' | null>(null), [importados, setImportados] = useState<Awaited<ReturnType<typeof lerArquivo>> | null>(null)
  const arquivo = useRef<HTMLInputElement>(null), desfazer = useRef(() => {})

  const pedida = busca.get('t'), area = pedida ? ix.area.get(pedida) : undefined, ver = busca.get('ver')
  const selecionar = useCallback((id: string | null) => setBusca(id ? { t: id } : {}, { replace: true }), [setBusca])
  useEffect(() => {
    if (ver) setCamada(ver as Camada)
  }, [ver])
  const nome = fazenda?.nome ?? r.org.nome
  useEffect(() => {
    document.title = `${nome} | Plantcore`
  }, [nome])

  // ── Camadas do mapa ──
  const passagens = useMemo(() => [...new Map(r.ndvi.map((n) => [n.data, n.cena]))].sort().reverse(), [r.ndvi])
  const [dia, setDia] = useState(''), diaSat = dia || passagens[0]?.[0], cena = camada === 'vigor' ? (passagens.find((p) => p[0] === diaSat)?.[1] ?? null) : null
  const margens = useMemo(
    () => new Map(r.veValores ? ix.talhoes.flatMap((t) => {
      const ks = ix.ciclos.get(t.id) ?? []
      return ks.length ? [[t.id, ks.reduce((s, k) => s + ix.resultado(k).margem, 0) / t.areaHa] as const] : []
    }) : []),
    [r.veValores, ix],
  )
  const passo = Math.max(...margens.values(), 1) / COR_MARGEM.length
  const rotulos = useMemo(() => {
    const semana = somarDias(ix.hoje, 7), porArea = new Map<string, typeof ix.abertas>()
    for (const o of ix.abertas) porArea.set(o.areaId, [...(porArea.get(o.areaId) ?? []), o])
    const vigor = new Map(r.ndvi.filter((n) => n.data === diaSat).map((n) => [n.areaId, n.media]))
    return Object.fromEntries(r.areas.map((a): [string, Rotulo] => {
      const base = { nome: a.nome, cor: corArea(a, ix) }
      if (a.tipo !== 'talhao') return [a.id, base]
      if (camada === 'vigor') {
        const v = vigor.get(a.id)
        return [a.id, { ...base, cor: v == null ? COR_NEUTRA : corNdvi(v), extra: v == null ? undefined : ndviTxt(v) }]
      }
      if (camada === 'tarefas') {
        const ops = porArea.get(a.id) ?? [], agora = ops.find((o) => o.situacao === 'em_andamento'), p = agora ?? ops[0]
        const estado = !p ? 'depois' : agora ? 'agora' : p.dataPrevista < ix.hoje ? 'atrasada' : p.dataPrevista <= semana ? 'semana' : 'depois'
        return [a.id, { ...base, cor: COR_TAREFA[estado], extra: p && (agora ? 'agora' : quando(p.dataPrevista)) }]
      }
      if (camada === 'margem') {
        const m = margens.get(a.id)
        return [a.id, { ...base, cor: m == null ? COR_NEUTRA : m < 0 ? PREJUIZO : COR_MARGEM[Math.min(COR_MARGEM.length - 1, Math.floor(m / passo))], extra: m == null ? undefined : reais(m) }]
      }
      return [a.id, base]
    }))
  }, [r.areas, r.ndvi, ix, camada, diaSat, margens, passo])
  const abertas = useMemo(() => r.ocorrencias.filter((o) => o.situacao === 'aberta'), [r.ocorrencias])
  const margem = useMemo(() => (innerWidth > 1080 ? { left: 400, right: 430, top: 110, bottom: 90 } : { left: 24, right: 24, top: 84, bottom: 74 }), [])
  const uso = useMemo(() => {
    const soma = (f: (a: Area) => boolean) => r.areas.filter(f).reduce((s, a) => s + a.areaHa, 0)
    return [
      ...(['propria', 'arrendada', 'parceria'] as const).map((p) => ({ nome: `Lavoura ${POSSES[p].toLowerCase()}`, v: soma((a) => a.tipo === 'talhao' && a.posse === p), cor: COR_USO[p] })),
      ...(['preservacao', 'agua', 'instalacao'] as const).map((t) => ({ nome: TIPOS_AREA[t], v: soma((a) => a.tipo === t), cor: COR_USO[t] })),
    ]
  }, [r.areas])

  if (!r.fazendas.length) return <Boasvindas />

  // ── Desenho ──
  const desenhar = () => { selecionar(null); setTraco(null); setSalvas(0); setDesenho({ modo: 'novo' }) }
  const sair = () => { setDesenho(null); setTraco(null); setSobre([]); setSalvando(false) }
  const aoDesenhar = (g: GeoJSON.Polygon | null, ha: number, pronto: boolean) => {
    setTraco(g && ha ? { g, ha } : null)
    if (!pronto || !g) return
    setSobre(invade(g, r.areas, desenho?.modo === 'editar' ? desenho.area.id : undefined))
    if (desenho?.modo === 'novo') setSalvando(true)
  }
  const salvarContorno = async (a: Area) => {
    setOcupado(true)
    try {
      await enviar('areaEditar', { id: a.id, nome: a.nome, tipo: a.tipo, posse: a.posse, geometria: traco!.g as any }, 'Contorno')
      avisar(`Contorno de ${a.nome} salvo. O anterior ficou no histórico.`)
      sair()
    } catch (e) {
      avisar((e as Error).message)
    } finally {
      setOcupado(false)
    }
  }
  const buscarSatelite = async () => {
    setOcupado(true)
    try {
      let novas = 0
      for (const f of fazenda ? [fazenda] : r.fazendas) novas += (await api(`/ndvi/${f.id}`, {})).novas
      await recarregar()
      avisar(novas ? `${plural(novas, 'medição nova', 'medições novas')} do satélite.` : 'Nenhuma passagem nova sem nuvens.')
    } catch (e) {
      avisar(e instanceof DOMException ? 'O satélite está demorando. As medições continuam chegando em segundo plano.' : (e as Error).message)
    } finally {
      setOcupado(false)
    }
  }
  const importar = async (f?: File) => {
    if (!f) return
    try {
      setImportados(await lerArquivo(f))
    } catch (e) {
      avisar((e as Error).message)
    } finally {
      arquivo.current!.value = ''
    }
  }
  const vazia = !r.areas.length, onde = fazenda ? [fazenda.municipio, fazenda.uf].filter(Boolean).join(', ') : `${r.fazendas.length} fazendas`
  const campoFazenda = fazenda ? [] : [{ k: 'fazendaId', rotulo: 'Fazenda', tipo: 'escolha' as const, opcoes: r.fazendas.map((f): [string, string] => [f.id, f.nome]) }]

  return (
    <div className={`tela-mapa ${desenho ? 'desenhando' : ''}`}>
      <Mapa areas={r.areas} rotulos={rotulos} selecionada={area?.id ?? null} selecionar={selecionar} cena={cena} ocorrencias={abertas} aoOcorrencia={setOc} desenho={desenho} aoDesenhar={aoDesenhar} desfazer={desfazer} margem={margem} />

      {!desenho && (
        <section className="painel esq vidro escuro" aria-label="Resumo da fazenda">
          <h1>{nome}</h1>
          <p className="fraco">{onde}</p>
          <p className="grande">
            {n0(ix.haLavoura)}
            <small>ha de lavoura</small>
          </p>
          {!vazia && (
            <>
              <div className="uso">
                <Pilha partes={uso} fmt={(v) => `${n1(v)} ha`} />
              </div>
              <hr />
              {ix.talhoes.length > 12 && <BuscarTalhao selecionar={selecionar} />}
              <h3>Mostrar no mapa</h3>
              <Opcoes<Camada> rotulo="Camada do mapa" valor={camada} mudar={setCamada} itens={[['cultura', 'Cultura'], ['vigor', 'Vigor'], ['tarefas', 'Tarefas'], ...(r.veValores ? ([['margem', 'Margem']] as [Camada, string][]) : [])]} />
              <div className="explica">
                {camada === 'cultura' && <LegendaCultura />}
                {camada === 'vigor' && (
                  <>
                    {diaSat ? (
                      <>
                        <label className="linha entre">
                          Passagem do satélite
                          <select className="mini" value={diaSat} onChange={(e) => setDia(e.target.value)}>
                            {passagens.map(([d]) => (
                              <option key={d} value={d}>
                                {data(d)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="degrade" />
                        <div className="linha entre fraco">
                          <span>0,20 solo exposto</span>
                          <span>0,95 muito verde</span>
                        </div>
                        <p className="fraco">Índice NDVI do satélite Sentinel-2. Mostra onde olhar primeiro, não a causa do problema.</p>
                      </>
                    ) : (
                      <p className="fraco">Ainda não há medições. Busque as passagens dos últimos quatro meses, sem drone nem sensor.</p>
                    )}
                    <button className="bt vidrado p" onClick={buscarSatelite} disabled={ocupado || !ix.talhoes.length}>
                      <RefreshCw size={15} className={ocupado ? 'girando' : ''} />
                      {ocupado ? 'Buscando imagens' : 'Buscar imagens novas'}
                    </button>
                  </>
                )}
                {camada === 'tarefas' && (
                  <ul className="legenda simples">
                    {([['atrasada', 'Atrasada'], ['agora', 'Em andamento'], ['semana', 'Próximos 7 dias'], ['depois', 'Mais adiante ou nada previsto']] as const).map(([k, n]) => (
                      <li key={k}>
                        <i className="ponto" style={{ background: COR_TAREFA[k] }} />
                        <span>{n}</span>
                      </li>
                    ))}
                  </ul>
                )}
                {camada === 'margem' && (
                  <>
                    <ul className="legenda simples">
                      {[...margens.values()].some((m) => m < 0) && (
                        <li>
                          <i className="ponto" style={{ background: PREJUIZO }} />
                          <span>Prejuízo</span>
                        </li>
                      )}
                      {COR_MARGEM.map((c, i) => (
                        <li key={c}>
                          <i className="ponto" style={{ background: c }} />
                          <span>{i === COR_MARGEM.length - 1 ? `Mais de ${reais(passo * i)}/ha` : `Até ${reais(passo * (i + 1))}/ha`}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="fraco">Soma os cultivos da safra. O que ainda está em campo usa a meta e o orçamento.</p>
                  </>
                )}
              </div>
            </>
          )}
        </section>
      )}

      {!desenho &&
        (area ? (
          <PainelArea key={area.id} a={area} fechar={() => selecionar(null)} ajustar={() => { setTraco(null); setSobre([]); setDesenho({ modo: 'editar', area }) }} ocorrencia={() => setGaveta('ocorrencia')} />
        ) : vazia ? (
          <section className="painel dir vidro escuro">
            <h2>Coloque a fazenda no mapa</h2>
            <p className="fraco texto-painel">Aproxime até a propriedade e desenhe os talhões, ou importe o arquivo do CAR, do Google Earth ou do seu agrônomo.</p>
            {pode('areas') && (
              <div className="linha quebra">
                <button className="bt canola" onClick={desenhar}>
                  Desenhar talhão
                </button>
                <button className="bt vidrado" onClick={() => arquivo.current?.click()}>
                  Importar arquivo
                </button>
              </div>
            )}
            <hr />
            <PrimeirosPassos desenhar={desenhar} />
          </section>
        ) : (
          <PainelHoje desenhar={desenhar} />
        ))}

      {!desenho && !vazia && (
        <div className="ferramentas vidro">
          {pode('areas') && (
            <>
              <button className="bt vidrado" onClick={desenhar} aria-label="Desenhar área">
                <PencilLine size={17} />
                <span>Desenhar área</span>
              </button>
              <button className="bt vidrado" onClick={() => arquivo.current?.click()} aria-label="Importar mapa">
                <FileUp size={17} />
                <span>Importar</span>
              </button>
            </>
          )}
          {pode('monitorar') && (
            <button className="bt vidrado" onClick={() => setGaveta('ocorrencia')} aria-label="Registrar ocorrência">
              <Bug size={17} />
              <span>Ocorrência</span>
            </button>
          )}
          <button className="bt vidrado" onClick={() => setGaveta('exportar')} aria-label="Exportar mapa">
            <Download size={17} />
            <span>Exportar</span>
          </button>
        </div>
      )}
      <input ref={arquivo} type="file" hidden accept=".kml,.kmz,.geojson,.json,.zip" onChange={(e) => void importar(e.target.files?.[0])} />

      {desenho && (
        <div className="aviso-mapa vidro escuro" role="status">
          <div className="cresce">
            <b>{desenho.modo === 'novo' ? 'Toque no mapa em cada canto da área' : `Arraste os pontos para ajustar ${desenho.area.nome}`}</b>
            <div className="fraco">
              {traco ? `${n1(traco.ha)} ha` : desenho.modo === 'novo' ? 'Para fechar, toque de novo no primeiro ponto.' : `${n1(desenho.area.areaHa)} ha`}
              {desenho.modo === 'editar' && sobre.length > 0 && `, passa por cima de ${sobre.join(', ')}`}
            </div>
          </div>
          <button className="bt vidrado p" onClick={() => desfazer.current()} aria-label="Desfazer último ponto">
            <Undo2 size={16} />
          </button>
          {desenho.modo === 'editar' && (
            <button className="bt canola p" disabled={!traco || ocupado} onClick={() => salvarContorno(desenho.area)}>
              Salvar contorno
            </button>
          )}
          <button className="bt vidrado p" onClick={sair}>
            {salvas ? 'Terminar' : 'Cancelar'}
          </button>
        </div>
      )}
      {salvando && traco && (
        <Formulario
          acao="areas"
          titulo="Salvar área"
          sub={`${n1(traco.ha)} ha medidos no mapa`}
          botao="Salvar área"
          feito="Área salva. Desenhe a próxima ou toque em Terminar."
          inicial={{ tipo: 'talhao', posse: 'propria', fazendaId: fazenda?.id }}
          campos={[...CAMPOS_AREA, ...campoFazenda]}
          montar={({ fazendaId, nome, tipo, posse }) => ({ fazendaId, areas: [{ nome, tipo, posse, geometria: traco.g }] })}
          previa={() => <RecadoInvade l={sobre} />}
          fechar={() => { setSalvando(false); setTraco(null); setSobre([]); setDesenho({ modo: 'novo' }) }}
          apos={() => setSalvas((n) => n + 1)}
        />
      )}
      {importados && <Importar itens={importados} fechar={() => setImportados(null)} />}
      {gaveta === 'exportar' && (
        <Gaveta titulo="Exportar mapa" sub={`${plural(r.areas.length, 'área', 'áreas')} com nome, tipo e hectares`} fechar={() => setGaveta(null)}>
          <div className="meio pilha-v">
            <button className="bt claro" onClick={() => exportarMapa(r.areas, 'kml')}>
              Baixar KML, para Google Earth
            </button>
            <button className="bt claro" onClick={() => exportarMapa(r.areas, 'geojson')}>
              Baixar GeoJSON, para sistemas de mapa
            </button>
          </div>
        </Gaveta>
      )}
      {gaveta === 'ocorrencia' && <NovaOcorrencia areaId={area?.tipo === 'talhao' ? area.id : undefined} fechar={() => setGaveta(null)} />}
      {oc && <VerOcorrencia o={oc} fechar={() => setOc(null)} />}
    </div>
  )
}

function LegendaCultura() {
  const { r } = useDados(), ix = useIndice()
  const linhas = r.culturas.map((c) => ({ c, ha: ix.talhoes.filter((t) => ix.atual.get(t.id)?.culturaId === c.id).reduce((s, t) => s + t.areaHa, 0) })).filter((x) => x.ha)
  const sem = ix.talhoes.filter((t) => !ix.atual.has(t.id)).reduce((s, t) => s + t.areaHa, 0)
  return (
    <ul className="legenda">
      {linhas.map(({ c, ha }) => (
        <li key={c.id}>
          <i className="ponto" style={{ background: c.cor }} />
          {c.nome}
          <span>{n1(ha)} ha</span>
        </li>
      ))}
      {sem > 0 && (
        <li>
          <i className="ponto" style={{ background: COR_NEUTRA }} />
          Sem cultivo na safra
          <span>{n1(sem)} ha</span>
        </li>
      )}
    </ul>
  )
}

function BuscarTalhao({ selecionar }: { selecionar(id: string): void }) {
  const ix = useIndice(), [t, setT] = useState('')
  const escolher = (v: string) => {
    setT(v)
    const a = ix.talhoes.find((x) => x.nome.toLowerCase() === v.trim().toLowerCase())
    if (a) { selecionar(a.id); setT('') }
  }
  return (
    <div className="busca-talhao">
      <input className="mini" list="talhoes" placeholder="Buscar talhão" aria-label="Buscar talhão" value={t} onChange={(e) => escolher(e.target.value)} />
      <datalist id="talhoes">
        {ix.talhoes.map((a) => (
          <option key={a.id} value={a.nome} />
        ))}
      </datalist>
    </div>
  )
}

function PainelHoje({ desenhar }: { desenhar(): void }) {
  const ix = useIndice(), { data: c, error } = useClima(), fila = [...ix.abertas.filter((o) => o.situacao === 'em_andamento'), ...ix.abertas.filter((o) => o.situacao === 'planejada')]
  const horas = c && proximas(c, 48), janela = horas && melhorJanela(horas)
  return (
    <aside className="painel dir vidro escuro" aria-label="Hoje na fazenda">
      <PrimeirosPassos desenhar={desenhar} />
      <h2>Hoje na fazenda</h2>
      <ul className="legenda tarefas">
        {fila.slice(0, 4).map((o) => {
          const a = ix.area.get(o.areaId)
          return (
            <li key={o.id}>
              <Silhueta area={a} cor={corArea(a, ix)} tam={30} contorno="rgb(255 255 255 / .55)" />
              <Link to={`/?t=${o.areaId}`}>
                {o.titulo}
                <span className="fraco">{a?.nome}</span>
              </Link>
              <span className={ix.atrasadas.includes(o) ? 'atraso' : ''}>{o.situacao === 'em_andamento' ? 'agora' : quando(o.dataPrevista)}</span>
            </li>
          )
        })}
        {!fila.length && <li>Nenhuma operação prevista.</li>}
      </ul>
      {fila.length > 0 && (
        <Link to="/operacoes" className="bt vidrado p">
          {fila.length > 4 ? `Ver as ${n0(fila.length)} operações em aberto` : 'Ver operações'}
        </Link>
      )}
      <Avisos />
      <hr />
      <div className="linha entre titulo-painel">
        <h3>Tempo</h3>
        <Link to="/clima" className="link fraco">
          Ver clima
        </Link>
      </div>
      {c && horas ? (
        <>
          <Dias c={c} />
          <h3 className="separa">Pulverizar nas próximas 48 horas</h3>
          <Horas hs={horas} />
          <p className="fraco nota">{janela ? `Melhor horário: ${janela}.` : 'Nenhuma janela boa de duas horas ou mais.'}</p>
        </>
      ) : (
        <p className="fraco">{error ? 'A previsão não respondeu. Tentaremos de novo.' : 'Carregando previsão'}</p>
      )}
    </aside>
  )
}

function PainelArea({ a, fechar, ajustar, ocorrencia }: { a: Area; fechar(): void; ajustar(): void; ocorrencia(): void }) {
  const { r, pode } = useDados(), ix = useIndice(), [editar, setEditar] = useState(false)
  const k = ix.atual.get(a.id), c = k && ix.cultura.get(k.culturaId), p = k && ix.progresso(k), res = k && r.veValores ? ix.resultado(k) : null
  const leituras = ix.ndvi.get(a.id), vigor = leituras?.at(-1), muda = tendencia(leituras), carencia = ix.carencia.get(a.id), talhao = a.tipo === 'talhao'
  const proximasOps = ix.abertas.filter((o) => o.areaId === a.id).slice(0, 3)
  // O ajuste no mapa trabalha com um contorno só, sem buracos.
  const simples = a.geometria.type === 'Polygon' ? a.geometria.coordinates.length === 1 : a.geometria.coordinates.length === 1 && a.geometria.coordinates[0].length === 1
  return (
    <aside className="painel dir vidro escuro" aria-label={a.nome}>
      <div className="linha entre topo-area">
        <Silhueta area={a} cor={corArea(a, ix)} tam={62} contorno="#fff" />
        <div className="cresce">
          <h2>{a.nome}</h2>
          <p className="fraco">
            {n1(a.areaHa)} ha, {(talhao ? POSSES[a.posse] : TIPOS_AREA[a.tipo]).toLowerCase()}
          </p>
        </div>
        <button className="redondo claro" onClick={fechar} aria-label="Fechar">
          <X size={18} />
        </button>
      </div>
      {talhao && <hr />}
      {talhao && !k && <p>Nenhum cultivo nesta safra.</p>}
      {talhao && k && c && p && (
        <>
          <div className="linha entre ciclo">
            <b>{c.nome}</b>
            <span className="fraco">
              {k.situacao === 'colhido' ? `colhida em ${data(k.colheitaFinal!)}` : k.situacao === 'perdido' ? 'lavoura perdida' : k.situacao === 'planejado' ? `plantio ${quando(k.plantioPrevisto)}` : `dia ${p.dia} de ${p.total}`}
            </span>
          </div>
          <div className="trilho">
            <i style={{ width: `${p.p * 100}%` }} />
          </div>
          <dl className="pares">
            <div>
              <dt>{k.situacao === 'colhido' ? 'Produtividade' : 'Meta'}</dt>
              <dd>{n1(k.situacao === 'colhido' ? k.producaoKg / c.kgSaca / k.areaHa : k.metaScHa)} sc/ha</dd>
            </div>
            <div>
              <dt>{k.colheitaFinal ? 'Colheita' : 'Colheita prevista'}</dt>
              <dd>{data(k.colheitaFinal ?? k.colheitaPrevista)}</dd>
            </div>
            {vigor && (
              <div>
                <dt>Vigor em {data(vigor.data)}</dt>
                <dd className="linha">
                  <i className="ponto" style={{ background: corNdvi(vigor.media) }} />
                  {ndviTxt(vigor.media)}
                  {muda && <small>{muda}</small>}
                </dd>
              </div>
            )}
            {res && (
              <div>
                <dt>{res.projetado ? 'Margem projetada' : 'Margem'}</dt>
                <dd>{reais(res.margemHa)}/ha</dd>
              </div>
            )}
          </dl>
          {carencia && (
            <p className="nota">
              Colheita liberada a partir de {data(carencia.ate)}, pela carência de {carencia.produto}.
            </p>
          )}
        </>
      )}
      {proximasOps.length > 0 && (
        <>
          <hr />
          <h3>Próximas operações</h3>
          <ul className="legenda">
            {proximasOps.map((o) => (
              <li key={o.id}>
                <span>{o.titulo}</span>
                <span className={o.situacao === 'planejada' && o.dataPrevista < ix.hoje ? 'atraso' : 'fraco'}>{o.situacao === 'em_andamento' ? 'agora' : quando(o.dataPrevista)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <hr />
      <div className="linha quebra">
        {talhao && (
          <Link to={`/talhao/${a.id}`} className="bt canola p">
            Abrir talhão
            <ArrowUpRight size={16} />
          </Link>
        )}
        {talhao && pode('monitorar') && (
          <button className="bt vidrado p" onClick={ocorrencia}>
            Registrar ocorrência
          </button>
        )}
        {pode('areas') && (
          <>
            {simples && (
              <button className="bt vidrado p" onClick={ajustar}>
                Ajustar contorno
              </button>
            )}
            <button className="bt vidrado p" onClick={() => setEditar(true)}>
              Editar dados
            </button>
          </>
        )}
      </div>
      {editar && <FormArea a={a} fechar={() => setEditar(false)} />}
    </aside>
  )
}

/** Confere o que veio no arquivo antes de gravar: nome, tipo, hectares e sobreposição. */
function Importar({ itens, fechar }: { itens: Awaited<ReturnType<typeof lerArquivo>>; fechar(): void }) {
  const { r, fazenda, enviar, avisar } = useDados()
  const [linhas, setLinhas] = useState(() => itens.map((i) => {
    const sobre = invade(i.geometria, r.areas)
    return { ...i, usar: !sobre.length, tipo: /\bapp\b|reserva|mata|preserv/i.test(i.nome) ? 'preservacao' : /a[çc]ude|represa|lago|banhado/i.test(i.nome) ? 'agua' : 'talhao', ha: areaHa(i.geometria), sobre }
  }))
  const [fazendaId, setFazendaId] = useState(fazenda?.id ?? ''), [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(false)
  const usar = linhas.filter((l) => l.usar), mudar = (i: number, x: object) => setLinhas(linhas.map((l, j) => (i === j ? { ...l, ...x } : l)))
  const salvar = async () => {
    if (!fazendaId) return setErro('Escolha a fazenda.')
    setOcupado(true)
    try {
      await enviar('areas', { fazendaId, areas: usar.map((l) => ({ nome: l.nome, tipo: l.tipo as Area['tipo'], posse: 'propria' as const, geometria: l.geometria as any })) }, 'Importação')
      avisar(`${plural(usar.length, 'área importada', 'áreas importadas')}.`)
      fechar()
    } catch (e) {
      setErro((e as Error).message)
      setOcupado(false)
    }
  }
  return (
    <Gaveta titulo="Importar áreas" sub={`${plural(usar.length, 'área escolhida', 'áreas escolhidas')}, ${n1(usar.reduce((s, l) => s + l.ha, 0))} ha`} fechar={fechar} travada>
      <div className="meio">
        {!fazenda && (
          <div className="campo separa-baixo">
            <label htmlFor="imp-fazenda">Fazenda</label>
            <select id="imp-fazenda" className="entrada" value={fazendaId} onChange={(e) => setFazendaId(e.target.value)}>
              <option value="">Escolha</option>
              {r.fazendas.map((f) => (
                <option key={f.id} value={f.id}>
                  {f.nome}
                </option>
              ))}
            </select>
          </div>
        )}
        <ul className="importar">
          {linhas.map((l, i) => (
            <li key={i}>
              <input type="checkbox" checked={l.usar} aria-label={`Importar ${l.nome}`} onChange={(e) => mudar(i, { usar: e.target.checked })} />
              <input className="entrada" value={l.nome} aria-label="Nome" onChange={(e) => mudar(i, { nome: e.target.value })} />
              <select className="entrada" value={l.tipo} aria-label="Tipo" onChange={(e) => mudar(i, { tipo: e.target.value })}>
                {Object.entries(TIPOS_AREA).map(([k, n]) => (
                  <option key={k} value={k}>
                    {n}
                  </option>
                ))}
              </select>
              <span>{n1(l.ha)} ha</span>
              {l.sobre.length > 0 && <small className="neg">Passa por cima de {l.sobre.join(', ')}</small>}
            </li>
          ))}
        </ul>
        <div role="alert">{erro && <p className="recado erro">{erro}</p>}</div>
      </div>
      <footer>
        <button className="bt" disabled={!usar.length || ocupado} onClick={salvar}>
          {ocupado ? 'Importando' : `Importar ${plural(usar.length, 'área', 'áreas')}`}
        </button>
        <button className="bt claro" onClick={fechar}>
          Cancelar
        </button>
      </footer>
    </Gaveta>
  )
}

function Boasvindas() {
  const { r, pode } = useDados(), [abrir, setAbrir] = useState(false)
  return (
    <div className="porta escuro">
      <Foto nome="safras" />
      <div className="porta-aviso">
        <h1>Vamos cadastrar a primeira fazenda</h1>
        <p>Olá, {r.usuario.nome.split(' ')[0]}. Comece pelo nome da propriedade. Depois você desenha os talhões no mapa ou importa o arquivo que já tem.</p>
        {pode('areas') && (
          <button className="bt canola" onClick={() => setAbrir(true)}>
            Cadastrar fazenda
          </button>
        )}
      </div>
      {abrir && <FormFazenda fechar={() => setAbrir(false)} />}
    </div>
  )
}
