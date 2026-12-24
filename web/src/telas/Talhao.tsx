import { useQuery } from '@tanstack/react-query'
import { Bug, FileText, Map as IconeMapa, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useParams } from 'react-router'
import { POSSES } from '../../../shared/esquemas.ts'
import { calagem } from '../../../shared/regras.ts'
import { BotaoSeguro, Colunas, Faixa, Linha, Pilha, Secao, Silhueta, Vazio } from '../comp/base.tsx'
import { EditarCultivo, EncerrarCultivo, PlanejarCultivo, SeloCultivo } from '../comp/cultivo.tsx'
import { Formulario } from '../comp/formulario.tsx'
import { LinhaOcorrencia, NovaOcorrencia, VerOcorrencia } from '../comp/ocorrencia.tsx'
import { foiFeita, LinhaOperacao, NovaOperacao } from '../comp/operacao.tsx'
import { ndviTxt, tendencia } from '../comp/vigor.ts'
import { api, corArea, custoDireto, useAgir, useDados, useIndice } from '../dados.tsx'
import { data, dataAno, lerNumero, n1, plural, reais } from '../formato.ts'
import type { Area, Cultivo, Ocorrencia } from '../tipos.ts'

export const CORES_CUSTO = { Insumos: '#2F8F4E', Máquinas: '#E0A100', Diesel: '#8A5A9E', 'Mão de obra': '#C2562D', Outros: '#3E86C6' }
export const partesCusto = (ks: Cultivo[]) => {
  const soma = (f: (k: Cultivo) => number | null) => ks.reduce((s, k) => s + (f(k) ?? 0), 0)
  const v = [soma((k) => k.custoInsumos), soma((k) => k.custoMaquinas), soma((k) => k.custoCombustivel), soma((k) => k.custoMaoObra), soma((k) => k.custoOutros)]
  return Object.entries(CORES_CUSTO).map(([nome, cor], i) => ({ nome, cor, v: v[i] }))
}

