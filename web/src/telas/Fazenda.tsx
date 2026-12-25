import { useQuery } from '@tanstack/react-query'
import turfIntersect from '@turf/intersect'
import {
  AlertTriangle,
  Box,
  Bug,
  ChevronRight,
  ClipboardList,
  Crosshair,
  Download,
  Expand,
  FileUp,
  Grid3x3,
  LocateFixed,
  Minus,
  PencilLine,
  Plus,
  RefreshCw,
  Settings2,
  Spline,
  Sprout,
  Undo2,
  Warehouse,
  Wind,
  X,
} from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { POSSES, TIPOS_AREA } from '../../../shared/nomes.ts'
import { areaHa, condicaoPulverizar, diasEntre, perimetroM, somarDias } from '../../../shared/regras.ts'
import { ListaAvisos, PrimeirosPassos, useAvisos } from '../comp/avisos.tsx'
import { Foto, Gaveta, Opcoes, Pilha, Silhueta } from '../comp/base.tsx'
import { CAMPOS_AREA, FormArea, FormFazenda } from '../comp/cadastro.tsx'
import { IconeTempo, useClima } from '../comp/clima.tsx'
import { Formulario } from '../comp/formulario.tsx'
import { DesenhoFazenda, MedidasArea } from '../comp/desenho.tsx'
import { exportarMapa, lerArquivo } from '../comp/importar.ts'
import { BuscaLugar, lugares } from '../comp/lugar.tsx'
import Mapa, { type Controle, type Desenho, type Rotulo } from '../comp/Mapa.tsx'
import { nomeOcorrencia, NovaOcorrencia, VerOcorrencia } from '../comp/ocorrencia.tsx'
import { useSituacao } from '../comp/situacao.ts'
import type { Silo3D } from '../comp/tres.ts'
import { BarrasVivas, Cartao, CartaoFoto, Matriz, Medida } from '../comp/vidro.tsx'
import { EscalaVigor, useSatelite } from '../comp/satelite.tsx'
import { corNdvi, ndviTxt, tendencia } from '../comp/vigor.ts'
import { COR_NEUTRA, COR_TIPO, corArea, useDados, useIndice } from '../dados.tsx'
import { data, fino, ha as txtHa, n0, n1, plural, quando, reais } from '../formato.ts'
import { melhorJanela, proximas } from '../previsao.ts'
import type { Area, Ocorrencia } from '../tipos.ts'

type Camada = 'cultura' | 'vigor' | 'tarefas' | 'margem'
type Poli = GeoJSON.Polygon | GeoJSON.MultiPolygon
const COR_USO = {
  propria: '#8fc46a',
  arrendada: '#f2cf3a',
  parceria: '#d98a4e',
  preservacao: '#3c9a63',
  agua: '#6db3d9',
  instalacao: '#c9c2b2',
}
const COR_TAREFA = { atrasada: '#e8653f', agora: '#8fe07a', semana: '#f2cf3a', depois: '#8b9a90' }
const COR_MARGEM = ['#dcebb0', '#abd37a', '#63b058', '#1f8443']
const PREJUIZO = '#e8553a'

/** Áreas já cadastradas que o novo contorno invade, com os hectares repetidos. */
function invade(g: Poli, areas: Area[], exceto?: string) {
  return areas.flatMap(a => {
    if (a.id === exceto) return []
    try {
      const x = turfIntersect({
        type: 'FeatureCollection',
        features: [g, a.geometria].map(geometry => ({ type: 'Feature', properties: {}, geometry })),
      } as GeoJSON.FeatureCollection<Poli>)
      const ha = x ? areaHa(x.geometry) : 0
      return ha > 0.3 ? [`${a.nome} (${fino(ha)} ha)`] : []
    } catch {
      return []
    }
  })
}
const RecadoInvade = ({ l }: { l: string[] }) =>
  l.length ? (
    <p className="recado atencao">
      Este contorno passa por cima de {l.join(', ')}. Confira antes de salvar para não contar a mesma terra duas vezes.
    </p>
  ) : null

/** O 3D pede placa de vídeo. Aparelho modesto começa no mapa plano, e a escolha da pessoa fica guardada. */
const comecaEm3d = () => {
  const g = localStorage.getItem('mapa')
  return g ? g === '3d' : (navigator.hardwareConcurrency ?? 4) >= 6 && ((navigator as { deviceMemory?: number }).deviceMemory ?? 8) >= 4
}

