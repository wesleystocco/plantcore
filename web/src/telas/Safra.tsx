import { CalendarPlus, Download, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { diasEntre } from '../../../shared/regras.ts'
import { cobertura, repeticao, trocaBoa } from '../../../shared/rotacao.ts'
import { csv, Faixa, Secao, Selo, Silhueta, useDica, Vazio } from '../comp/base.tsx'
import { FormSafra } from '../comp/cadastro.tsx'
import { Comeco, type Entrada } from '../comp/comeco.tsx'
import { EditarCultivo, EncerrarCultivo, PlanejarCultivo, SeloCultivo } from '../comp/cultivo.tsx'
import { Anel, FotoCartao, fotoCultura, Medida } from '../comp/vidro.tsx'
import { corArea, useDados, useIndice } from '../dados.tsx'
import { data, fino, ha as txtHa, mes, n0, n1, plural, quando, reais } from '../formato.ts'
import type { Cultivo, Cultura } from '../tipos.ts'

export default function Safra() {
  const { r, safra, pode } = useDados(),
    ix = useIndice()
  const [abrir, setAbrir] = useState<'cultivo' | 'safra' | 'editar' | null>(null),
    [editar, setEditar] = useState<Cultivo | null>(null),
    [encerrar, setEncerrar] = useState<Cultivo | null>(null),
    [so, setSo] = useState(''),
    [cultura, setCultura] = useState('')
  const [tudo, setTudo] = useState(false)
  const formularios = (
    <>
      {abrir === 'cultivo' && safra && <PlanejarCultivo culturaId={cultura} fechar={() => setAbrir(null)} />}
      {abrir === 'safra' && <FormSafra fechar={() => setAbrir(null)} apos={() => cultura && setAbrir('cultivo')} />}
      {abrir === 'editar' && safra && <FormSafra s={safra} fechar={() => setAbrir(null)} />}
      {editar && <EditarCultivo k={editar} fechar={() => setEditar(null)} />}
      {encerrar && <EncerrarCultivo k={encerrar} fechar={() => setEncerrar(null)} />}
    </>
  )
  // Tocar numa cultura já leva ao plantio dela, criando antes a safra se ainda não houver.
  const mexe = pode('planejar'),
    plantar = (id: string) => {
      setCultura(id)
      setAbrir(safra ? 'cultivo' : 'safra')
    }
  const culturas: Entrada[] = [
    ...r.culturas
      .slice(0, 5)
      .map(c => ({
        titulo: c.nome,
        foto: fotoCultura(c.nome),
        texto:
          r.veValores && c.precoRef ? `Saca de ${n0(c.kgSaca)} kg, a ${reais(c.precoRef)} de referência.` : `Saca de ${n0(c.kgSaca)} kg.`,
        tocar: mexe && ix.talhoes.length ? () => plantar(c.id) : undefined,
      })),
    ...(r.culturas.length < 6
      ? [
          {
            titulo: 'Outra cultura',
            foto: 'cultura-cafe',
            texto: 'Café, feijão, arroz, hortaliças e o que mais plantar.',
            para: pode('areas') ? '/cadastros' : undefined,
          },
        ]
      : []),
  ]
  if (!safra)
    return (
      <>
        <Faixa
          foto="safras"
          titulo="Safra"
          sub="Um ano agrícola pode ter vários cultivos no mesmo talhão, como trigo no inverno e soja no verão."
        />
        <div className="conteudo">
          <Comeco
            titulo={ix.talhoes.length ? 'O que você vai plantar neste ano?' : 'Desenhe os talhões e escolha o que plantar'}
            texto="A safra junta os cultivos, os custos e a colheita do ano agrícola. Escolha uma cultura e siga para os talhões."
            itens={culturas}
            acao={
              !ix.talhoes.length ? (
                <Link className="bt" to="/">
                  Abrir o mapa
                </Link>
              ) : (
                mexe && (
                  <button
                    className="bt"
                    onClick={() => {
                      setCultura('')
                      setAbrir('safra')
                    }}
                  >
                    <CalendarPlus size={16} />
                    Criar safra
                  </button>
                )
              )
            }
          />
        </div>
        {formularios}
      </>
    )

  const vivos = r.cultivos.filter(k => k.situacao !== 'perdido'),
    campo = r.cultivos.filter(k => k.situacao === 'em_campo'),
    ha = (l: Cultivo[]) => l.reduce((s, k) => s + k.areaHa, 0)
  const sacas = vivos.reduce(
    (s, k) => s + (k.situacao === 'colhido' ? k.producaoKg / ix.cultura.get(k.culturaId)!.kgSaca : k.metaScHa * k.areaHa),
    0,
  )
  const porCultura = r.culturas.map(c => ({ c, ks: r.cultivos.filter(k => k.culturaId === c.id) })).filter(x => x.ks.length)
  const ordem = r.cultivos
    .filter(k => !so || k.culturaId === so)
    .sort((a, b) => (a.plantioReal ?? a.plantioPrevisto).localeCompare(b.plantioReal ?? b.plantioPrevisto))
  // O que está no campo vem primeiro; com muitos cultivos, os já colhidos ficam atrás de um botão.
  const atuais = ordem.filter(k => k.situacao === 'em_campo' || k.situacao === 'planejado'),
    passados = ordem.filter(k => k.situacao === 'colhido' || k.situacao === 'perdido')
  const guardados = !tudo && atuais.length > 0 && passados.length > 3,
    lista = guardados ? atuais : [...atuais, ...passados]
  const baixar = () =>
    csv(`safra-${safra.nome.replace('/', '-')}`, [
      [
        'Talhão',
        'Cultura',
        'Variedade',
        'Área (ha)',
        'Plantio previsto',
        'Plantio',
        'Colheita prevista',
        'Colheita',
        'Meta (sc/ha)',
        'Produzido (sc)',
        'Situação',
      ],
      ...ordem.map(k => {
        const c = ix.cultura.get(k.culturaId)!
        return [
          ix.area.get(k.areaId)?.nome,
          c.nome,
          k.variedade,
          k.areaHa,
          k.plantioPrevisto,
          k.plantioReal,
          k.colheitaPrevista,
          k.colheitaFinal,
          k.metaScHa,
          Math.round((k.producaoKg / c.kgSaca) * 100) / 100,
          { planejado: 'Planejado', em_campo: 'Em campo', colhido: 'Colhido', perdido: 'Perdido' }[k.situacao],
        ]
      }),
    ])

  return (
    <>
      <Faixa
        foto="safras"
        titulo={`Safra ${safra.nome}`}
        sub={`De ${data(safra.inicio)} de ${safra.inicio.slice(0, 4)} a ${data(safra.fim)} de ${safra.fim.slice(0, 4)}.`}
        numeros={[
          [
            <>
              {n0(ha(campo))}
              <small>ha</small>
            </>,
            'em campo hoje',
          ],
          [
            <>
              {n0(ha(r.cultivos.filter(k => k.situacao === 'colhido')))}
              <small>ha</small>
            </>,
            'colhidos',
          ],
          [
            <>
              {n0(sacas)}
              <small>sc</small>
            </>,
            'colhidas e previstas',
          ],
          [n1(ix.haLavoura ? ha(vivos) / ix.haLavoura : 0), 'cultivos por hectare'],
        ]}
      />
      <div className="conteudo">
        {porCultura.length > 0 && (
          <div className="culturas">
            {porCultura.map(({ c, ks }) => (
              <CartaoCultura
                key={c.id}
                c={c}
                ks={ks}
                ativo={so === c.id}
                apagado={!!so && so !== c.id}
                tocar={() => setSo(so === c.id ? '' : c.id)}
              />
            ))}
          </div>
        )}
        {!r.cultivos.length && ix.talhoes.length > 0 && (
          <Comeco
            titulo="O que você vai plantar?"
            texto="Escolha a cultura, os talhões e as datas. Se já tem uma safra feita, dá para repetir o manejo dela."
            itens={culturas}
          />
        )}
        <Secao
          titulo="Ocupação dos talhões"
          sub="Cada barra é um cultivo. Listrado é o que ainda está no plano."
          acao={
            pode('planejar') ? (
              <div className="linha quebra">
                <button className="bt claro" onClick={() => setAbrir('editar')}>
                  <Pencil size={15} />
                  Editar safra
                </button>
                <button
                  className="bt claro"
                  onClick={() => {
                    setCultura('')
                    setAbrir('safra')
                  }}
                >
                  <CalendarPlus size={16} />
                  Nova safra
                </button>
                <button
                  className="bt"
                  onClick={() => {
                    setCultura('')
                    setAbrir('cultivo')
                  }}
                  disabled={!ix.talhoes.length || !r.culturas.length}
                >
                  <Plus size={17} />
                  Planejar cultivo
                </button>
              </div>
            ) : undefined
          }
        >
          {ix.talhoes.length ? (
            <Ritmo so={so} />
          ) : (
            <Vazio
              foto="entrada"
              titulo="Nenhum talhão no mapa"
              acao={
                <Link className="bt" to="/">
                  Abrir o mapa
                </Link>
              }
            >
              Desenhe ou importe os talhões para planejar a safra.
            </Vazio>
          )}
        </Secao>

        {ix.talhoes.length > 0 && r.cultivos.length > 0 && (
          <div className="duas estica">
            <Rotacao />
            <TerraOcupada />
          </div>
        )}

        {r.cultivos.length > 0 && (
          <Secao
            titulo="Cultivos"
            sub={
              ordem.length
                ? `${plural(ordem.length, 'cultivo', 'cultivos')}${so ? ` de ${ix.cultura.get(so)?.nome.toLowerCase()}` : ''} nesta safra`
                : undefined
            }
            acao={
              ordem.length ? (
                <button className="bt claro" onClick={baixar}>
                  <Download size={16} />
                  Baixar planilha
                </button>
              ) : undefined
            }
          >
            {ordem.length ? (
              <div className="tab">
                <table className="empilha tres">
                  <thead>
                    <tr>
                      <th>Talhão</th>
                      <th>Cultura</th>
                      <th>Plantio</th>
                      <th>Colheita</th>
                      <th className="coluna-ciclo">Ciclo</th>
                      <th className="n">Meta</th>
                      <th className="n">Colhido</th>
                      {r.veValores && <th className="n">Orçado</th>}
                      <th>Situação</th>
                      {pode('planejar') && <th />}
                    </tr>
                  </thead>
                  <tbody>
                    {lista.map(k => {
                      const c = ix.cultura.get(k.culturaId)!,
                        a = ix.area.get(k.areaId),
                        g = ix.progresso(k),
                        sc = k.producaoKg / c.kgSaca / k.areaHa
                      return (
                        <tr key={k.id}>
                          <td>
                            <Link to={`/talhao/${k.areaId}`} className="linha">
                              <Silhueta area={a} cor={c.cor} tam={34} />
                              <span>
                                <b>{a?.nome}</b>
                                <small>{fino(k.areaHa)} ha</small>
                              </span>
                            </Link>
                          </td>
                          <td data-r="Cultura">
                            {c.nome}
                            <small>{k.variedade}</small>
                          </td>
                          <td data-r="Plantio">{data(k.plantioReal ?? k.plantioPrevisto)}</td>
                          <td data-r="Colheita">{data(k.colheitaFinal ?? k.colheitaPrevista)}</td>
                          <td data-r="Ciclo" className="coluna-ciclo">
                            <div className="trilho">
                              <i
                                style={{
                                  width: `${(k.situacao === 'colhido' ? 1 : k.situacao === 'em_campo' ? g.p : 0) * 100}%`,
                                  background: c.cor,
                                }}
                              />
                            </div>
                            <small>
                              {k.situacao === 'em_campo'
                                ? g.dia > g.total
                                  ? 'passou do ciclo'
                                  : `dia ${g.dia} de ${g.total}`
                                : k.situacao === 'planejado'
                                  ? plantioEm(k.plantioPrevisto, ix.hoje)
                                  : `${g.total} dias`}
                            </small>
                          </td>
                          <td data-r="Meta" className="n">
                            {n1(k.metaScHa)} sc/ha
                          </td>
                          <td data-r="Colhido" className="n">
                            {k.producaoKg > 0 && (
                              <>
                                {n1(sc)} sc/ha
                                <small>{n0((sc / (k.metaScHa || 1)) * 100)}% da meta</small>
                              </>
                            )}
                          </td>
                          {r.veValores && (
                            <td data-r="Orçado" className="n">
                              {k.orcamentoHa ? `${reais(k.orcamentoHa)}/ha` : ''}
                            </td>
                          )}
                          <td data-r="Situação">
                            <SeloCultivo k={k} />
                          </td>
                          {pode('planejar') && (
                            <td className="n">
                              {(k.situacao === 'planejado' || k.situacao === 'em_campo') && (
                                <button className="bt claro p" onClick={() => setEditar(k)}>
                                  Editar
                                </button>
                              )}{' '}
                              {k.situacao === 'em_campo' && k.producaoKg > 0 && (
                                <button className="bt claro p" onClick={() => setEncerrar(k)}>
                                  Encerrar
                                </button>
                              )}
                            </td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                {guardados && (
                  <p className="mais-linhas">
                    <button className="bt claro" onClick={() => setTudo(true)}>
                      Mostrar os {passados.length} já colhidos
                    </button>
                  </p>
                )}
              </div>
            ) : null}
          </Secao>
        )}
      </div>
      {formularios}
    </>
  )
}

/** Quando o plantio está marcado, dizendo se já passou da data. */
const plantioEm = (d: string, hoje: string) =>
  d < hoje ? `plantio atrasado ${plural(diasEntre(d, hoje), 'dia', 'dias')}` : `planta ${quando(d)}`

/** Cultura da safra com foto, avanço e o que falta. Tocar filtra a tela inteira. */
function CartaoCultura({ c, ks, ativo, apagado, tocar }: { c: Cultura; ks: Cultivo[]; ativo: boolean; apagado: boolean; tocar(): void }) {
  const ix = useIndice(),
    ha = ks.reduce((s, k) => s + k.areaHa, 0),
    vivos = ks.filter(k => k.situacao === 'em_campo'),
    plano = ks.filter(k => k.situacao === 'planejado'),
    colhidos = ks.filter(k => k.situacao === 'colhido')
  const haDe = (l: Cultivo[]) => l.reduce((s, k) => s + k.areaHa, 0) || 1
  const p = vivos.length
    ? vivos.reduce((s, k) => s + ix.progresso(k).p * k.areaHa, 0) / haDe(vivos)
    : colhidos.length && !plano.length
      ? 1
      : 0
  const proxima = vivos.map(k => k.colheitaPrevista).sort()[0],
    plantio = plano.map(k => k.plantioPrevisto).sort()[0]
  const sc = colhidos.reduce((s, k) => s + k.producaoKg, 0) / c.kgSaca / haDe(colhidos),
    meta = colhidos.reduce((s, k) => s + k.metaScHa * k.areaHa, 0) / haDe(colhidos)
  return (
    <button
      className="cultura escuro"
      aria-pressed={ativo}
      data-apagado={apagado || undefined}
      onClick={tocar}
      aria-label={`${ativo ? 'Mostrar todas as culturas' : `Ver só ${c.nome}`}`}
    >
      <FotoCartao nome={fotoCultura(c.nome)} sizes="(max-width: 700px) 82vw, 440px" />
      <span className="cultura-topo">
        <b>{c.nome}</b>
        <Anel p={p} cor={c.cor} tam={62} traco={6} />
      </span>
      <span className="cultura-pe">
        <span className="numero-grande">
          {txtHa(ha)}
          <small>ha</small>
        </span>
        <span className="linha quebra">
          <Medida>{plural(new Set(ks.map(k => k.areaId)).size, 'talhão', 'talhões')}</Medida>
          {proxima ? <Medida>{`colhe ${quando(proxima)}`}</Medida> : plantio ? <Medida>{plantioEm(plantio, ix.hoje)}</Medida> : null}
          {colhidos.length > 0 && (
            <Medida cor={sc >= meta ? '#7ddb7a' : '#f2cf3a'}>{`${n1(sc)} sc/ha, ${n0((sc / (meta || 1)) * 100)}% da meta`}</Medida>
          )}
          {!colhidos.length && ks.length > 0 && (
            <Medida>{`meta de ${n0(ks.reduce((s, k) => s + k.metaScHa * k.areaHa, 0) / (ha || 1))} sc/ha`}</Medida>
          )}
        </span>
      </span>
    </button>
  )
}

/** Linha do tempo da safra: uma pista por talhão, do primeiro ao último mês. */
function Ritmo({ so }: { so: string }) {
  const { r, safra } = useDados(),
    ix = useIndice(),
    dica = useDica()
  const datas = r.cultivos.flatMap(k => [k.plantioReal ?? k.plantioPrevisto, k.colheitaFinal ?? k.colheitaPrevista]).sort()
  const mes1 = [safra!.inicio, ...datas].sort()[0].slice(0, 7),
    ultimo = [safra!.fim, ...datas].sort().at(-1)!.slice(0, 7)
  const meses: string[] = []
  for (let [y, m] = mes1.split('-').map(Number); meses.length < 30; m === 12 ? (y++, (m = 1)) : m++) {
    const s = `${y}-${String(m).padStart(2, '0')}`
    meses.push(s)
    if (s >= ultimo) break
  }
  const inicio = `${meses[0]}-01`,
    fimMes = new Date(Date.UTC(+ultimo.slice(0, 4), +ultimo.slice(5), 1)).toISOString().slice(0, 10),
    total = diasEntre(inicio, fimMes)
  const pos = (d: string) => Math.max(0, Math.min(100, (diasEntre(inicio, d) / total) * 100)),
    hoje = pos(ix.hoje),
    dentro = ix.hoje >= inicio && ix.hoje <= fimMes
  return (
    <div className="folha rola">
      <div className="ritmo" style={{ '--largura': `${190 + meses.length * 62}px` } as React.CSSProperties}>
        <div className="ritmo-linha ritmo-topo">
          <span />
          <div className="ritmo-meses" style={{ gridTemplateColumns: `repeat(${meses.length}, 1fr)` }}>
            {meses.map((m, i) => (
              <span key={m}>
                {mes(`${m}-15`)}
                {(i === 0 || m.endsWith('-01')) && ` ${m.slice(2, 4)}`}
              </span>
            ))}
          </div>
        </div>
        {ix.talhoes.map(t => (
          <div className="ritmo-linha" key={t.id}>
            <Link to={`/talhao/${t.id}`} className="linha">
              <Silhueta area={t} cor={corArea(t, ix)} tam={28} />
              <span className="ritmo-nome">
                {t.nome}
                <small>{fino(t.areaHa)} ha</small>
              </span>
            </Link>
            <div className="ritmo-pista">
              {(ix.ciclos.get(t.id) ?? []).map(k => {
                const c = ix.cultura.get(k.culturaId)!,
                  de = k.plantioReal ?? k.plantioPrevisto,
                  ate = k.colheitaFinal ?? k.colheitaPrevista
                return (
                  <Link
                    key={k.id}
                    to={`/talhao/${t.id}`}
                    data-apagado={(so && so !== k.culturaId) || undefined}
                    className={k.situacao === 'planejado' ? 'plano' : k.situacao === 'perdido' ? 'perdido' : ''}
                    style={{ left: `${pos(de)}%`, width: `${Math.max(1, pos(ate) - pos(de))}%`, '--c': c.cor } as React.CSSProperties}
                    aria-label={`${c.nome} em ${t.nome}, de ${data(de)} a ${data(ate)}`}
                    {...dica(
                      `${c.nome}${k.variedade ? `, ${k.variedade}` : ''}\n${data(de)} a ${data(ate)}\n${k.situacao === 'colhido' ? `${n1(k.producaoKg / c.kgSaca / k.areaHa)} sc/ha colhidas` : `Meta de ${n1(k.metaScHa)} sc/ha`}`,
                    )}
                  >
                    {c.nome}
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
        {dentro && (
          <div className="ritmo-agora" aria-hidden>
            <i style={{ left: `${hoje}%` }}>
              <span>hoje</span>
            </i>
          </div>
        )}
      </div>
    </div>
  )
}

/** O que passou por cada talhão nas últimas safras. A repetição da mesma cultura aparece na leitura. */
function Rotacao() {
  const { r } = useDados(),
    ix = useIndice(),
    dica = useDica()
  const safras = [...r.safras].sort((a, b) => a.inicio.localeCompare(b.inicio)).map(s => s.nome),
    ate = safras.slice(0, safras.indexOf(r.safras.find(s => s.id === r.safraId)?.nome ?? safras.at(-1)!) + 1),
    colunas = ate.slice(-4)
  const linhas = ix.talhoes
    .map(a => {
      const l = r.historico.filter(h => h.areaId === a.id)
      return { a, l, rep: repeticao(l, ate) }
    })
    .sort((x, y) => (y.rep?.vezes ?? 0) - (x.rep?.vezes ?? 0) || x.a.nome.localeCompare(y.a.nome))
  const repetem = linhas.filter(x => (x.rep?.vezes ?? 0) > 2),
    nomes = new Map<string, number>()
  for (const x of repetem) nomes.set(x.rep!.culturaId, (nomes.get(x.rep!.culturaId) ?? 0) + x.a.areaHa)
  const [cultura] = [...nomes].sort((x, y) => y[1] - x[1])[0] ?? [],
    nome = ix.cultura.get(cultura ?? '')?.nome
  return (
    <Secao titulo="Rotação de culturas" sub="O que passou por cada talhão, na ordem do plantio.">
      <div className="tab">
        <table className="rotacao" style={{ '--safras': colunas.length } as React.CSSProperties}>
          <thead>
            <tr>
              <th>Talhão</th>
              {colunas.map(s => (
                <th key={s}>{s}</th>
              ))}
              <th>Repetição</th>
            </tr>
          </thead>
          <tbody>
            {linhas.map(({ a, l, rep }) => (
              <tr key={a.id}>
                <th scope="row">
                  <Link to={`/talhao/${a.id}`}>{a.nome}</Link>
                </th>
                {colunas.map(s => {
                  const ks = l.filter(h => h.safra === s)
                  return (
                    <td key={s}>
                      <div>
                        {ks.map(h => {
                          const c = ix.cultura.get(h.culturaId)
                          return (
                            <i
                              key={h.id}
                              style={{ '--c': c?.cor } as React.CSSProperties}
                              {...dica(
                                `${c?.nome}${h.variedade ? `, ${h.variedade}` : ''}\n${data(h.inicio)} a ${data(h.fim)}${h.producaoKg && c ? `\n${n1(h.producaoKg / c.kgSaca / h.areaHa)} sc/ha` : ''}`,
                              )}
                            >
                              {c?.nome}
                            </i>
                          )
                        })}
                        {!ks.length && <i className="nada">sem registro</i>}
                      </div>
                    </td>
                  )
                })}
                <td>
                  {rep ? (
                    <Selo
                      tipo={rep.vezes > 2 ? 'atencao' : undefined}
                    >{`${ix.cultura.get(rep.culturaId)?.nome.toLowerCase()} há ${rep.vezes} safras`}</Selo>
                  ) : l.length > 1 ? (
                    <Selo tipo="bom">rodou</Selo>
                  ) : l.length ? (
                    <Selo>primeiro registro</Selo>
                  ) : null}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {nome && (
        <p className="nota-pe">
          {txtHa(nomes.get(cultura!)!)} ha recebem {nome.toLowerCase()} pela terceira safra seguida ou mais. Encaixar {trocaBoa(nome)} ajuda
          a cortar doenças e pragas que passam de um ano para o outro na palha.
        </p>
      )}
    </Secao>
  )
}

/** Quanto da safra cada talhão passa com lavoura, e a maior janela sem nada plantado. */
function TerraOcupada() {
  const { safra } = useDados(),
    ix = useIndice(),
    dica = useDica()
  const linhas = ix.talhoes
    .map(a => ({
      a,
      ...cobertura(
        (ix.ciclos.get(a.id) ?? [])
          .filter(k => k.situacao !== 'perdido')
          .map(k => ({ inicio: k.plantioReal ?? k.plantioPrevisto, fim: k.colheitaFinal ?? k.colheitaPrevista })),
        safra!.inicio,
        safra!.fim,
      ),
    }))
    .sort((x, y) => x.p - y.p)
  const ha = linhas.reduce((s, l) => s + l.a.areaHa, 0) || 1,
    media = linhas.reduce((s, l) => s + l.p * l.a.areaHa, 0) / ha,
    abertas = linhas.filter(l => l.parada.dias > 120)
  return (
    <Secao titulo="Terra com lavoura" sub="Parte da safra em que o talhão está plantado.">
      <div className="miolo ocupada">
        <p className="numero-grande">
          {n0(media * 100)}
          <small>% da safra, na média da fazenda</small>
        </p>
        <ul>
          {linhas.map(l => (
            <li
              key={l.a.id}
              {...dica(
                `${l.a.nome}\n${l.dias} dias com lavoura\nMaior janela sem lavoura: ${l.parada.dias} dias, de ${data(l.parada.de)} a ${data(l.parada.ate)}`,
              )}
            >
              <span>{l.a.nome}</span>
              <div className="trilho">
                <i style={{ width: `${l.p * 100}%`, background: corArea(l.a, ix) }} />
              </div>
              <b>{n0(l.p * 100)}%</b>
            </li>
          ))}
        </ul>
        {abertas.length > 0 && (
          <p className="fraco">
            {plural(abertas.length, 'talhão tem', 'talhões têm')} mais de quatro meses seguidos sem lavoura. Aveia, nabo ou outra planta de
            cobertura protege o solo nessa janela.
          </p>
        )}
      </div>
    </Secao>
  )
}