export default function Talhao() {
  const { id } = useParams(), { r, pode } = useDados(), ix = useIndice(), a = ix.area.get(id ?? '')
  const [abrir, setAbrir] = useState<'operacao' | 'ocorrencia' | 'cultivo' | 'solo' | null>(null), [oc, setOc] = useState<Ocorrencia | null>(null)
  const [editar, setEditar] = useState<Cultivo | null>(null), [encerrar, setEncerrar] = useState<Cultivo | null>(null)
  if (!a || a.tipo !== 'talhao')
    return (
      <>
        <Faixa foto="talhao" titulo="Talhão não encontrado" />
        <div className="conteudo">
          <Vazio titulo="Este talhão não está nesta fazenda" acao={<Link className="bt" to="/">Voltar ao mapa</Link>}>
            Ele pode ter sido arquivado ou ser de outra propriedade.
          </Vazio>
        </div>
      </>
    )

  const k = ix.atual.get(a.id), c = k && ix.cultura.get(k.culturaId), p = k && ix.progresso(k), ciclos = ix.ciclos.get(a.id) ?? []
  const ops = r.operacoes.filter((o) => o.areaId === a.id), abertas = ix.abertas.filter((o) => o.areaId === a.id)
  const feitas = ops.filter(foiFeita).sort((x, y) => y.concluidaEm!.localeCompare(x.concluidaEm!))
  const ocorrencias = r.ocorrencias.filter((o) => o.areaId === a.id), vigor = ix.ndvi.get(a.id) ?? [], muda = tendencia(vigor), carencia = ix.carencia.get(a.id)
  const res = k && r.veValores ? ix.resultado(k) : null, custo = k ? custoDireto(k) : 0

  return (
    <>
      <Faixa
        foto="talhao"
        titulo={a.nome}
        sub={
          <>
            {POSSES[a.posse]}, {n1(a.areaHa)} ha{c && p && `. ${c.nome}${k.variedade ? ` ${k.variedade}` : ''}, ${k.situacao === 'em_campo' ? `dia ${p.dia} de ${p.total}` : k.situacao === 'planejado' ? `plantio em ${data(k.plantioPrevisto)}` : k.situacao === 'colhido' ? 'colhido' : 'perdido'}`}
          </>
        }
        numeros={[
          [<>{n1(k?.areaHa ?? a.areaHa)}<small>ha</small></>, k && k.areaHa !== a.areaHa ? 'plantados' : 'de área'],
          ...(vigor.length ? [[ndviTxt(vigor.at(-1)!.media), `vigor em ${data(vigor.at(-1)!.data)}`] as [React.ReactNode, string]] : []),
          ...(k && c ? [[<>{n1(k.situacao === 'colhido' ? k.producaoKg / c.kgSaca / k.areaHa : k.metaScHa)}<small>sc/ha</small></>, k.situacao === 'colhido' ? 'colhidas' : 'de meta'] as [React.ReactNode, string]] : []),
          ...(res ? [[<>{reais(res.margemHa)}<small>/ha</small></>, res.projetado ? 'margem projetada' : 'margem'] as [React.ReactNode, string]] : []),
        ]}
      >
        <div className="linha quebra acoes-faixa">
          <Silhueta area={a} cor={corArea(a, ix)} tam={58} contorno="#fff" />
          {pode('operar') && r.safraId && (
            <button className="bt canola" onClick={() => setAbrir('operacao')}>
              <Plus size={17} />
              Planejar operação
            </button>
          )}
          {pode('monitorar') && (
            <button className="bt vidrado" onClick={() => setAbrir('ocorrencia')}>
              <Bug size={17} />
              Ocorrência
            </button>
          )}
          <Link className="bt vidrado" to={`/?t=${a.id}`}>
            <IconeMapa size={17} />
            Ver no mapa
          </Link>
          {k && (
            <Link className="bt vidrado" to={`/talhao/${a.id}/caderno`}>
              <FileText size={17} />
              Caderno de campo
            </Link>
          )}
        </div>
      </Faixa>

      <div className="conteudo">
        <div className="duas">
          <div>
            <Secao
              titulo="Cultivos da safra"
              acao={
                pode('planejar') && r.safraId ? (
                  <button className="bt claro" onClick={() => setAbrir('cultivo')}>
                    <Plus size={16} />
                    Planejar cultivo
                  </button>
                ) : undefined
              }
            >
              {ciclos.length ? (
                <ul className="lista">
                  {ciclos.map((x) => (
                    <LinhaCultivo key={x.id} k={x} editar={() => setEditar(x)} encerrar={() => setEncerrar(x)} />
                  ))}
                </ul>
              ) : (
                <Vazio titulo="Nada plantado nem planejado nesta safra" />
              )}
              {carencia && (
                <p className="recado atencao separa">
                  Carência: não colher antes de {data(carencia.ate)}, por causa de {carencia.produto}.
                </p>
              )}
            </Secao>

            <Secao titulo="Operações" sub={ops.length ? `${plural(abertas.length, 'em aberto', 'em aberto')}, ${plural(feitas.length, 'feita', 'feitas')} nesta safra` : undefined}>
              {ops.length ? (
                <ul className="lista">
                  {[...abertas, ...feitas].map((o) => (
                    <LinhaOperacao key={o.id} o={o} semTalhao />
                  ))}
                </ul>
              ) : (
                <Vazio titulo="Nenhuma operação nesta safra">Planeje preparo, plantio, adubação ou aplicação para acompanhar custo e andamento.</Vazio>
              )}
            </Secao>

            {ocorrencias.length > 0 && (
              <Secao titulo="Ocorrências">
                <ul className="lista">
                  {ocorrencias.map((o) => (
                    <LinhaOcorrencia key={o.id} o={o} semTalhao abrir={() => setOc(o)} />
                  ))}
                </ul>
              </Secao>
            )}
          </div>

          <div>
            <Secao titulo="Vigor por satélite" sub={vigor.length ? `Índice NDVI médio do talhão${muda ? `. ${muda[0].toUpperCase()}${muda.slice(1)} desde a passagem anterior` : ''}` : undefined}>
              {vigor.length > 1 ? (
                <div className="folha">
                  <Linha pontos={vigor.map((n) => ({ d: n.data, v: n.media }))} min={0.1} max={1} fmt={ndviTxt} rotuloData={data} />
                </div>
              ) : (
                <Vazio titulo="Sem medições suficientes" acao={<Link className="bt claro" to={`/?t=${a.id}&ver=vigor`}>Buscar no mapa</Link>}>
                  O satélite passa a cada cinco dias, quando não há nuvens.
                </Vazio>
              )}
            </Secao>

            {res && k && (
              <Secao titulo="Custo e margem" sub={res.projetado ? 'Projeção com a meta de produtividade e o orçamento, ou o que já foi gasto, se for maior.' : 'Resultado com a produção pesada na balança.'}>
                <div className="folha pilha-v">
                  <dl className="pares">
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
                      <dd className={res.margem < 0 ? 'neg' : 'pos'}>{reais(res.margem)}</dd>
                    </div>
                  </dl>
                  {custo > 0 && (
                    <div>
                      <h3>Já gasto, {reais(custo / k.areaHa)}/ha</h3>
                      <Pilha partes={partesCusto([k])} fmt={(v) => reais(v)} />
                    </div>
                  )}
                </div>
              </Secao>
            )}
            <Solo a={a} lancar={() => setAbrir('solo')} />
            <Historico a={a} />
            <Contornos a={a} />
          </div>
        </div>
      </div>

      {abrir === 'operacao' && <NovaOperacao areaIds={[a.id]} fechar={() => setAbrir(null)} />}
      {abrir === 'ocorrencia' && <NovaOcorrencia areaId={a.id} fechar={() => setAbrir(null)} />}
      {abrir === 'cultivo' && <PlanejarCultivo areaIds={[a.id]} fechar={() => setAbrir(null)} />}
      {abrir === 'solo' && <FormSolo a={a} fechar={() => setAbrir(null)} />}
      {editar && <EditarCultivo k={editar} fechar={() => setEditar(null)} />}
      {encerrar && <EncerrarCultivo k={encerrar} fechar={() => setEncerrar(null)} />}
      {oc && <VerOcorrencia o={oc} fechar={() => setOc(null)} />}
    </>
  )
}

