import turfCentroid from '@turf/centroid'
import { useQuery } from '@tanstack/react-query'
import {
  Bug,
  ClipboardCheck,
  CloudLightning,
  Clover,
  Droplets,
  FilePlus2,
  FileText,
  FlaskConical,
  type LucideIcon,
  Map as IconeMapa,
  Microscope,
  Navigation,
  Plus,
  RefreshCw,
  Shovel,
  SprayCan,
  Sprout,
  TriangleAlert,
  Wheat,
  Wrench,
} from 'lucide-react'
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { POSSES, TIPOS_DOCUMENTO } from '../../../shared/nomes.ts'
import { calagem, diasEntre, perimetroM, somarDias } from '../../../shared/regras.ts'
import { trocaTipo } from '../../../shared/rotacao.ts'
import { type Estado, lerSolo, textura } from '../../../shared/solo.ts'
import { fasesDe, type Olhar, oQueOlhar } from '../../../shared/vistoria.ts'
import { fraseAgua, type LinhaAgua, nivel, useAgua, useChuva } from '../comp/agua.tsx'
import { BotaoSeguro, Colunas, Faixa, Foto, Opcoes, Secao, Selo, Silhueta, useDica, Vazio } from '../comp/base.tsx'
import { Comeco } from '../comp/comeco.tsx'
import { useCustos } from '../comp/custos.ts'
import { EditarCultivo, EncerrarCultivo, PlanejarCultivo, SeloCultivo } from '../comp/cultivo.tsx'
import { EmAlqueires } from '../comp/desenho.tsx'
import { Formulario } from '../comp/formulario.tsx'
import type { Controle, Rotulo } from '../comp/Mapa.tsx'
import { LinhaOcorrencia, nomeOcorrencia, NovaOcorrencia, VerOcorrencia } from '../comp/ocorrencia.tsx'
import { custoOperacao, foiFeita, LinhaOperacao, NovaOperacao, VerOperacao } from '../comp/operacao.tsx'
import { EscalaVigor, useSatelite } from '../comp/satelite.tsx'
import { Anel, CartaoFoto, Curvas, fotoCultura, fotoLavoura, Rosca, type Serie, useLargura } from '../comp/vidro.tsx'
import { corNdvi, ndviTxt, tendencia } from '../comp/vigor.ts'
import { api, corArea, custoDireto, custoOperacoes, useAgir, useDados, useIndice } from '../dados.tsx'
import { data, dataAno, fino, ha as txtHa, lerNumero, mes, n0, n1, plural, reais, reaisCurto, semana } from '../formato.ts'
import type { Area, Cultivo, Historico as Passada, Ocorrencia, Operacao } from '../tipos.ts'

const Mapa = lazy(() => import('../comp/Mapa.tsx'))
const FormDocumento = lazy(() => import('./Documentos.tsx').then(m => ({ default: m.FormDocumento })))
const DIA = 86_400_000