export default function Fazenda() {
  const { r, fazenda, pode, enviar, avisar } = useDados(),
    ix = useIndice(),
    satelite = useSatelite(),
    [busca, setBusca] = useSearchParams()
  const [camada, setCamada] = useState<Camada>((busca.get('ver') as Camada) ?? 'cultura'),
    [tres, setTres] = useState(comecaEm3d)
  const [desenho, setDesenho] = useState<Desenho>(null),
    [traco, setTraco] = useState<{ g: GeoJSON.Polygon; ha: number } | null>(null),
    [sobre, setSobre] = useState<string[]>([])
  const [salvando, setSalvando] = useState(false),
    [salvas, setSalvas] = useState(0),
    [ocupado, setOcupado] = useState(false)
  const [oc, setOc] = useState<Ocorrencia | null>(null),
    [gaveta, setGaveta] = useState<'ocorrencia' | 'exportar' | null>(null),
    [importados, setImportados] = useState<Awaited<ReturnType<typeof lerArquivo>> | null>(null)
  const arquivo = useRef<HTMLInputElement>(null),
    controle = useRef<Controle>({ aproximar() {}, centralizar() {}, desfazer() {}, ir() {}, gps() {} })

  const pedida = busca.get('t'),
    area = pedida ? ix.area.get(pedida) : undefined,
    ver = busca.get('ver')
  const selecionar = useCallback((id: string | null) => setBusca(id ? { t: id } : {}, { replace: true }), [setBusca])
  useEffect(() => {
    if (ver) setCamada(ver as Camada)
  }, [ver])
  const nome = fazenda?.nome ?? r.org.nome
  useEffect(() => {
    document.title = `${nome} | Plantcore`
  }, [nome])

  // ── Camadas do mapa ──
  const passagens = useMemo(() => [...new Map(r.ndvi.map(n => [n.data, n.cena]))].sort().reverse(), [r.ndvi])
  const [dia, setDia] = useState(''),
    diaSat = dia || passagens[0]?.[0],
    cena = camada === 'vigor' ? (passagens.find(p => p[0] === diaSat)?.[1] ?? null) : null
  const margens = useMemo(
    () =>
      new Map(
        r.veValores
          ? ix.talhoes.flatMap(t => {
              const ks = ix.ciclos.get(t.id) ?? []
              return ks.length ? [[t.id, ks.reduce((s, k) => s + ix.resultado(k).margem, 0) / t.areaHa] as const] : []
            })
          : [],
      ),
    [r.veValores, ix],
  )
  const passo = Math.max(...margens.values(), 1) / COR_MARGEM.length
  const silos = useMemo(
    () =>
      r.silos.map((s): Silo3D => {
        const kg = s.graos.reduce((t, g) => t + Math.max(0, g.kg), 0),
          maior = [...s.graos].sort((a, b) => b.kg - a.kg)[0]
        return { id: s.id, cheio: Math.min(1, kg / 1000 / s.capacidadeT), cor: ix.cultura.get(maior?.culturaId ?? '')?.cor ?? COR_NEUTRA }
      }),
    [r.silos, ix],
  )
  const rotulos = useMemo(() => {
    const semana = somarDias(ix.hoje, 7),
      porArea = new Map<string, typeof ix.abertas>()
    for (const o of ix.abertas) porArea.set(o.areaId, [...(porArea.get(o.areaId) ?? []), o])
    const vigor = new Map(r.ndvi.filter(n => n.data === diaSat).map(n => [n.areaId, n.media])),
      sede = r.areas.find(a => a.tipo === 'instalacao'),
      guardado = r.silos.reduce((s, x) => s + x.graos.reduce((t, g) => t + Math.max(0, g.kg), 0), 0) / 1000
    return Object.fromEntries(
      r.areas.map((a): [string, Rotulo] => {
        const ops = porArea.get(a.id) ?? [],
          agora = ops.find(o => o.situacao === 'em_andamento'),
          base = { nome: a.nome, cor: corArea(a, ix), agora: !!agora }
        if (a.tipo !== 'talhao')
          return [
            a.id,
            a.id === sede?.id && guardado >= 1 ? { ...base, cor: COR_USO.instalacao, extra: `${n0(guardado)} t nos silos` } : base,
          ]
        if (camada === 'vigor') {
          const v = vigor.get(a.id)
          return [a.id, { ...base, cor: v == null ? COR_NEUTRA : corNdvi(v), extra: v == null ? undefined : ndviTxt(v) }]
        }
        if (camada === 'tarefas') {
          const p = agora ?? ops[0],
            estado = !p
              ? 'depois'
              : agora
                ? 'agora'
                : p.dataPrevista < ix.hoje
                  ? 'atrasada'
                  : p.dataPrevista <= semana
                    ? 'semana'
                    : 'depois'
          return [a.id, { ...base, cor: COR_TAREFA[estado], extra: p && (agora ? 'agora' : quando(p.dataPrevista)) }]
        }
        if (camada === 'margem') {
          const m = margens.get(a.id)
          return [
            a.id,
            {
              ...base,
              cor: m == null ? COR_NEUTRA : m < 0 ? PREJUIZO : COR_MARGEM[Math.min(COR_MARGEM.length - 1, Math.floor(m / passo))],
              extra: m == null ? undefined : reais(m),
            },
          ]
        }
        return [a.id, base]
      }),
    )
  }, [r.areas, r.ndvi, r.silos, ix, camada, diaSat, margens, passo])
  const abertas = useMemo(() => r.ocorrencias.filter(o => o.situacao === 'aberta'), [r.ocorrencias])
  const semGps = () => avisar('Não consegui a localização. Confira se o GPS está ligado e se o navegador pode usar.')
  const margem = useMemo(
    () => (innerWidth > 1080 ? { left: 370, right: 440, top: 105, bottom: 120 } : { left: 26, right: 26, top: 212, bottom: 134 }),
    [],
  )

  // Fazenda ainda sem desenho: o mapa vai até o município dela.
  const semDesenho = fazenda ?? (r.fazendas.length === 1 ? r.fazendas[0] : undefined),
    procurar = !!semDesenho?.municipio && !r.areas.some(a => a.fazendaId === semDesenho.id)
  const { data: cidade } = useQuery({
    queryKey: ['lugar', semDesenho?.municipio.toLowerCase()],
    queryFn: () => lugares(semDesenho!.municipio),
    enabled: procurar,
    staleTime: Infinity,
    retry: 1,
  })
  useEffect(() => {
    const l = procurar ? (cidade?.find(x => x.uf === semDesenho!.uf) ?? (semDesenho!.uf ? undefined : cidade?.[0])) : undefined
    if (l) controle.current.ir(l.lng, l.lat, 11.5)
  }, [cidade, procurar, semDesenho?.id])

  if (!r.fazendas.length) return <Boasvindas />

  // O painel da esquerda nunca fica vazio: sem escolha, mostra onde há trabalho agora, o pior alerta ou o maior talhão.
  const agora = ix.abertas.find(o => o.situacao === 'em_andamento'),
    pior = [...abertas].sort((a, b) => b.severidade - a.severidade)[0]
  const foco =
    area ?? ix.area.get(agora?.areaId ?? '') ?? ix.area.get(pior?.areaId ?? '') ?? [...ix.talhoes].sort((a, b) => b.areaHa - a.areaHa)[0]

  // ── Desenho ──
  const desenhar = () => {
    selecionar(null)
    setTraco(null)
    setSalvas(0)
    setDesenho({ modo: 'novo' })
  }
  const sair = () => {
    setDesenho(null)
    setTraco(null)
    setSobre([])
    setSalvando(false)
  }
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
  const zoom = (
    <div className="vidro mapa-zoom">
      <button aria-label="Afastar" onClick={() => controle.current.aproximar(-1)}>
        <Minus size={18} strokeWidth={1.7} />
      </button>
      {!!r.areas.length && (
        <button aria-label="Ver a fazenda inteira" title="Ver a fazenda inteira" onClick={() => controle.current.centralizar()}>
          <Expand size={17} strokeWidth={1.7} />
        </button>
      )}
      <button aria-label="Mostrar onde estou" title="Mostrar onde estou" onClick={() => controle.current.gps()}>
        <LocateFixed size={18} strokeWidth={1.7} />
      </button>
      <button aria-label="Aproximar" onClick={() => controle.current.aproximar(1)}>
        <Plus size={18} strokeWidth={1.7} />
      </button>
    </div>
  )
  const vazia = !r.areas.length,
    onde = fazenda ? [fazenda.municipio, fazenda.uf].filter(Boolean).join(', ') : `${r.fazendas.length} fazendas`
  const campoFazenda = fazenda
    ? []
    : [{ k: 'fazendaId', rotulo: 'Fazenda', tipo: 'escolha' as const, opcoes: r.fazendas.map((f): [string, string] => [f.id, f.nome]) }]

  return (
    <div className={`tela-mapa escuro ${desenho ? 'desenhando' : ''}`}>
      <div className="mapa-espera" aria-hidden>
        <Foto nome="entrada" />
      </div>
      <Mapa
        areas={r.areas}
        rotulos={rotulos}
        selecionada={desenho ? null : ((area ?? foco)?.id ?? null)}
        selecionar={selecionar}
        cena={cena}
        ocorrencias={abertas}
        aoOcorrencia={setOc}
        desenho={desenho}
        aoDesenhar={aoDesenhar}
        semGps={semGps}
        controle={controle}
        margem={margem}
        tres={tres}
        silos={silos}
      />
      <div className="mapa-sombra" />

      {!desenho && (
        <>
          <div className="mapa-titulo">
            <h1>{nome}</h1>
            <p>
              {onde}
              {!vazia && `, ${txtHa(ix.haLavoura)} ha de lavoura em ${plural(ix.talhoes.length, 'talhão', 'talhões')}`}
            </p>
            {!vazia && <TempoAgora />}
            {!vazia && (
              <div className="mapa-ferramentas">
                {pode('areas') && (
                  <button className="medida" onClick={desenhar}>
                    <PencilLine size={16} strokeWidth={1.7} />
                    Desenhar área
                  </button>
                )}
                {pode('monitorar') && (
                  <button className="medida" onClick={() => setGaveta('ocorrencia')}>
                    <Bug size={16} strokeWidth={1.7} />
                    Ocorrência
                  </button>
                )}
                {pode('areas') && (
                  <button
                    className="medida so-icone"
                    onClick={() => arquivo.current?.click()}
                    aria-label="Importar mapa"
                    title="Importar mapa: KML, KMZ, GeoJSON ou Shapefile"
                  >
                    <FileUp size={17} strokeWidth={1.7} />
                  </button>
                )}
                <button className="medida so-icone" aria-label="Exportar mapa" title="Exportar mapa" onClick={() => setGaveta('exportar')}>
                  <Download size={17} strokeWidth={1.7} />
                </button>
              </div>
            )}
          </div>

          {!vazia && (
            <div className="mapa-base">
              <LegendaCamada camada={camada} passo={passo} prejuizo={[...margens.values()].some(m => m < 0)}>
                {camada === 'vigor' && (
                  <>
                    {diaSat ? (
                      <>
                        <label className="linha">
                          Passagem de
                          <select className="mini" value={diaSat} onChange={e => setDia(e.target.value)}>
                            {passagens.map(([d]) => (
                              <option key={d} value={d}>
                                {data(d)}
                              </option>
                            ))}
                          </select>
                        </label>
                        <EscalaVigor />
                      </>
                    ) : (
                      <span>Sem medições ainda. O satélite não precisa de drone nem sensor.</span>
                    )}
                    <button
                      className="bt vidrado p"
                      onClick={() => void satelite.buscar()}
                      disabled={satelite.buscando || !ix.talhoes.length}
                    >
                      <RefreshCw size={15} className={satelite.buscando ? 'girando' : ''} />
                      {satelite.buscando ? 'Buscando' : 'Buscar medições'}
                    </button>
                  </>
                )}
              </LegendaCamada>
              <div className="linha">
                <button
                  className="redondo vidro"
                  aria-pressed={tres}
                  aria-label={tres ? 'Ver o mapa plano' : 'Ver o mapa em 3D'}
                  title={tres ? 'Ver o mapa plano' : 'Ver em 3D, com relevo'}
                  onClick={() => {
                    localStorage.setItem('mapa', tres ? '2d' : '3d')
                    setTres(!tres)
                  }}
                >
                  <Box size={19} strokeWidth={1.6} />
                </button>
                <div className="vidro mapa-camadas">
                  <Opcoes<Camada>
                    rotulo="Camada do mapa"
                    valor={camada}
                    mudar={setCamada}
                    itens={[
                      ['cultura', 'Cultura'],
                      ['vigor', 'Vigor'],
                      ['tarefas', 'Tarefas'],
                      ...(r.veValores ? ([['margem', 'Margem']] as [Camada, string][]) : []),
                    ]}
                  />
                </div>
                {zoom}
              </div>
            </div>
          )}

          {vazia && <div className="mapa-base">{zoom}</div>}

          {foco && (
            <PainelFoco
              key={foco.id}
              a={foco}
              escolhida={!!area}
              fechar={() => selecionar(null)}
              ajustar={() => {
                setTraco(null)
                setSobre([])
                setDesenho({ modo: 'editar', area: foco })
              }}
              ocorrencia={() => {
                selecionar(foco.id)
                setGaveta('ocorrencia')
              }}
            />
          )}

          <aside className="mapa-dir" aria-label="Situação da fazenda">
            {vazia ? (
              <Cartao titulo="Coloque a fazenda no mapa" brilho="dourado">
                <BuscaLugar ir={(lng, lat, zoom) => controle.current.ir(lng, lat, zoom)} gps={() => controle.current.gps()} />
                <p className="fraco">
                  Achou a propriedade? Desenhe os talhões sobre a imagem ou importe o arquivo do CAR, do Google Earth ou do seu agrônomo.
                </p>
                {pode('areas') && (
                  <div className="linha quebra separa separa-baixo">
                    <button className="bt canola" onClick={desenhar}>
                      Desenhar talhão
                    </button>
                    <button className="bt vidrado" onClick={() => arquivo.current?.click()}>
                      Importar arquivo
                    </button>
                  </div>
                )}
                <PrimeirosPassos desenhar={desenhar} />
              </Cartao>
            ) : (
              <Lateral desenhar={desenhar} selecionar={selecionar} escolhida={area?.id} aoOcorrencia={setOc} />
            )}
          </aside>
        </>
      )}
      <input ref={arquivo} type="file" hidden accept=".kml,.kmz,.geojson,.json,.zip" onChange={e => void importar(e.target.files?.[0])} />

      {desenho && (
        <div className="aviso-mapa vidro" role="status">
          <div className="cresce">
            <b>{desenho.modo === 'novo' ? 'Toque no mapa em cada canto da área' : `Arraste os pontos para ajustar ${desenho.area.nome}`}</b>
            <div className="fraco">
              {traco
                ? `${fino(traco.ha)} ha`
                : desenho.modo === 'novo'
                  ? 'Para fechar, toque de novo no primeiro ponto.'
                  : `${fino(desenho.area.areaHa)} ha`}
              {desenho.modo === 'editar' && sobre.length > 0 && `, passa por cima de ${sobre.join(', ')}`}
            </div>
          </div>
          <button className="bt vidrado p" onClick={() => controle.current.desfazer()} aria-label="Desfazer último ponto">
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
          sub={`${fino(traco.ha)} ha medidos no mapa`}
          botao="Salvar área"
          feito="Área salva. Desenhe a próxima ou toque em Terminar."
          inicial={{ tipo: 'talhao', posse: 'propria', fazendaId: fazenda?.id }}
          campos={[...CAMPOS_AREA, ...campoFazenda]}
          montar={({ fazendaId, nome, tipo, posse }) => ({ fazendaId, areas: [{ nome, tipo, posse, geometria: traco.g }] })}
          previa={v => (
            <>
              <RecadoInvade l={sobre} />
              <MedidasArea nova={{ geometria: traco.g, areaHa: traco.ha, nome: v.nome || 'Nova área', tipo: v.tipo }} />
            </>
          )}
          fechar={() => {
            setSalvando(false)
            setTraco(null)
            setSobre([])
            setDesenho({ modo: 'novo' })
          }}
          apos={() => setSalvas(n => n + 1)}
        />
      )}
      {importados && <Importar itens={importados} fechar={() => setImportados(null)} />}
      {gaveta === 'exportar' && (
        <Gaveta
          foto="safras"
          titulo="Exportar mapa"
          sub={`${plural(r.areas.length, 'área', 'áreas')} com nome, tipo e hectares`}
          fechar={() => setGaveta(null)}
        >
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

/** O tempo neste momento e se dá para pulverizar, logo abaixo do nome da fazenda. */
function TempoAgora() {
  const { data: c } = useClima(),
    h = c && proximas(c, 48),
    a = h?.[0]
  if (!c || !a) return null
  const p = condicaoPulverizar(a),
    j = melhorJanela(h)
  return (
    <Link to="/clima" className="linha quebra tempo-agora">
      <Medida>
        <IconeTempo codigo={a.codigo ?? c.dias[0].codigo} noite={a.noite} tam={17} /> {n0(a.temp)} °C
      </Medida>
      <Medida Icone={Wind}>{n0(a.vento)} km/h</Medida>
      <Medida cor={p.condicao === 'boa' ? '#7ddb7a' : j ? '#f2cf3a' : '#e8653f'}>
        {p.condicao === 'boa' ? 'Bom para pulverizar agora' : j ? `Pulverizar ${j}` : 'Sem horário bom para pulverizar'}
      </Medida>
    </Link>
  )
}

function LegendaCamada({
  camada,
  passo,
  prejuizo,
  children,
}: {
  camada: Camada
  passo: number
  prejuizo: boolean
  children?: React.ReactNode
}) {
  const { r } = useDados(),
    ix = useIndice()
  const itens: [string, string][] =
    camada === 'cultura'
      ? [
          ...r.culturas
            .map((c): [string, string, number] => [
              c.cor,
              c.nome,
              ix.talhoes.filter(t => ix.atual.get(t.id)?.culturaId === c.id).reduce((s, t) => s + t.areaHa, 0),
            ])
            .filter(x => x[2])
            .map(([cor, n, ha]): [string, string] => [cor, `${n}, ${txtHa(ha)} ha`]),
          ...(ix.talhoes.some(t => !ix.atual.has(t.id)) ? [[COR_NEUTRA, 'Sem cultivo'] as [string, string]] : []),
        ]
      : camada === 'tarefas'
        ? [
            [COR_TAREFA.atrasada, 'Atrasada'],
            [COR_TAREFA.agora, 'Em andamento'],
            [COR_TAREFA.semana, 'Próximos 7 dias'],
            [COR_TAREFA.depois, 'Depois ou nada previsto'],
          ]
        : camada === 'margem'
          ? [
              ...(prejuizo ? [[PREJUIZO, 'Prejuízo'] as [string, string]] : []),
              ...COR_MARGEM.map((c, i): [string, string] => [
                c,
                i === COR_MARGEM.length - 1 ? `Mais de ${reais(passo * i)}/ha` : `Até ${reais(passo * (i + 1))}`,
              ]),
            ]
          : []
  return (
    <div className="mapa-legenda">
      {itens.map(([cor, n]) => (
        <span key={n}>
          <i style={{ background: cor }} />
          {n}
        </span>
      ))}
      {children}
    </div>
  )
}

/** Coluna da direita: safra, alerta com foto, situação de cada talhão e o que vem pela frente. */
function Lateral({
  desenhar,
  selecionar,
  escolhida,
  aoOcorrencia,
}: {
  desenhar(): void
  selecionar(id: string): void
  escolhida?: string
  aoOcorrencia(o: Ocorrencia): void
}) {
  const { r, safra, pode } = useDados(),
    ix = useIndice(),
    avisos = useAvisos(),
    { colunas, linhas } = useSituacao(),
    semCultivo = pode('planejar') ? ix.talhoes.filter(t => !ix.atual.has(t.id)) : []
  const vivos = [...ix.atual.values()].filter(k => k.situacao === 'em_campo'),
    haCampo = vivos.reduce((s, k) => s + k.areaHa, 0),
    colhido = r.cultivos.filter(k => k.situacao === 'colhido').reduce((s, k) => s + k.areaHa, 0)
  const tarefas = [...ix.abertas.filter(o => o.situacao === 'em_andamento'), ...ix.abertas.filter(o => o.situacao === 'planejada')]
  const barras = r.culturas.flatMap(c => {
    const ks = vivos.filter(k => k.culturaId === c.id),
      ha = ks.reduce((s, k) => s + k.areaHa, 0)
    if (!ha) return []
    const p = ks.reduce((s, k) => s + ix.progresso(k).p * k.areaHa, 0) / ha,
      dias = Math.min(...ks.map(k => diasEntre(ix.hoje, k.colheitaPrevista)))
    return [
      {
        nome: c.nome,
        cor: c.cor,
        p,
        sub: `${txtHa(ha)} ha`,
        dica: `${c.nome}: ${n0(p * 100)} % do ciclo em ${txtHa(ha)} ha\n${dias > 0 ? `Primeira colheita em ${plural(dias, 'dia', 'dias')}` : 'Já pode colher'}`,
      },
    ]
  })
  const abertas = r.ocorrencias
      .filter(o => o.situacao === 'aberta')
      .sort((a, b) => b.severidade - a.severidade || b.em.localeCompare(a.em)),
    com = abertas.find(o => o.fotoId || o.fotoLocal)
  return (
    <>
      <PrimeirosPassos desenhar={desenhar} cartao />
      {safra && (
        <Cartao titulo={`Safra ${safra.nome}`} Icone={Sprout} para="/safra" brilho="verde">
          <div className="tres-numeros">
            <p>
              <b>
                {txtHa(haCampo)}
                <small>ha</small>
              </b>
              em campo
            </p>
            <p>
              <b>
                {txtHa(colhido)}
                <small>ha</small>
              </b>
              colhidos
            </p>
            <p>
              <b>{n0(ix.abertas.length)}</b>
              {ix.abertas.length === 1 ? 'tarefa' : 'tarefas'}
            </p>
          </div>
          {barras.length > 0 ? <BarrasVivas itens={barras} altura={118} /> : <p className="fraco">Nenhuma lavoura em campo nesta safra.</p>}
          {barras.length > 0 && <p className="legenda-num separa">Quanto do ciclo cada lavoura já percorreu.</p>}
        </Cartao>
      )}
      {com && (
        <CartaoFoto className="alerta-foto" src={com.fotoLocal ?? `/api/fotos/${com.fotoId}`} tocar={() => aoOcorrencia(com)}>
          <span className="alerta-marca" aria-hidden>
            <AlertTriangle size={19} />
          </span>
          <span className="alerta-texto">
            <span className="selo ruim cheio">{com.severidade === 3 ? 'Grave' : com.severidade === 2 ? 'Moderada' : 'Leve'}</span>
            <b>
              {nomeOcorrencia(com)} em {ix.area.get(com.areaId)?.nome}
            </b>
            <small>{com.descricao}</small>
          </span>
        </CartaoFoto>
      )}
      {linhas.length > 0 && (
        <Cartao titulo="Situação dos talhões" Icone={Grid3x3}>
          <Matriz colunas={colunas} linhas={linhas.slice(0, 14).map(l => ({ ...l, ativa: l.id === escolhida }))} tocar={selecionar} />
        </Cartao>
      )}
      {avisos.length > 0 && (
        <Cartao titulo="Precisa de atenção" Icone={AlertTriangle}>
          <ListaAvisos l={avisos} />
        </Cartao>
      )}
      <Cartao titulo="Próximas tarefas" Icone={ClipboardList} para="/operacoes">
        <ul className="legenda tarefas">
          {tarefas.slice(0, 5).map(o => {
            const a = ix.area.get(o.areaId)
            return (
              <li key={o.id}>
                <Silhueta area={a} cor={corArea(a, ix)} tam={30} contorno="rgb(255 255 255 / .55)" />
                <Link to={`/?t=${o.areaId}`}>
                  {o.titulo}
                  <span className="fraco">{a?.nome}</span>
                </Link>
                <span className={ix.atrasadas.includes(o) ? 'neg' : ''}>
                  {o.situacao === 'em_andamento' ? 'agora' : quando(o.dataPrevista)}
                </span>
              </li>
            )
          })}
          {!tarefas.length &&
            semCultivo.slice(0, 3).map(a => (
              <li key={a.id}>
                <Silhueta area={a} cor="rgb(255 255 255 / .35)" tam={30} contorno="rgb(255 255 255 / .55)" />
                <Link to="/safra">
                  Planejar cultivo
                  <span className="fraco">{a.nome}</span>
                </Link>
                <span>{txtHa(a.areaHa)} ha livres</span>
              </li>
            ))}
          {!tarefas.length && !semCultivo.length && <li>Nenhuma operação prevista.</li>}
        </ul>
        {!tarefas.length && !semCultivo.length && pode('operar') && r.safraId && (
          <Link className="bt vidrado p separa" to="/operacoes">
            Planejar operação
          </Link>
        )}
      </Cartao>
    </>
  )
}

/** O talhão em foco, como a "zona ativa": o que está acontecendo nele, em pares de dado, e as ações. */
function PainelFoco({
  a,
  escolhida,
  fechar,
  ajustar,
  ocorrencia,
}: {
  a: Area
  escolhida: boolean
  fechar(): void
  ajustar(): void
  ocorrencia(): void
}) {
  const { r, pode } = useDados(),
    ix = useIndice(),
    [editar, setEditar] = useState(false)
  const k = ix.atual.get(a.id),
    c = k && ix.cultura.get(k.culturaId),
    p = k && ix.progresso(k),
    res = k && r.veValores ? ix.resultado(k) : null,
    talhao = a.tipo === 'talhao'
  const leituras = ix.ndvi.get(a.id),
    vigor = leituras?.at(-1),
    muda = tendencia(leituras),
    carencia = ix.carencia.get(a.id),
    alertas = r.ocorrencias.filter(o => o.areaId === a.id && o.situacao === 'aberta')
  const op = ix.abertas.find(o => o.areaId === a.id && o.situacao === 'em_andamento') ?? ix.abertas.find(o => o.areaId === a.id),
    agora = op?.situacao === 'em_andamento'
  // O ajuste no mapa trabalha com um contorno só, sem buracos.
  const simples =
    a.geometria.type === 'Polygon'
      ? a.geometria.coordinates.length === 1
      : a.geometria.coordinates.length === 1 && a.geometria.coordinates[0].length === 1
  const pares: [string, React.ReactNode][] = [],
    verde = vigor && (
      <span className="linha" key="v">
        <i className="ponto" style={{ background: corNdvi(vigor.media) }} />
        {ndviTxt(vigor.media)}
        {muda && <small>{muda}</small>}
      </span>
    )
  if (talhao && !k) {
    pares.push(
      ['Nesta safra', 'livre para plantar'],
      ['Parte da lavoura', `${n0((a.areaHa / ix.haLavoura) * 100)}%`],
      ['Volta completa', `${n1(perimetroM(a.geometria) / 1000)} km`],
    )
    if (verde) pares.push(['Vigor', verde])
  }
  if (talhao && k && c && p) {
    pares.push([
      'Ciclo',
      k.situacao === 'colhido'
        ? `colhido em ${data(k.colheitaFinal!)}`
        : k.situacao === 'perdido'
          ? 'lavoura perdida'
          : k.situacao === 'planejado'
            ? `plantio ${quando(k.plantioPrevisto)}`
            : `dia ${p.dia} de ${p.total}`,
    ])
    if (verde) pares.push(['Vigor', verde])
    pares.push([
      k.situacao === 'colhido' ? 'Produziu' : 'Meta',
      `${n1(k.situacao === 'colhido' ? k.producaoKg / c.kgSaca / k.areaHa : k.metaScHa)} sc/ha`,
    ])
    if (k.situacao === 'em_campo')
      pares.push([
        'Colheita',
        carencia && carencia.ate > k.colheitaPrevista ? `${data(carencia.ate)}, por carência` : data(k.colheitaPrevista),
      ])
    if (res) pares.push([res.projetado ? 'Margem prevista' : 'Margem', `${reais(res.margemHa)}/ha`])
  }
  return (
    <section className="mapa-foco cartao vidro" data-brilho="dourado" aria-label={a.nome}>
      <header>
        {talhao ? <Crosshair size={17} strokeWidth={1.7} aria-hidden /> : <Warehouse size={17} strokeWidth={1.7} aria-hidden />}
        <h3>{agora ? 'Trabalho agora' : talhao ? 'Talhão em foco' : TIPOS_AREA[a.tipo]}</h3>
        {escolhida && (
          <button className="redondo neutro mini-redondo" onClick={fechar} aria-label="Fechar">
            <X size={16} />
          </button>
        )}
      </header>
      <div className="linha entre foco-nome">
        <div>
          <h2>{a.nome}</h2>
          <p className="fraco">
            {fino(a.areaHa)} ha, {c && k ? `${c.nome.toLowerCase()}` : (talhao ? POSSES[a.posse] : TIPOS_AREA[a.tipo]).toLowerCase()}
          </p>
        </div>
        <Silhueta area={a} cor={corArea(a, ix)} tam={54} contorno="#fff" />
      </div>
      {op && (
        <Link to="/operacoes" className="foco-op" data-agora={agora || undefined}>
          <span>
            {op.titulo}
            <small>
              {[
                agora ? 'em andamento' : quando(op.dataPrevista),
                ix.maquina.get(op.maquinaId ?? '')?.nome,
                ix.pessoa.get(op.operadorId ?? '')?.nome,
              ]
                .filter(Boolean)
                .join(', ')}
            </small>
          </span>
          <ChevronRight size={16} />
        </Link>
      )}
      {pares.length > 0 && (
        <dl className="foco-pares">
          {pares.map(([t, d]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{d}</dd>
            </div>
          ))}
          <div>
            <dt>Alertas</dt>
            <dd>
              {alertas.length ? (
                <span className="selo ruim cheio">{plural(alertas.length, 'alerta aberto', 'alertas abertos')}</span>
              ) : (
                'nenhum'
              )}
            </dd>
          </div>
        </dl>
      )}
      {a.tipo === 'instalacao' && r.silos.length > 0 && (
        <dl className="foco-pares">
          {r.silos.map(s => {
            const t = s.graos.reduce((x, g) => x + Math.max(0, g.kg), 0) / 1000
            return (
              <div key={s.id}>
                <dt>{s.nome}</dt>
                <dd>
                  {n0(t)} de {n0(s.capacidadeT)} t
                </dd>
              </div>
            )
          })}
        </dl>
      )}
      <div className="linha foco-acoes">
        {talhao && (
          <Link to={`/talhao/${a.id}`} className="bt canola p">
            Abrir talhão
          </Link>
        )}
        {a.tipo === 'instalacao' && (
          <Link to="/colheita" className="bt canola p">
            Abrir silos
          </Link>
        )}
        <span className="cresce" />
        {talhao && pode('monitorar') && (
          <button className="redondo neutro" onClick={ocorrencia} aria-label="Registrar ocorrência" title="Registrar ocorrência">
            <Bug size={17} strokeWidth={1.7} />
          </button>
        )}
        {pode('areas') && simples && (
          <button className="redondo neutro" onClick={ajustar} aria-label="Ajustar contorno" title="Ajustar contorno">
            <Spline size={17} strokeWidth={1.7} />
          </button>
        )}
        {pode('areas') && (
          <button className="redondo neutro" onClick={() => setEditar(true)} aria-label="Editar dados" title="Editar dados">
            <Settings2 size={17} strokeWidth={1.7} />
          </button>
        )}
      </div>
      {editar && <FormArea a={a} fechar={() => setEditar(false)} />}
    </section>
  )
}

/** Confere o que veio no arquivo antes de gravar: nome, tipo, hectares e sobreposição. */
function Importar({ itens, fechar }: { itens: Awaited<ReturnType<typeof lerArquivo>>; fechar(): void }) {
  const { r, fazenda, enviar, avisar } = useDados()
  const [linhas, setLinhas] = useState(() =>
    itens.map(i => {
      const sobre = invade(i.geometria, r.areas)
      return {
        ...i,
        usar: !sobre.length,
        tipo: /\bapp\b|reserva|mata|preserv/i.test(i.nome)
          ? 'preservacao'
          : /a[çc]ude|represa|lago|banhado/i.test(i.nome)
            ? 'agua'
            : 'talhao',
        ha: areaHa(i.geometria),
        sobre,
      }
    }),
  )
  const [fazendaId, setFazendaId] = useState(fazenda?.id ?? ''),
    [erro, setErro] = useState(''),
    [ocupado, setOcupado] = useState(false)
  const usar = linhas.filter(l => l.usar),
    mudar = (i: number, x: object) => setLinhas(linhas.map((l, j) => (i === j ? { ...l, ...x } : l)))
  const salvar = async () => {
    if (!fazendaId) return setErro('Escolha a fazenda.')
    setOcupado(true)
    try {
      await enviar(
        'areas',
        {
          fazendaId,
          areas: usar.map(l => ({ nome: l.nome, tipo: l.tipo as Area['tipo'], posse: 'propria' as const, geometria: l.geometria as any })),
        },
        'Importação',
      )
      avisar(`${plural(usar.length, 'área importada', 'áreas importadas')}.`)
      fechar()
    } catch (e) {
      setErro((e as Error).message)
      setOcupado(false)
    }
  }
  const total = { nome: 'Áreas escolhidas', v: usar.reduce((s, l) => s + l.ha, 0) }
  return (
    <Gaveta
      foto="safras"
      titulo="Importar áreas"
      sub={`${plural(usar.length, 'área escolhida', 'áreas escolhidas')}, ${fino(total.v)} ha`}
      fechar={fechar}
      travada
    >
      <div className="meio">
        {!fazenda && (
          <div className="campo separa-baixo">
            <label htmlFor="imp-fazenda">Fazenda</label>
            <select id="imp-fazenda" className="entrada" value={fazendaId} onChange={e => setFazendaId(e.target.value)}>
              <option value="">Escolha</option>
              {r.fazendas.map(f => (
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
              <input
                type="checkbox"
                checked={l.usar}
                aria-label={`Importar ${l.nome}`}
                onChange={e => mudar(i, { usar: e.target.checked })}
              />
              <input className="entrada" value={l.nome} aria-label="Nome" onChange={e => mudar(i, { nome: e.target.value })} />
              <select className="entrada" value={l.tipo} aria-label="Tipo" onChange={e => mudar(i, { tipo: e.target.value })}>
                {Object.entries(TIPOS_AREA).map(([k, n]) => (
                  <option key={k} value={k}>
                    {n}
                  </option>
                ))}
              </select>
              <span>{fino(l.ha)} ha</span>
              {l.sobre.length > 0 && <small className="neg">Passa por cima de {l.sobre.join(', ')}</small>}
            </li>
          ))}
        </ul>
        {usar.length > 0 && (
          <div className="separa">
            <DesenhoFazenda
              areas={[
                ...r.areas.filter(a => a.fazendaId === fazendaId),
                ...usar.map((l, i) => ({ id: `nova${i}`, nome: l.nome, tipo: l.tipo, areaHa: l.ha, geometria: l.geometria }) as Area),
              ]}
              cor={a => (a.id.startsWith('nova') ? (a.tipo === 'talhao' ? '#f2cf3a' : COR_TIPO[a.tipo]) : 'var(--cartao-3)')}
            />
          </div>
        )}
        <div className="separa">
          <Pilha
            legenda={false}
            partes={usar.map((l, i) => ({
              nome: l.nome,
              v: l.ha,
              cor:
                { talhao: COR_USO.propria, preservacao: COR_USO.preservacao, agua: COR_USO.agua, instalacao: COR_USO.instalacao }[l.tipo] ??
                ['#8fc46a', '#f2cf3a'][i % 2],
            }))}
            fmt={v => `${fino(v)} ha`}
          />
        </div>
        <div role="alert">{erro && <p className="recado erro separa">{erro}</p>}</div>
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
  const { r, pode } = useDados(),
    [abrir, setAbrir] = useState(false)
  return (
    <div className="porta escuro">
      <Foto nome="safras" />
      <div className="porta-dentro porta-inicio">
        <div className="porta-aviso">
          <h1>Vamos cadastrar a primeira fazenda</h1>
          <p>
            Olá, {r.usuario.nome.split(' ')[0]}. Comece pelo nome da propriedade. Depois você desenha os talhões no mapa ou importa o
            arquivo que já tem.
          </p>
          {pode('areas') && (
            <button className="bt canola" onClick={() => setAbrir(true)}>
              Cadastrar fazenda
            </button>
          )}
        </div>
        <ol className="vidro porta-passos">
          {[
            ['Cadastre a fazenda', 'Nome, município e, se tiver à mão, o CAR.'],
            [
              'Coloque os talhões no mapa',
              'Desenhe sobre a imagem de satélite ou importe KML, KMZ, SHP ou GeoJSON. Os hectares saem do desenho.',
            ],
            ['Crie a safra e os cultivos', 'Cultura, data de plantio e meta de cada talhão.'],
            ['Registre o dia a dia', 'Aplicações, chuva, cargas e contas. O custo por hectare e o lucro aparecem sozinhos.'],
          ].map(([t, d], i) => (
            <li key={t}>
              <span aria-hidden>{i + 1}</span>
              <div>
                <b>{t}</b>
                <p>{d}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>
      {abrir && <FormFazenda fechar={() => setAbrir(false)} />}
    </div>
  )
}