function LinhaCultivo({ k, editar, encerrar }: { k: Cultivo; editar(): void; encerrar(): void }) {
  const { pode } = useDados(), ix = useIndice(), c = ix.cultura.get(k.culturaId)!, p = ix.progresso(k), fim = k.situacao === 'colhido' || k.situacao === 'perdido'
  return (
    <li>
      <i className="ponto" style={{ background: c.cor }} />
      <div className="cresce">
        <b>{c.nome}</b> {k.variedade}
        <div className="fraco">
          {data(k.plantioReal ?? k.plantioPrevisto)} a {data(k.colheitaFinal ?? k.colheitaPrevista)}
          {k.producaoKg > 0 ? `, ${n1(k.producaoKg / c.kgSaca / k.areaHa)} sc/ha pesadas` : `, meta de ${n1(k.metaScHa)} sc/ha`}
        </div>
        {k.situacao === 'em_campo' && (
          <div className="trilho separa">
            <i style={{ width: `${p.p * 100}%` }} />
          </div>
        )}
      </div>
      <SeloCultivo k={k} />
      {!fim && pode('planejar') && (
        <button className="bt claro p" onClick={editar}>
          Editar
        </button>
      )}
      {k.situacao === 'em_campo' && (pode('planejar') || pode('colheita')) && (
        <button className="bt claro p" onClick={encerrar}>
          Encerrar
        </button>
      )}
    </li>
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
function Solo({ a, lancar }: { a: Area; lancar(): void }) {
  const { r, pode } = useDados(), { agir } = useAgir(), l = r.solo.filter((s) => s.areaId === a.id).sort((x, y) => y.data.localeCompare(x.data)), s = l[0], antes = l[1]
  const [alvo, setAlvo] = useState('70'), [prnt, setPrnt] = useState('80'), v2 = lerNumero(alvo) || 0, pr = lerNumero(prnt) || 0
  const t = s?.vBases != null && s.ctc != null && pr > 0 ? calagem(s.vBases, v2, s.ctc, pr) : null
  return (
    <Secao
      titulo="Solo"
      sub={s && `Análise de ${dataAno(s.data)}`}
      acao={
        pode('monitorar') ? (
          <button className="bt claro" onClick={lancar}>
            <Plus size={16} />
            Lançar análise
          </button>
        ) : undefined
      }
    >
      {s ? (
        <div className="folha pilha-v">
          <ul className="lista-simples">
            {NUTRIENTES.filter(([k]) => s[k as 'ph'] != null).map(([k, nome, un]) => {
              const v = s[k as 'ph']!, v0 = antes?.[k as 'ph']
              return (
                <li key={k}>
                  <span className="cresce">{nome}</span>
                  {v0 != null && v0 !== v && <small>antes {n1(v0)}</small>}
                  <b>
                    {n1(v)} {un}
                  </b>
                </li>
              )
            })}
          </ul>
          {t != null && (
            <div className="calagem">
              <h3>Calcário pela saturação por bases</h3>
              <div className="linha quebra">
                <label>
                  Elevar para
                  <span className="com-sufixo">
                    <input className="entrada" inputMode="decimal" value={alvo} onChange={(e) => setAlvo(e.target.value)} />
                    <span>%</span>
                  </span>
                </label>
                <label>
                  PRNT do calcário
                  <span className="com-sufixo">
                    <input className="entrada" inputMode="decimal" value={prnt} onChange={(e) => setPrnt(e.target.value)} />
                    <span>%</span>
                  </span>
                </label>
              </div>
              <p>
                {t > 0 ? (
                  <>
                    <b>{n1(t)} t/ha</b>, {n1(t * a.areaHa)} t no talhão.
                  </>
                ) : (
                  'Não precisa de calcário para este alvo.'
                )}
              </p>
              <small>Referência para conversar com o agrônomo. A recomendação final depende da camada, do método e da cultura.</small>
            </div>
          )}
          {pode('operar') && (
            <div>
              <BotaoSeguro className="link fraco" confirmar="Tocar de novo para excluir" fazer={async () => { await agir('soloExcluir', { id: s.id }, 'Análise de solo', 'Análise excluída.') }}>
                Excluir esta análise
              </BotaoSeguro>
            </div>
          )}
        </div>
      ) : (
        <Vazio titulo="Nenhuma análise de solo">Lance os números do laudo para acompanhar a evolução e calcular o calcário.</Vazio>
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
      campos={[{ k: 'data', rotulo: 'Data da coleta', tipo: 'data' }, ...NUTRIENTES.map(([k, rotulo, sufixo]) => ({ k, rotulo, sufixo, tipo: 'numero' as const, meia: true, opcional: true }))]}
    />
  )
}

// ───────────── Histórico ─────────────
function Historico({ a }: { a: Area }) {
  const { r } = useDados(), ix = useIndice(), l = r.historico.filter((h) => h.areaId === a.id && h.situacao === 'colhido').sort((x, y) => x.inicio.localeCompare(y.inicio)).slice(-6)
  if (!l.length) return null
  return (
    <Secao titulo="Produtividade por safra" sub="Sacas por hectare, com o peso já descontado na classificação.">
      <div className="folha">
        <Colunas
          itens={l.map((h) => {
            const c = ix.cultura.get(h.culturaId)!, v = h.producaoKg / c.kgSaca / h.areaHa
            return { nome: `${c.nome} ${h.fim.slice(2, 4)}`, v, txt: n1(v), cor: c.cor, dica: `${c.nome}${h.variedade ? `, ${h.variedade}` : ''}\nSafra ${h.safra}: ${n1(v)} sc/ha em ${n1(h.areaHa)} ha` }
          })}
        />
      </div>
    </Secao>
  )
}

/** Cada mudança de contorno fica guardada: explica por que os hectares mudaram. */
function Contornos({ a }: { a: Area }) {
  const [aberto, setAberto] = useState(false)
  const { data: l, error } = useQuery({ queryKey: ['contornos', a.id, a.areaHa], enabled: aberto, queryFn: () => api<{ id: string; geometria: Area['geometria']; areaHa: number; em: string; usuario: string | null }[]>(`/areas/${a.id}/contornos`) })
  return (
    <Secao
      titulo="Contorno"
      sub={`${n1(a.areaHa)} ha calculados pelo desenho no mapa.`}
      acao={
        !aberto ? (
          <button className="bt claro" onClick={() => setAberto(true)}>
            Ver mudanças
          </button>
        ) : undefined
      }
    >
      {aberto &&
        (l ? (
          <ul className="lista">
            {l.map((x, i) => (
              <li key={x.id}>
                <Silhueta area={{ ...a, geometria: x.geometria }} cor={i ? 'var(--tinta-3)' : 'var(--folha)'} tam={34} />
                <div className="cresce">
                  <b>{n1(x.areaHa)} ha</b>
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
          <p className="fraco">{error ? 'Conecte à internet para ver o histórico.' : 'Carregando'}</p>
        ))}
    </Secao>
  )
}