export default function Talhao() {
  const { id } = useParams(),
    { r, pode } = useDados(),
    ix = useIndice(),
    a = ix.area.get(id ?? ''),
    agua = useAgua(),
    chuva = useChuva(a?.fazendaId ?? '', 15)
  const [abrir, setAbrir] = useState<'operacao' | 'ocorrencia' | 'cultivo' | 'solo' | 'documento' | null>(null),
    [oc, setOc] = useState<Ocorrencia | null>(null),
    [op, setOp] = useState<Operacao | null>(null)
  const [editar, setEditar] = useState<Cultivo | null>(null),
    [encerrar, setEncerrar] = useState<Cultivo | null>(null),
    [todas, setTodas] = useState(false),
    [vista, setVista] = useState<Olhar | null>(null),
    [cultura, setCultura] = useState('')
  useEffect(() => {
    document.title = `${a?.nome ?? 'Talhão'} | Plantcore`
    setTodas(false)
  }, [a?.nome])
  if (!a || a.tipo !== 'talhao')
    return (
      <>
        <Faixa foto="talhao" titulo="Talhão não encontrado" />
        <div className="conteudo">
          <Vazio
            titulo="Este talhão não está nesta fazenda"
            acao={
              <Link className="bt" to="/">
                Voltar ao mapa
              </Link>
            }
          >
            Ele pode ter sido arquivado ou ser de outra propriedade.
          </Vazio>
        </div>
      </>
    )

  const k = ix.atual.get(a.id),
    c = k && ix.cultura.get(k.culturaId),
    ciclos = ix.ciclos.get(a.id) ?? [],
    molhado = agua.find(l => l.t.id === a.id)
  const ops = r.operacoes.filter(o => o.areaId === a.id),
    abertas = ix.abertas.filter(o => o.areaId === a.id)
  const feitas = ops.filter(foiFeita).sort((x, y) => y.concluidaEm!.localeCompare(x.concluidaEm!)),
    lista = [...abertas, ...feitas]
  const ocorrencias = r.ocorrencias.filter(o => o.areaId === a.id),
    vigor = ix.ndvi.get(a.id) ?? [],
    carencia = ix.carencia.get(a.id)
  const res = k && r.veValores ? ix.resultado(k) : null,
    roteiro = c && k.situacao === 'em_campo' ? oQueOlhar(c.nome, ix.progresso(k).p) : null

  const comAnalise = r.solo.some(s => s.areaId === a.id),
    planejar = (id = '') => {
      setCultura(id)
      setAbrir('cultivo')
    }
  const operacoes = (
    <Secao
      titulo="Operações"
      sub={
        ops.length
          ? `${plural(abertas.length, 'em aberto', 'em aberto')}, ${plural(feitas.length, 'feita', 'feitas')} nesta safra`
          : undefined
      }
    >
      {ops.length ? (
        <>
          <ul className="lista">
            {(todas || lista.length < 8 ? lista : lista.slice(0, 6)).map(o => (
              <LinhaOperacao key={o.id} o={o} semTalhao />
            ))}
          </ul>
          {!todas && lista.length > 7 && (
            <button className="bt claro mais-itens" onClick={() => setTodas(true)}>
              Mostrar mais {lista.length - 6}
            </button>
          )}
        </>
      ) : (
        <Vazio foto="maquina-pulverizador" titulo="Nenhuma operação nesta safra">
          Planeje preparo, plantio, adubação ou aplicação para acompanhar custo e andamento.
        </Vazio>
      )}
    </Secao>
  )
  const vistoria = (
    <Secao
      titulo="Vistoria e ocorrências"
      sub={
        roteiro
          ? `${c!.nome} em ${roteiro.fase}. Na próxima caminhada, procure por:`
          : ocorrencias.length
            ? `${plural(ocorrencias.filter(o => o.situacao === 'aberta').length, 'aberta', 'abertas')} de ${ocorrencias.length} na safra`
            : undefined
      }
      acao={
        pode('monitorar') && (
          <button className="bt claro" onClick={() => setAbrir('ocorrencia')}>
            <Plus size={16} />
            Registrar
          </button>
        )
      }
    >
      {roteiro && (
        <ul className="lista">
          {roteiro.itens.map(i => {
            const Icone = ICONE_OCORRENCIA[i.tipo]
            return (
              <li key={i.nome}>
                <span className="disco">
                  <Icone size={19} strokeWidth={1.6} aria-hidden />
                </span>
                <div className="cresce">
                  <b>{i.nome}</b>
                  <div className="fraco">{i.onde}</div>
                </div>
                {pode('monitorar') && (
                  <button
                    className="bt claro p"
                    onClick={() => {
                      setVista(i)
                      setAbrir('ocorrencia')
                    }}
                  >
                    Encontrei
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {ocorrencias.length > 0 && (
        <>
          {roteiro && <h3 className="lista-titulo">Registradas nesta safra</h3>}
          <ul className="lista">
            {ocorrencias.slice(0, 5).map(o => (
              <LinhaOcorrencia key={o.id} o={o} semTalhao abrir={() => setOc(o)} />
            ))}
          </ul>
        </>
      )}
      {!roteiro && !ocorrencias.length && (
        <Vazio foto="talhao" titulo="Nenhuma ocorrência nesta safra">
          Viu praga, doença, mato ou falha de plantio? Registre com foto e localização na hora, mesmo sem sinal.
        </Vazio>
      )}
    </Secao>
  )
  const solo = <Solo a={a} lancar={() => setAbrir('solo')} />,
    papeis = pode('documentos') && <Papeis a={a} guardar={() => setAbrir('documento')} />

  return (
    <>
      <header className="retrato escuro">
        <div className="cenario" aria-hidden>
          <Foto nome={fotoLavoura(c?.nome)} />
        </div>
        <Retrato a={a} temVigor={vigor.length > 0} />
        <div className="retrato-corpo">
          <div className="retrato-titulo">
            <h1>{a.nome}</h1>
            <p>
              {POSSES[a.posse]}, {fino(a.areaHa)} ha{molhado && `. ${fraseAgua(molhado.a, ix.hoje)}`}
            </p>
            <div className="linha quebra acoes-faixa">
              {pode('operar') && r.safraId && (
                <button className="bt canola" onClick={() => setAbrir('operacao')}>
                  <Plus size={17} />
                  Planejar operação
                </button>
              )}
              {pode('monitorar') && (
                <button className="bt vidrado" onClick={() => setAbrir('ocorrencia')}>
                  <Bug size={17} />
                  Registrar ocorrência
                </button>
              )}
              {k && (
                <Link className="bt vidrado" to={`/talhao/${a.id}/caderno`}>
                  <FileText size={17} />
                  Caderno de campo
                </Link>
              )}
              <Link className="bt vidrado" to={`/?t=${a.id}`}>
                <IconeMapa size={17} />
                Ver na fazenda
              </Link>
            </div>
          </div>
          {k ? (
            <CartaoCultivo k={k} editar={() => setEditar(k)} encerrar={() => setEncerrar(k)} />
          ) : (
            <CartaoLivre a={a} planejar={pode('planejar') && r.safraId ? () => planejar() : undefined} />
          )}
          <div className="numeros vidro retrato-numeros">
            <div>
              <b>
                {fino(k?.areaHa ?? a.areaHa)}
                <small>ha</small>
              </b>
              <span>{k && k.areaHa !== a.areaHa ? 'plantados' : 'de área'}</span>
            </div>
            {!k && (
              <>
                <div>
                  <b>
                    {n0((a.areaHa / ix.haLavoura) * 100)}
                    <small>%</small>
                  </b>
                  <span>da lavoura da fazenda</span>
                </div>
                <div>
                  <b>
                    {n1(perimetroM(a.geometria) / 1000)}
                    <small>km</small>
                  </b>
                  <span>de volta completa</span>
                </div>
                {chuva && (
                  <div>
                    <b>
                      {n0(chuva.mm)}
                      <small>mm</small>
                    </b>
                    <span>{chuva.medida ? 'de chuva em 15 dias' : 'de chuva em 15 dias, estimados'}</span>
                  </div>
                )}
              </>
            )}
            {vigor.length > 0 && (
              <div>
                <b>
                  <i className="gota" style={{ background: corNdvi(vigor.at(-1)!.media) }} />
                  {ndviTxt(vigor.at(-1)!.media)}
                </b>
                <span>de vigor em {data(vigor.at(-1)!.data)}</span>
              </div>
            )}
            {molhado && (
              <div>
                <b>
                  {n0(molhado.a.hoje * 100)}
                  <small>%</small>
                </b>
                <span>de água no solo</span>
              </div>
            )}
            {k && c && (
              <div>
                <b>
                  {n1(k.situacao === 'colhido' ? k.producaoKg / c.kgSaca / k.areaHa : k.metaScHa)}
                  <small>sc/ha</small>
                </b>
                <span>{k.situacao === 'colhido' ? 'colhidas' : 'de meta'}</span>
              </div>
            )}
            {res && (
              <div>
                <b>
                  {reais(res.margemHa)}
                  <small>/ha</small>
                </b>
                <span>{res.projetado ? 'de margem projetada' : 'de margem'}</span>
              </div>
            )}
          </div>
        </div>
      </header>

      <div className="conteudo">
        {!ciclos.length && <OQuePlantar a={a} escolher={pode('planejar') && r.safraId ? planejar : undefined} />}
        {(ciclos.length > 0 || ops.length > 0) && (
          <Secao
            titulo="Linha da safra"
            sub={
              ciclos.length > 1
                ? `${ciclos.map(x => ix.cultura.get(x.culturaId)?.nome).join(' e ')} no mesmo chão. Toque em um ícone para abrir o registro.`
                : 'Tudo o que foi feito e o que está marcado. Toque em um ícone para abrir o registro.'
            }
            acao={
              pode('planejar') && r.safraId ? (
                <button className="bt claro" onClick={() => planejar()}>
                  <Plus size={16} />
                  Planejar cultivo
                </button>
              ) : undefined
            }
          >
            <LinhaSafra
              ciclos={ciclos}
              ops={ops}
              ocorrencias={ocorrencias}
              verOp={setOp}
              verOc={setOc}
              editar={pode('planejar') ? setEditar : undefined}
            />
            {carencia && (
              <div className="miolo encosta">
                <p className="recado atencao">
                  Carência: não colher antes de {data(carencia.ate)}, por causa de {carencia.produto}.
                </p>
              </div>
            )}
          </Secao>
        )}

        {k ? (
          <>
            <div className={molhado ? 'duas estica' : undefined}>
              <Vigor a={a} k={k} />
              {molhado && <Agua l={molhado} />}
            </div>
            <div className="duas iguais">
              {operacoes}
              {res && <Custo k={k} res={res} />}
            </div>
            {solo}
            <div className="duas iguais">
              <Historico a={a} />
              <Contorno a={a} />
              {vistoria}
              {papeis}
            </div>
          </>
        ) : (
          <>
            {comAnalise && solo}
            <div className="duas iguais">
              <Vigor a={a} />
              {operacoes}
              {!comAnalise && solo}
              {vistoria}
              <Historico a={a} />
              <Contorno a={a} />
              {papeis}
            </div>
          </>
        )}
      </div>

      {abrir === 'operacao' && <NovaOperacao areaIds={[a.id]} fechar={() => setAbrir(null)} />}
      {abrir === 'ocorrencia' && (
        <NovaOcorrencia
          areaId={a.id}
          vista={vista ?? undefined}
          fechar={() => {
            setAbrir(null)
            setVista(null)
          }}
        />
      )}
      {abrir === 'cultivo' && <PlanejarCultivo areaIds={[a.id]} culturaId={cultura || undefined} fechar={() => setAbrir(null)} />}
      {abrir === 'solo' && <FormSolo a={a} fechar={() => setAbrir(null)} />}
      {abrir === 'documento' && (
        <Suspense fallback={null}>
          <FormDocumento areaId={a.id} fechar={() => setAbrir(null)} />
        </Suspense>
      )}
      {editar && <EditarCultivo k={editar} fechar={() => setEditar(null)} />}
      {encerrar && <EncerrarCultivo k={encerrar} fechar={() => setEncerrar(null)} />}
      {op && <VerOperacao o={r.operacoes.find(x => x.id === op.id) ?? op} fechar={() => setOp(null)} />}
      {oc && <VerOcorrencia o={r.ocorrencias.find(x => x.id === oc.id) ?? oc} fechar={() => setOc(null)} />}
    </>
  )
}

/** O talhão de verdade, visto do satélite e com relevo. Os vizinhos levam às páginas deles. */
function Retrato({ a, temVigor }: { a: Area; temVigor: boolean }) {
  const { r } = useDados(),
    ix = useIndice(),
    ir = useNavigate(),
    controle = useRef<Controle>({ aproximar() {}, centralizar() {}, desfazer() {}, ir() {}, gps() {} }),
    [camada, setCamada] = useState<'foto' | 'vigor'>('foto')
  const rotulos = useMemo(
    () => Object.fromEntries(r.areas.map((x): [string, Rotulo] => [x.id, { nome: x.nome, cor: corArea(x, ix) }])),
    [r.areas, ix],
  )
  const margem = useMemo(
    () =>
      innerWidth > 1080
        ? { left: 400, right: 400, top: 120, bottom: 190 }
        : innerWidth > 720
          ? { left: 26, right: 26, top: 210, bottom: 70 }
          : { left: 24, right: 24, top: 186, bottom: 214 },
    [],
  )
  const cena = camada === 'vigor' ? (ix.ndvi.get(a.id)?.at(-1)?.cena ?? null) : null
  return (
    <div className="retrato-mapa">
      <Suspense fallback={null}>
        <Mapa
          vitrine
          areas={r.areas}
          rotulos={rotulos}
          selecionada={a.id}
          selecionar={x => x && x !== a.id && ix.area.get(x)?.tipo === 'talhao' && ir(`/talhao/${x}`)}
          cena={cena}
          ocorrencias={SEM_OCORRENCIA}
          aoOcorrencia={() => {}}
          controle={controle}
          margem={margem}
          tres
          silos={SEM_SILO}
        />
      </Suspense>
      <div className="mapa-sombra" />
      {temVigor && (
        <Opcoes<'foto' | 'vigor'>
          rotulo="Camada do mapa"
          valor={camada}
          mudar={setCamada}
          itens={[
            ['foto', 'Imagem'],
            ['vigor', 'Vigor'],
          ]}
        />
      )}
    </div>
  )
}
const SEM_OCORRENCIA: Ocorrencia[] = [],
  SEM_SILO: [] = []

function CartaoCultivo({ k, editar, encerrar }: { k: Cultivo; editar(): void; encerrar(): void }) {
  const { pode } = useDados(),
    ix = useIndice(),
    c = ix.cultura.get(k.culturaId)!,
    p = ix.progresso(k),
    vivo = k.situacao === 'em_campo',
    faltam = diasEntre(ix.hoje, k.colheitaPrevista)
  const t = (k.situacao === 'colhido' ? k.producaoKg : k.metaScHa * k.areaHa * c.kgSaca) / 1000
  return (
    <CartaoFoto foto={fotoCultura(c.nome)} className="retrato-cultivo">
      <div className="entre">
        <div>
          <b>{c.nome}</b>
          {k.variedade && <span>{k.variedade}</span>}
        </div>
        <SeloCultivo k={k} />
      </div>
      <div className="retrato-fase">
        {vivo && (
          <Anel p={p.p} tam={122} traco={7}>
            <b>{p.dia}</b>
            <small>de {p.total} dias</small>
          </Anel>
        )}
        <dl>
          <div>
            <dt>{k.plantioReal ? 'Plantio' : 'Plantio previsto'}</dt>
            <dd>{data(k.plantioReal ?? k.plantioPrevisto)}</dd>
          </div>
          <div>
            <dt>{k.colheitaFinal ? 'Encerrado' : 'Colheita'}</dt>
            <dd>
              {data(k.colheitaFinal ?? k.colheitaPrevista)}
              {vivo && <small>{faltam > 0 ? `em ${plural(faltam, 'dia', 'dias')}` : 'no ponto'}</small>}
            </dd>
          </div>
          <div>
            <dt>{k.situacao === 'colhido' ? 'Colhido' : 'Deve render'}</dt>
            <dd>{n0(t)} t</dd>
          </div>
        </dl>
      </div>
      {(vivo || k.situacao === 'planejado') && (pode('planejar') || (vivo && pode('colheita'))) && (
        <div className="linha quebra">
          {pode('planejar') && (
            <button className="bt vidrado p" onClick={editar}>
              Editar cultivo
            </button>
          )}
          {vivo && (
            <button className="bt vidrado p" onClick={encerrar}>
              Encerrar cultivo
            </button>
          )}
        </div>
      )}
    </CartaoFoto>
  )
}

/** No lugar do cartão da lavoura, o que se sabe do talhão livre e o atalho para o plantio. */
function CartaoLivre({ a, planejar }: { a: Area; planejar?(): void }) {
  const { r } = useDados(),
    ix = useIndice(),
    antes = ultimaColheita(r.historico, a.id),
    solo = r.solo.filter(s => s.areaId === a.id).sort((x, y) => y.data.localeCompare(x.data))[0],
    ficha = antes && ix.cultura.get(antes.culturaId)
  return (
    <CartaoFoto foto="maquina-plantadeira" className="retrato-cultivo">
      <div className="entre">
        <div>
          <b>Livre para plantar</b>
          <span>{ficha ? `Desde ${dataAno(antes.fim)}` : 'Ainda sem cultivo no sistema'}</span>
        </div>
      </div>
      <div className="retrato-fase">
        <dl>
          <div>
            <dt>Última lavoura</dt>
            <dd>{ficha ? `${ficha.nome}, ${n1(antes.producaoKg / ficha.kgSaca / antes.areaHa)} sc/ha` : 'sem registro'}</dd>
          </div>
          <div>
            <dt>Análise de solo</dt>
            <dd>{solo ? dataAno(solo.data) : 'falta lançar'}</dd>
          </div>
        </dl>
      </div>
      {planejar && (
        <div className="linha quebra">
          <button className="bt canola p" onClick={planejar}>
            <Plus size={16} />
            Planejar cultivo
          </button>
        </div>
      )}
    </CartaoFoto>
  )
}
const ultimaColheita = (historico: Passada[], areaId: string) =>
  historico.filter(h => h.areaId === areaId && h.situacao === 'colhido').sort((x, y) => y.fim.localeCompare(x.fim))[0]

/** Cada cultura já diz quantas sacas daria neste talhão. As que fazem rotação com a última lavoura vêm antes. */
function OQuePlantar({ a, escolher }: { a: Area; escolher?(culturaId: string): void }) {
  const { r, pode } = useDados(),
    ix = useIndice(),
    antes = ultimaColheita(r.historico, a.id),
    ultima = antes && ix.cultura.get(antes.culturaId)?.nome
  const meta = (id: string) => {
    const plano = r.cultivos.filter(k => k.culturaId === id && k.metaScHa > 0),
      feito = r.historico.filter(h => h.culturaId === id && h.situacao === 'colhido'),
      kg = ix.cultura.get(id)!.kgSaca
    const ha = (l: { areaHa: number }[]) => l.reduce((s, x) => s + x.areaHa, 0)
    return plano.length
      ? plano.reduce((s, k) => s + k.metaScHa * k.areaHa, 0) / ha(plano)
      : feito.length
        ? feito.reduce((s, h) => s + h.producaoKg / kg, 0) / ha(feito)
        : 0
  }
  const troca = (nome: string) => !!ultima && trocaTipo(ultima, nome)
  const itens = r.culturas
    .map(c => ({ c, m: meta(c.id), boa: troca(c.nome) }))
    .sort((x, y) => Number(y.boa) - Number(x.boa) || Number(y.m > 0) - Number(x.m > 0))
    .slice(0, 5)
  return (
    <Comeco
      titulo={`O que plantar em ${a.nome}?`}
      texto={
        ultima
          ? `A última lavoura aqui foi ${ultima.toLowerCase()}. Alternar gramínea e folha larga quebra o ciclo de pragas e doenças.`
          : `São ${txtHa(a.areaHa)} hectares livres nesta safra. Escolha a cultura e o plano já abre com o talhão preenchido.`
      }
      itens={[
        ...itens.map(({ c, m, boa }) => ({
          titulo: c.nome,
          foto: fotoCultura(c.nome),
          texto: [
            m
              ? `Com ${n0(m)} sc/ha, dá ${n0(m * a.areaHa)} sacas aqui.`
              : r.veValores && c.precoRef
                ? `Saca de ${n0(c.kgSaca)} kg, a ${reais(c.precoRef)} de referência.`
                : `Saca de ${n0(c.kgSaca)} kg.`,
            boa && 'Boa troca para o solo.',
          ]
            .filter(Boolean)
            .join(' '),
          tocar: escolher ? () => escolher(c.id) : undefined,
          para: !escolher && pode('planejar') ? '/safra' : undefined,
        })),
        ...(r.culturas.length < 6 && pode('planejar')
          ? [
              {
                titulo: 'Outra cultura',
                foto: 'cultura-feijao',
                texto: 'Cadastre feijão, café, arroz, hortaliças e o que mais plantar.',
                para: '/cadastros',
              },
            ]
          : []),
      ]}
    />
  )
}

const ICONE_OCORRENCIA: Record<Olhar['tipo'], LucideIcon> = {
  praga: Bug,
  doenca: Microscope,
  daninha: Clover,
  falha: Sprout,
  agua: Droplets,
  clima: CloudLightning,
  outro: ClipboardCheck,
}
const ICONE_OPERACAO: Record<string, LucideIcon> = {
  preparo: Shovel,
  plantio: Sprout,
  adubacao: FlaskConical,
  pulverizacao: SprayCan,
  irrigacao: Droplets,
  colheita: Wheat,
  outro: Wrench,
}
/** Cultivos, operações e ocorrências do ano na mesma régua de tempo. */
function LinhaSafra({
  ciclos,
  ops,
  ocorrencias,
  verOp,
  verOc,
  editar,
}: {
  ciclos: Cultivo[]
  ops: Operacao[]
  ocorrencias: Ocorrencia[]
  verOp(o: Operacao): void
  verOc(o: Ocorrencia): void
  editar?(k: Cultivo): void
}) {
  const { r } = useDados(),
    ix = useIndice(),
    dica = useDica(),
    [ref, W] = useLargura<HTMLDivElement>()
  const inicio = (k: Cultivo) => k.plantioReal ?? k.plantioPrevisto,
    fim = (k: Cultivo) => k.colheitaFinal ?? k.colheitaPrevista,
    quandoOp = (o: Operacao) => (foiFeita(o) ? o.concluidaEm!.slice(0, 10) : o.dataPrevista)
  const datas = [...ciclos.flatMap(k => [inicio(k), fim(k)]), ...ops.map(quandoOp)].sort(),
    de = somarDias(datas[0], -8),
    ate = somarDias(datas.at(-1)!, 10),
    total = Math.max(1, diasEntre(de, ate))
  const x = (d: string) => (diasEntre(de, d) / total) * 100,
    hoje = x(ix.hoje)
  const meses: string[] = []
  for (let d = new Date(`${de.slice(0, 7)}-01T12:00:00Z`); ; d.setUTCMonth(d.getUTCMonth() + 1)) {
    const m = d.toISOString().slice(0, 10)
    if (m > ate) break
    if (m >= de) meses.push(m)
  }
  // Ícones próximos descem para a fileira de baixo.
  const itens = [
    ...ops.map(o => ({
      id: o.id,
      d: quandoOp(o),
      Icone: ICONE_OPERACAO[o.tipo] ?? Wrench,
      classe: foiFeita(o) ? 'feita' : o.situacao === 'em_andamento' ? 'agora' : o.dataPrevista < ix.hoje ? 'atrasada' : '',
      texto: `${o.titulo}\n${foiFeita(o) ? 'Feita' : o.situacao === 'em_andamento' ? 'Em andamento, prevista' : 'Marcada'} em ${data(quandoOp(o))}${r.veValores && custoOperacao(o) ? `\n${reais(custoOperacao(o) / (o.areaFeitaHa ?? o.areaPrevistaHa))}/ha` : ''}`,
      abrir: () => verOp(o),
    })),
    ...ocorrencias
      .filter(o => o.em.slice(0, 10) >= de && o.em.slice(0, 10) <= ate)
      .map(o => ({
        id: o.id,
        d: o.em.slice(0, 10),
        Icone: TriangleAlert,
        classe: o.situacao === 'aberta' ? 'alerta' : 'alerta feita',
        texto: `${nomeOcorrencia(o)}, ${o.situacao === 'aberta' ? 'aberta' : 'resolvida'}\n${data(o.em.slice(0, 10))}`,
        abrir: () => verOc(o),
      })),
  ].sort((p, q) => p.d.localeCompare(q.d))
  const estreita = W < 500,
    passo = estreita ? 35 : 38
  const pontas: number[] = [],
    lugares = itens.map(i => {
      const px = (x(i.d) / 100) * W
      let l = pontas.findIndex(p => px - p >= passo - 2)
      if (l < 0) l = pontas.length
      pontas[l] = px
      return l
    })
  return (
    <div className="linha-safra">
      <div ref={ref} style={{ height: (estreita ? 150 : 134) + pontas.length * passo }}>
        {meses.map(m => (
          <span key={m} className="ls-mes" style={{ left: `${x(m)}%` }}>
            {mes(m)}
          </span>
        ))}
        {ciclos.map(k => {
          const c = ix.cultura.get(k.culturaId)!,
            l = x(inicio(k)),
            w = x(fim(k)) - l,
            p = k.situacao === 'em_campo' ? Math.max(0, Math.min(1, (hoje - l) / w)) : k.situacao === 'planejado' ? 0 : 1
          const texto =
            k.situacao === 'colhido'
              ? `${n1(k.producaoKg / c.kgSaca / k.areaHa)} sc/ha colhidas`
              : k.situacao === 'perdido'
                ? 'perdido'
                : `meta de ${n1(k.metaScHa)} sc/ha`
          return (
            <button
              key={k.id}
              type="button"
              className="ls-cultivo"
              style={{ left: `${l}%`, width: `${w}%`, color: c.cor }}
              {...dica(`${c.nome}${k.variedade ? `, ${k.variedade}` : ''}\n${dataAno(inicio(k))} a ${dataAno(fim(k))}\n${texto}`)}
              onClick={editar && (k.situacao === 'em_campo' || k.situacao === 'planejado') ? () => editar(k) : undefined}
            >
              <i style={{ width: `${p * 100}%` }} />
              <span>
                <b>{c.nome}</b> {(w / 100) * W > 190 && texto}
              </span>
            </button>
          )
        })}
        {ciclos.flatMap(k => {
          const l = x(inicio(k)),
            w = x(fim(k)) - l
          return fasesDe(ix.cultura.get(k.culturaId)!.nome).map(f => {
            const largura = (((f.ate - f.de) * w) / 100) * W
            return (
              <span
                key={k.id + f.nome}
                className="ls-fase"
                style={{ left: `${l + f.de * w}%`, width: `${(f.ate - f.de) * w}%` }}
                title={f.nome}
              >
                {largura > (estreita ? f.nome.length * 6.6 + 9 : 62) && f.nome}
              </span>
            )
          })
        })}
        {itens.map((i, n) => (
          <button
            key={i.id}
            type="button"
            className={`ls-item ${i.classe}`}
            style={{ left: `${x(i.d)}%`, top: 126 + lugares[n] * passo }}
            aria-label={i.texto.replace(/\n/g, ', ')}
            {...dica(i.texto)}
            onClick={i.abrir}
          >
            <i.Icone size={16} strokeWidth={1.8} aria-hidden />
          </button>
        ))}
        {hoje >= 0 && hoje <= 100 && (
          <span className="ls-hoje" style={{ left: `${hoje}%` }}>
            <b>hoje</b>
          </span>
        )}
      </div>
      <ul className="legenda legenda-linha">
        <li>
          <i className="ls-chave feita" />
          <span>feita</span>
        </li>
        <li>
          <i className="ls-chave" />
          <span>marcada</span>
        </li>
        {itens.some(i => i.classe === 'atrasada') && (
          <li>
            <i className="ls-chave atrasada" />
            <span>atrasada</span>
          </li>
        )}
        {ocorrencias.length > 0 && (
          <li>
            <i className="ls-chave alerta" />
            <span>ocorrência</span>
          </li>
        )}
      </ul>
    </div>
  )
}

/** Este talhão contra os outros com a mesma cultura: a diferença aparece antes de o olho ver. */
function Vigor({ a, k }: { a: Area; k?: Cultivo }) {
  const ix = useIndice(),
    { buscando, buscar } = useSatelite(),
    meus = ix.ndvi.get(a.id) ?? [],
    muda = tendencia(meus),
    c = k && ix.cultura.get(k.culturaId),
    baixo = ix.vigorBaixo.find(v => v.areaId === a.id)
  const irmaos = ix.talhoes.filter(
      t =>
        t.id !== a.id &&
        k?.situacao === 'em_campo' &&
        ix.atual.get(t.id)?.situacao === 'em_campo' &&
        ix.atual.get(t.id)?.culturaId === k.culturaId,
    ),
    base = irmaos.length ? irmaos : ix.talhoes.filter(t => t.id !== a.id)
  const dias = new Map<string, { s: number; ha: number }>()
  for (const t of base)
    for (const n of ix.ndvi.get(t.id) ?? []) {
      const d = dias.get(n.data) ?? { s: 0, ha: 0 }
      dias.set(n.data, { s: d.s + n.media * t.areaHa, ha: d.ha + t.areaHa })
    }
  const series: Serie[] = [
    { nome: a.nome, cor: c?.cor ?? 'var(--folha)', pontos: meus.map(n => ({ x: Date.parse(n.data) / DIA, v: n.media })), fundo: true },
    {
      nome: irmaos.length ? `outros de ${c!.nome.toLowerCase()}` : 'média da fazenda',
      cor: 'var(--tinta-3)',
      pontos: [...dias].map(([d, v]) => ({ x: Date.parse(d) / DIA, v: v.s / v.ha })).sort((p, q) => p.x - q.x),
    },
  ].filter(s => s.pontos.length > 1)
  const xs = series.flatMap(s => s.pontos.map(p => p.x)),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    dia = (x: number) => data(new Date(x * DIA).toISOString().slice(0, 10))
  return (
    <Secao
      titulo="Vigor por satélite"
      sub={
        meus.length > 1
          ? `Índice NDVI de 0 a 1${muda ? `. ${muda[0].toUpperCase()}${muda.slice(1)} desde a passagem anterior` : ''}.`
          : undefined
      }
    >
      {meus.length > 1 ? (
        <div className="miolo encosta">
          <Curvas
            series={series}
            min={0}
            max={1}
            fmt={ndviTxt}
            fmtX={dia}
            marcas={[x0, x0 + (x1 - x0) / 3, x0 + ((x1 - x0) * 2) / 3, x1]}
            altura={232}
            rotulo={`Vigor de ${a.nome} comparado com ${series[1]?.nome ?? 'a fazenda'}`}
          />
          {baixo && (
            <p className="recado atencao">
              Está em {ndviTxt(baixo.media)}, e talhões parecidos estão em {ndviTxt(baixo.esperado)}. Vale caminhar e procurar falha, praga
              ou excesso de água.
            </p>
          )}
        </div>
      ) : (
        <Vazio
          foto="safras"
          titulo="O satélite ainda não mediu aqui"
          acao={
            <button className="bt claro" onClick={() => void buscar(a.fazendaId)} disabled={buscando}>
              <RefreshCw size={16} className={buscando ? 'girando' : ''} />
              {buscando ? 'Buscando' : 'Buscar medições'}
            </button>
          }
        >
          Ele passa a cada cinco dias e mostra, sem drone nem sensor, onde a lavoura está fraca.
          <EscalaVigor pontas={['solo à mostra', 'lavoura cheia']} />
        </Vazio>
      )}
    </Secao>
  )
}

function Agua({ l: { a } }: { l: LinhaAgua }) {
  const ix = useIndice(),
    dica = useDica()
  return (
    <Secao titulo="Água no solo" sub={fraseAgua(a, ix.hoje)}>
      <div className="miolo agua-um">
        <p className="numero-grande">
          {n0(a.hoje * 100)}
          <small>% da reserva</small>
        </p>
        <span className={`tanque ${nivel(a.hoje)}`} role="img" aria-label={`Reserva em ${n0(a.hoje * 100)}%`}>
          <i style={{ width: `${a.hoje * 100}%` }} />
        </span>
        <p>
          {n0(a.mm)} de {n0(a.cabe)} mm ao alcance das raízes. A lavoura gasta cerca de {n0(a.consumo)} mm por dia.
        </p>
        <div className="agua-dias">
          {a.previsao.map(d => (
            <span
              key={d.data}
              {...dica(
                `${data(d.data)}: reserva em ${n0(d.p * 100)}%\n${d.chuva >= 0.5 ? `${n0(d.chuva)} mm de chuva prevista` : 'sem chuva prevista'}`,
              )}
            >
              <i className={nivel(d.p)}>{n0(d.p * 100)}</i>
              <small>{semana(d.data)}</small>
            </span>
          ))}
        </div>
      </div>
    </Secao>
  )
}

function Custo({ k, res }: { k: Cultivo; res: ReturnType<ReturnType<typeof useIndice>['resultado']> }) {
  const partes = useCustos()([k]),
    gasto = custoDireto(k),
    porHa = gasto / k.areaHa,
    usado = custoOperacoes(k) / k.areaHa,
    passou = usado > (k.orcamentoHa ?? 0)
  return (
    <Secao
      titulo="Custo e margem"
      sub={
        res.projetado
          ? 'Projeção com a meta e o orçamento, ou com o que já foi gasto, se for maior.'
          : 'Resultado com a produção pesada na balança.'
      }
    >
      <div className="miolo encosta espalha">
        {gasto > 0 && (
          <div className="custo-roda">
            <Rosca partes={partes} fmt={v => reais(v)} traco={26} rotulo="Custo por tipo">
              <span className="rosca-meio">
                <b>{reais(porHa)}</b>
                <small>por hectare já gastos</small>
              </span>
            </Rosca>
            <ul className="legenda">
              {partes.map(p => (
                <li key={p.nome}>
                  <i className="ponto" style={{ background: p.cor }} />
                  {p.nome}
                  <span>{reaisCurto(p.v)}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {!!k.orcamentoHa && gasto > 0 && (
          <div className="orcado">
            <p>
              <b>{n0((usado / k.orcamentoHa) * 100)}%</b> do orçamento de {reais(k.orcamentoHa)} por hectare já foi usado nas operações
              {passou && ', passou do previsto'}
            </p>
            <div className="trilho">
              <i
                style={{ width: `${Math.min(100, (usado / k.orcamentoHa) * 100)}%`, background: passou ? 'var(--terra)' : 'var(--folha)' }}
              />
            </div>
          </div>
        )}
        <dl className="pares quatro-pares">
          <div>
            <dt>Custo por hectare</dt>
            <dd>{reais(res.custoHa)}</dd>
          </div>
          <div>
            <dt>Custo por saca</dt>
            <dd>{res.custoSaca == null ? 'sem produção' : reais(res.custoSaca, 2)}</dd>
          </div>
          <div>
            <dt>Empata com</dt>
            <dd>{res.equilibrioScHa == null ? 'sem preço' : `${n1(res.equilibrioScHa)} sc/ha`}</dd>
          </div>
          <div>
            <dt>Margem do talhão</dt>
            <dd className={res.margem < 0 ? 'neg' : 'pos'}>{reaisCurto(res.margem)}</dd>
          </div>
        </dl>
      </div>
    </Secao>
  )
}

// ───────────── Solo ─────────────
const NUTRIENTES: [string, string, string][] = [
  ['ph', 'pH em água', ''],
  ['materiaOrganica', 'Matéria orgânica', '%'],
  ['argila', 'Argila', '%'],
  ['fosforo', 'Fósforo', 'mg/dm³'],
  ['potassio', 'Potássio', 'mg/dm³'],
  ['ctc', 'CTC a pH 7', 'cmolc/dm³'],
  ['vBases', 'Saturação por bases', '%'],
]
const CONSELHO: Record<string, string> = {
  ph: 'pH fora da faixa trava os nutrientes que já estão no solo. Veja o calcário ao lado.',
  vBases: 'Falta cálcio e magnésio na conta. Calcário costuma render mais que adubo aqui.',
  fosforo: 'Reforce o fósforo na linha de plantio e planeje a correção com o agrônomo.',
  potassio: 'O potássio pode faltar no enchimento de grãos. Planeje a cobertura.',
  materiaOrganica: 'Palhada e plantas de cobertura constroem matéria orgânica ano a ano.',
}
function Solo({ a, lancar }: { a: Area; lancar(): void }) {
  const { r, pode } = useDados(),
    { agir } = useAgir(),
    l = r.solo.filter(s => s.areaId === a.id).sort((x, y) => y.data.localeCompare(x.data)),
    s = l[0],
    uf = r.fazendas.find(f => f.id === a.fazendaId)?.uf ?? ''
  const [alvo, setAlvo] = useState('70'),
    [prnt, setPrnt] = useState('80'),
    v2 = lerNumero(alvo) || 0,
    pr = lerNumero(prnt) || 0
  const t = s?.vBases != null && s.ctc != null && pr > 0 ? calagem(s.vBases, v2, s.ctc, pr) : null,
    lido = s && lerSolo(s, l[1], uf)
  const detalhe =
    s &&
    [
      s.argila != null && `solo ${s.argila >= 15 && s.argila < 35 ? 'de ' : ''}${textura(s.argila)}, com ${n0(s.argila)} % de argila`,
      s.ctc != null && `CTC de ${n1(s.ctc)}`,
    ]
      .filter(Boolean)
      .join(' e ')
  const selo: Record<Estado, 'bom' | 'atencao' | 'ruim'> = { bom: 'bom', atencao: 'atencao', ruim: 'ruim' }
  return (
    <Secao
      titulo="Solo"
      sub={s && `Análise de ${dataAno(s.data)}${detalhe ? `: ${detalhe}` : ''}.`}
      acao={
        pode('monitorar') ? (
          <button className="bt claro" onClick={lancar}>
            <Plus size={16} />
            Lançar análise
          </button>
        ) : undefined
      }
    >
      {s && lido ? (
        <div className="miolo solo">
          <div>
            <div className="solo-escala" aria-hidden>
              <span>muito baixo</span>
              <span>baixo</span>
              <span>médio</span>
              <span>alto</span>
              <span>muito alto</span>
            </div>
            <ul className="solo-lista">
              {lido.leituras.map(x => (
                <li key={x.chave}>
                  <span>
                    <b>{x.nome}</b>
                    <small>{x.antes != null && x.antes !== x.valor ? `antes ${n1(x.antes)}` : ' '}</small>
                  </span>
                  <span className="solo-regua" role="img" aria-label={`${x.nome} em ${n1(x.valor)} ${x.un}, ${x.classe}`}>
                    <i />
                    <i />
                    <i />
                    <i />
                    <i />
                    <u className={x.estado} style={{ left: `${x.pos * 100}%` }} />
                  </span>
                  <span>
                    <b>
                      {n1(x.valor)} {x.un}
                    </b>
                    <Selo tipo={selo[x.estado]}>{x.classe}</Selo>
                  </span>
                </li>
              ))}
            </ul>
            {(s.argila == null || s.ctc == null) && (
              <p className="fraco">
                Lance também {[s.argila == null && 'a argila', s.ctc == null && 'a CTC'].filter(Boolean).join(' e ')}: sem isso não dá para
                dizer se {s.argila == null ? 'o fósforo' : 'o potássio'} está baixo.
              </p>
            )}
          </div>
          <div className="solo-lado">
            {!lido.limita && lido.leituras.length > 2 && (
              <p className="recado bom">
                <b>Nada no solo limita a produção hoje.</b> O que foi medido está no médio ou acima. Reponha o que a colheita leva para
                manter assim.
              </p>
            )}
            {lido.limita && (
              <p className={`recado ${lido.limita.estado === 'ruim' ? 'erro' : 'atencao'}`}>
                <b>
                  O que mais limita: {lido.limita.nome.toLowerCase().replace('ph', 'pH')} {lido.limita.classe}.
                </b>{' '}
                {CONSELHO[lido.limita.chave]}
              </p>
            )}
            {t != null && (
              <div className="calagem">
                <h3>Quanto calcário colocar</h3>
                <div className="linha quebra">
                  <label>
                    Elevar bases para
                    <span className="com-sufixo">
                      <input className="entrada" inputMode="decimal" value={alvo} onChange={e => setAlvo(e.target.value)} />
                      <span>%</span>
                    </span>
                  </label>
                  <label>
                    PRNT do calcário
                    <span className="com-sufixo">
                      <input className="entrada" inputMode="decimal" value={prnt} onChange={e => setPrnt(e.target.value)} />
                      <span>%</span>
                    </span>
                  </label>
                </div>
                <p className="numero-grande">
                  {t > 0 ? (
                    <>
                      {n1(t)}
                      <small>t/ha, {n0(t * a.areaHa)} t no talhão</small>
                    </>
                  ) : (
                    <>
                      0<small>já está acima desse alvo</small>
                    </>
                  )}
                </p>
              </div>
            )}
            <small className="fraco">
              {lido.fonte} A recomendação final é do agrônomo.
              {pode('operar') && (
                <>
                  {' '}
                  <BotaoSeguro
                    className="link fraco"
                    confirmar="Tocar de novo para excluir"
                    fazer={async () => {
                      await agir('soloExcluir', { id: s.id }, 'Análise de solo', 'Análise excluída.')
                    }}
                  >
                    Excluir esta análise
                  </BotaoSeguro>
                </>
              )}
            </small>
          </div>
        </div>
      ) : (
        <Vazio foto="insumo-corretivos" titulo="Nenhuma análise de solo">
          Lance os números do laudo para saber o que está baixo, acompanhar a evolução e calcular o calcário.
        </Vazio>
      )}
    </Secao>
  )
}
function FormSolo({ a, fechar }: { a: Area; fechar(): void }) {
  const ix = useIndice()
  return (
    <Formulario
      acao="solo"
      titulo="Lançar análise de solo"
      sub={`Talhão ${a.nome}. Preencha o que estiver no laudo.`}
      botao="Lançar análise"
      feito="Análise lançada."
      fechar={fechar}
      inicial={{ areaId: a.id, data: ix.hoje }}
      campos={[
        { k: 'data', rotulo: 'Data da coleta', tipo: 'data' },
        ...NUTRIENTES.map(([k, rotulo, sufixo]) => ({ k, rotulo, sufixo, tipo: 'numero' as const, meia: true, opcional: true })),
      ]}
    />
  )
}

// ───────────── Histórico, contorno e documentos ─────────────
function Historico({ a }: { a: Area }) {
  const { r } = useDados(),
    ix = useIndice(),
    l = r.historico
      .filter(h => h.areaId === a.id && h.situacao === 'colhido')
      .sort((x, y) => x.inicio.localeCompare(y.inicio))
      .slice(-8)
  if (!l.length) return null
  return (
    <Secao titulo="Produtividade por safra" sub="Sacas por hectare, com o peso já descontado na classificação.">
      <div className="miolo encosta">
        <Colunas
          altura={210}
          itens={l.map(h => {
            const c = ix.cultura.get(h.culturaId)!,
              v = h.producaoKg / c.kgSaca / h.areaHa
            return {
              nome: `${c.nome} ${h.fim.slice(2, 4)}`,
              v,
              txt: n1(v),
              cor: c.cor,
              dica: `${c.nome}${h.variedade ? `, ${h.variedade}` : ''}\nSafra ${h.safra}: ${n1(v)} sc/ha em ${fino(h.areaHa)} ha`,
            }
          })}
        />
      </div>
    </Secao>
  )
}

/** Medidas do desenho e cada mudança guardada: explica por que os hectares mudaram. */
function Contorno({ a }: { a: Area }) {
  const ix = useIndice(),
    [aberto, setAberto] = useState(false),
    [lng, lat] = useMemo(() => turfCentroid(a.geometria).geometry.coordinates, [a.geometria]),
    grau = (v: number) => v.toFixed(5).replace('.', ',')
  const { data: l, error } = useQuery({
    queryKey: ['contornos', a.id, a.areaHa],
    enabled: aberto,
    queryFn: () =>
      api<{ id: string; geometria: Area['geometria']; areaHa: number; em: string; usuario: string | null }[]>(`/areas/${a.id}/contornos`),
  })
  return (
    <Secao titulo="Contorno e localização">
      <div className="miolo contorno">
        <Silhueta area={a} cor={corArea(a, ix)} tam={148} />
        <dl className="pares">
          <div>
            <dt>Área pelo desenho</dt>
            <dd>{fino(a.areaHa)} ha</dd>
          </div>
          <div>
            <dt>Volta completa</dt>
            <dd>{n1(perimetroM(a.geometria) / 1000)} km</dd>
          </div>
          <EmAlqueires ha={a.areaHa} fazendaId={a.fazendaId} />
          <div className="toda">
            <dt>Centro do talhão</dt>
            <dd>
              {grau(lat)}, {grau(lng)}
            </dd>
          </div>
        </dl>
        <div className="linha quebra toda">
          <a
            className="bt claro"
            href={`https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(6)}`}
            target="_blank"
            rel="noreferrer"
          >
            <Navigation size={16} />
            Abrir rota até aqui
          </a>
          {!aberto && (
            <button className="bt claro" onClick={() => setAberto(true)}>
              Ver mudanças de contorno
            </button>
          )}
        </div>
      </div>
      {aberto &&
        (l ? (
          <ul className="lista">
            {l.map((x, i) => (
              <li key={x.id}>
                <Silhueta area={{ ...a, geometria: x.geometria }} cor={i ? 'var(--tinta-3)' : 'var(--folha)'} tam={34} />
                <div className="cresce">
                  <b>{fino(x.areaHa)} ha</b>
                  {!i && ' (atual)'}
                  <div className="fraco">
                    {dataAno(x.em)}
                    {x.usuario && `, por ${x.usuario}`}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="miolo encosta">
            <p className="fraco">{error ? 'Conecte à internet para ver o histórico.' : 'Carregando'}</p>
          </div>
        ))}
    </Secao>
  )
}

const DA_FAZENDA = ['car', 'matricula', 'georreferenciamento', 'licenca', 'outorga', 'arrendamento', 'ccir', 'itr']
function Papeis({ a, guardar }: { a: Area; guardar(): void }) {
  const { r } = useDados(),
    ix = useIndice()
  const l = [
    ...r.documentos.filter(d => d.areaId === a.id),
    ...r.documentos.filter(d => !d.areaId && d.fazendaId === a.fazendaId && DA_FAZENDA.includes(d.tipo)),
  ].slice(0, 6)
  return (
    <Secao
      titulo="Documentos"
      sub="Do talhão e da propriedade onde ele está."
      acao={
        <button className="bt claro" onClick={guardar}>
          <FilePlus2 size={16} />
          Guardar
        </button>
      }
    >
      {l.length ? (
        <ul className="lista vencem">
          {l.map(d => (
            <li key={d.id}>
              <FileText className="bolinha-solta" size={20} strokeWidth={1.6} aria-hidden />
              <Link to={`/documentos?d=${d.id}`} className="cresce">
                <b>{d.nome}</b>
                <div className="fraco">
                  {TIPOS_DOCUMENTO[d.tipo as keyof typeof TIPOS_DOCUMENTO]}
                  {!d.areaId && ', da propriedade'}
                </div>
              </Link>
              {d.validade && (
                <Selo tipo={d.validade < ix.hoje ? 'ruim' : diasEntre(ix.hoje, d.validade) <= 60 ? 'atencao' : ''}>
                  {d.validade < ix.hoje ? 'venceu' : 'vale até'} {dataAno(d.validade)}
                </Selo>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <Vazio foto="documentos" titulo="Nenhum documento">
          Guarde aqui o laudo de solo, o receituário agronômico ou o contrato de arrendamento deste talhão.
        </Vazio>
      )}
    </Secao>
  )
}
