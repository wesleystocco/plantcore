import { CalendarPlus, Download, Pencil, Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { diasEntre } from '../../../shared/regras.ts'
import { csv, Faixa, Pilha, Secao, Silhueta, useDica, Vazio } from '../comp/base.tsx'
import { FormSafra } from '../comp/cadastro.tsx'
import { EditarCultivo, EncerrarCultivo, PlanejarCultivo, SeloCultivo } from '../comp/cultivo.tsx'
import { Anel, FotoCartao, fotoCultura, Medida } from '../comp/vidro.tsx'
import { corArea, useDados, useIndice } from '../dados.tsx'
import { data, mes, n0, n1, plural, quando, reais } from '../formato.ts'
import type { Cultivo, Cultura } from '../tipos.ts'

export default function Safra() {
  const { r, safra, pode } = useDados(), ix = useIndice()
  const [abrir, setAbrir] = useState<'cultivo' | 'safra' | 'editar' | null>(null), [editar, setEditar] = useState<Cultivo | null>(null), [encerrar, setEncerrar] = useState<Cultivo | null>(null), [so, setSo] = useState('')
  const formularios = (
    <>
      {abrir === 'cultivo' && <PlanejarCultivo fechar={() => setAbrir(null)} />}
      {abrir === 'safra' && <FormSafra fechar={() => setAbrir(null)} />}
      {abrir === 'editar' && safra && <FormSafra s={safra} fechar={() => setAbrir(null)} />}
      {editar && <EditarCultivo k={editar} fechar={() => setEditar(null)} />}
      {encerrar && <EncerrarCultivo k={encerrar} fechar={() => setEncerrar(null)} />}
    </>
  )
  if (!safra)
    return (
      <>
        <Faixa foto="safras" titulo="Safra" sub="Um ano agrícola pode ter vários cultivos no mesmo talhão, como trigo no inverno e soja no verão." />
        <div className="conteudo">
          <Vazio
            titulo="Nenhuma safra cadastrada"
            acao={
              pode('planejar') && (
                <button className="bt" onClick={() => setAbrir('safra')}>
                  Criar safra
                </button>
              )
            }
          >
            Crie a safra para planejar cultivos, operações e custos.
          </Vazio>
        </div>
        {formularios}
      </>
    )

  const vivos = r.cultivos.filter((k) => k.situacao !== 'perdido'), campo = r.cultivos.filter((k) => k.situacao === 'em_campo'), ha = (l: Cultivo[]) => l.reduce((s, k) => s + k.areaHa, 0)
  const sacas = vivos.reduce((s, k) => s + (k.situacao === 'colhido' ? k.producaoKg / ix.cultura.get(k.culturaId)!.kgSaca : k.metaScHa * k.areaHa), 0)
  const porCultura = r.culturas.map((c) => ({ c, ks: r.cultivos.filter((k) => k.culturaId === c.id) })).filter((x) => x.ks.length)
  const ordem = r.cultivos.filter((k) => !so || k.culturaId === so).sort((a, b) => (a.plantioReal ?? a.plantioPrevisto).localeCompare(b.plantioReal ?? b.plantioPrevisto))
  const baixar = () =>
    csv(`safra-${safra.nome.replace('/', '-')}`, [
      ['Talhão', 'Cultura', 'Variedade', 'Área (ha)', 'Plantio previsto', 'Plantio', 'Colheita prevista', 'Colheita', 'Meta (sc/ha)', 'Produzido (sc)', 'Situação'],
      ...ordem.map((k) => {
        const c = ix.cultura.get(k.culturaId)!
        return [ix.area.get(k.areaId)?.nome, c.nome, k.variedade, k.areaHa, k.plantioPrevisto, k.plantioReal, k.colheitaPrevista, k.colheitaFinal, k.metaScHa, Math.round((k.producaoKg / c.kgSaca) * 100) / 100, { planejado: 'Planejado', em_campo: 'Em campo', colhido: 'Colhido', perdido: 'Perdido' }[k.situacao]]
      }),
    ])

  return (
    <>
      <Faixa
        foto="safras"
        titulo={`Safra ${safra.nome}`}
        sub={`De ${data(safra.inicio)} de ${safra.inicio.slice(0, 4)} a ${data(safra.fim)} de ${safra.fim.slice(0, 4)}.`}
        numeros={[
          [<>{n0(ha(campo))}<small>ha</small></>, 'em campo hoje'],
          [<>{n0(ha(r.cultivos.filter((k) => k.situacao === 'colhido')))}<small>ha</small></>, 'colhidos'],
          [<>{n0(sacas)}<small>sc</small></>, 'colhidas e previstas'],
          [n1(ix.haLavoura ? ha(vivos) / ix.haLavoura : 0), 'cultivos por hectare'],
        ]}
      />
      <div className="conteudo">
        {porCultura.length > 0 && (
          <div className="culturas">
            {porCultura.map(({ c, ks }) => (
              <CartaoCultura key={c.id} c={c} ks={ks} ativo={so === c.id} apagado={!!so && so !== c.id} tocar={() => setSo(so === c.id ? '' : c.id)} />
            ))}
          </div>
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
                <button className="bt claro" onClick={() => setAbrir('safra')}>
                  <CalendarPlus size={16} />
                  Nova safra
                </button>
                <button className="bt" onClick={() => setAbrir('cultivo')} disabled={!ix.talhoes.length || !r.culturas.length}>
                  <Plus size={17} />
                  Planejar cultivo
                </button>
              </div>
            ) : undefined
          }
        >
          {ix.talhoes.length ? <Ritmo so={so} /> : <Vazio titulo="Nenhum talhão no mapa" acao={<Link className="bt" to="/">Abrir o mapa</Link>}>Desenhe ou importe os talhões para planejar a safra.</Vazio>}
        </Secao>

        <div className="duas">
          <Secao
            titulo="Cultivos"
            sub={ordem.length ? `${plural(ordem.length, 'cultivo', 'cultivos')}${so ? ` de ${ix.cultura.get(so)?.nome.toLowerCase()}` : ''} nesta safra` : undefined}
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
                <table className="empilha">
                  <thead>
                    <tr>
                      <th>Talhão</th>
                      <th>Cultura</th>
                      <th>Plantio</th>
                      <th>Colheita</th>
                      <th className="n">Meta</th>
                      <th className="n">Colhido</th>
                      <th>Situação</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {ordem.map((k) => {
                      const c = ix.cultura.get(k.culturaId)!, a = ix.area.get(k.areaId)
                      return (
                        <tr key={k.id}>
                          <td>
                            <Link to={`/talhao/${k.areaId}`} className="linha">
                              <Silhueta area={a} cor={c.cor} tam={30} />
                              <span>
                                <b>{a?.nome}</b>
                                <small>{n1(k.areaHa)} ha</small>
                              </span>
                            </Link>
                          </td>
                          <td data-r="Cultura">
                            {c.nome}
                            <small>{k.variedade}</small>
                          </td>
                          <td data-r="Plantio">{data(k.plantioReal ?? k.plantioPrevisto)}</td>
                          <td data-r="Colheita">{data(k.colheitaFinal ?? k.colheitaPrevista)}</td>
                          <td data-r="Meta" className="n">
                            {n1(k.metaScHa)} sc/ha
                          </td>
                          <td data-r="Colhido" className="n">
                            {k.producaoKg > 0 ? `${n1(k.producaoKg / c.kgSaca / k.areaHa)} sc/ha` : ''}
                          </td>
                          <td data-r="Situação">
                            <SeloCultivo k={k} />
                          </td>
                          <td className="n">
                            {(k.situacao === 'planejado' || k.situacao === 'em_campo') && pode('planejar') && (
                              <button className="bt claro p" onClick={() => setEditar(k)}>
                                Editar
                              </button>
                            )}{' '}
                            {k.situacao === 'em_campo' && (pode('planejar') || pode('colheita')) && k.producaoKg > 0 && (
                              <button className="bt claro p" onClick={() => setEncerrar(k)}>
                                Encerrar
                              </button>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <Vazio titulo="Nenhum cultivo planejado">Escolha os talhões, a cultura e as datas. Se já tem uma safra feita, repita o manejo dela.</Vazio>
            )}
          </Secao>
          {porCultura.length > 0 && (
            <Secao titulo="Área por cultura" sub="Um talhão com dois cultivos no ano conta duas vezes.">
              <div className="folha pilha-v">
                <Pilha partes={porCultura.map(({ c, ks }) => ({ nome: c.nome, cor: c.cor, v: ha(ks) }))} fmt={(v) => `${n1(v)} ha`} />
                {r.veValores && (
                  <ul className="lista-simples">
                    {porCultura.map(({ c, ks }) => (
                      <li key={c.id}>
                        <span className="cresce">Orçado para {c.nome.toLowerCase()}</span>
                        <b>{reais(ks.reduce((s, k) => s + (k.orcamentoHa ?? 0) * k.areaHa, 0) / (ha(ks) || 1))}/ha</b>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </Secao>
          )}
        </div>
      </div>
      {formularios}
    </>
  )
}

/** Cultura da safra com foto, avanço e o que falta. Tocar filtra a tela inteira. */
function CartaoCultura({ c, ks, ativo, apagado, tocar }: { c: Cultura; ks: Cultivo[]; ativo: boolean; apagado: boolean; tocar(): void }) {
  const ix = useIndice(), ha = ks.reduce((s, k) => s + k.areaHa, 0), vivos = ks.filter((k) => k.situacao === 'em_campo'), plano = ks.filter((k) => k.situacao === 'planejado'), colhidos = ks.filter((k) => k.situacao === 'colhido')
  const haDe = (l: Cultivo[]) => l.reduce((s, k) => s + k.areaHa, 0) || 1
  const p = vivos.length ? vivos.reduce((s, k) => s + ix.progresso(k).p * k.areaHa, 0) / haDe(vivos) : colhidos.length && !plano.length ? 1 : 0
  const proxima = vivos.map((k) => k.colheitaPrevista).sort()[0], plantio = plano.map((k) => k.plantioPrevisto).sort()[0]
  const sc = colhidos.reduce((s, k) => s + k.producaoKg, 0) / c.kgSaca / haDe(colhidos), meta = colhidos.reduce((s, k) => s + k.metaScHa * k.areaHa, 0) / haDe(colhidos)
  return (
    <button className="cultura escuro" aria-pressed={ativo} data-apagado={apagado || undefined} onClick={tocar} aria-label={`${ativo ? 'Mostrar todas as culturas' : `Ver só ${c.nome}`}`}>
      <FotoCartao nome={fotoCultura(c.nome)} sizes="(max-width: 700px) 82vw, 440px" />
      <span className="cultura-topo">
        <b>{c.nome}</b>
        <Anel p={p} cor={c.cor} tam={62} traco={6} />
      </span>
      <span className="cultura-pe">
        <span className="numero-grande">
          {n0(ha)}
          <small>ha</small>
        </span>
        <span className="linha quebra">
          <Medida>{plural(new Set(ks.map((k) => k.areaId)).size, 'talhão', 'talhões')}</Medida>
          {proxima ? <Medida>{`colhe ${quando(proxima)}`}</Medida> : plantio ? <Medida>{`planta ${quando(plantio)}`}</Medida> : null}
          {colhidos.length > 0 && <Medida cor={sc >= meta ? '#7ddb7a' : '#f2cf3a'}>{`${n1(sc)} sc/ha, ${n0((sc / (meta || 1)) * 100)}% da meta`}</Medida>}
          {!colhidos.length && ks.length > 0 && <Medida>{`meta de ${n0(ks.reduce((s, k) => s + k.metaScHa * k.areaHa, 0) / (ha || 1))} sc/ha`}</Medida>}
        </span>
      </span>
    </button>
  )
}

/** Linha do tempo da safra: uma pista por talhão, do primeiro ao último mês. */
function Ritmo({ so }: { so: string }) {
  const { r, safra } = useDados(), ix = useIndice(), dica = useDica()
  const datas = r.cultivos.flatMap((k) => [k.plantioReal ?? k.plantioPrevisto, k.colheitaFinal ?? k.colheitaPrevista]).sort()
  const mes1 = [safra!.inicio, ...datas].sort()[0].slice(0, 7), ultimo = [safra!.fim, ...datas].sort().at(-1)!.slice(0, 7)
  const meses: string[] = []
  for (let [y, m] = mes1.split('-').map(Number); meses.length < 30; m === 12 ? (y++, (m = 1)) : m++) {
    const s = `${y}-${String(m).padStart(2, '0')}`
    meses.push(s)
    if (s >= ultimo) break
  }
  const inicio = `${meses[0]}-01`, fimMes = new Date(Date.UTC(+ultimo.slice(0, 4), +ultimo.slice(5), 1)).toISOString().slice(0, 10), total = diasEntre(inicio, fimMes)
  const pos = (d: string) => Math.max(0, Math.min(100, (diasEntre(inicio, d) / total) * 100)), hoje = pos(ix.hoje), dentro = ix.hoje >= inicio && ix.hoje <= fimMes
  return (
    <div className="folha rola">
      <div className="ritmo" style={{ minWidth: 190 + meses.length * 62 }}>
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
        {ix.talhoes.map((t) => (
          <div className="ritmo-linha" key={t.id}>
            <Link to={`/talhao/${t.id}`} className="linha">
              <Silhueta area={t} cor={corArea(t, ix)} tam={28} />
              <span className="ritmo-nome">
                {t.nome}
                <small>{n1(t.areaHa)} ha</small>
              </span>
            </Link>
            <div className="ritmo-pista">
              {(ix.ciclos.get(t.id) ?? []).map((k) => {
                const c = ix.cultura.get(k.culturaId)!, de = k.plantioReal ?? k.plantioPrevisto, ate = k.colheitaFinal ?? k.colheitaPrevista
                return (
                    <Link
                      key={k.id}
                      to={`/talhao/${t.id}`}
                      data-apagado={(so && so !== k.culturaId) || undefined}
                      className={k.situacao === 'planejado' ? 'plano' : k.situacao === 'perdido' ? 'perdido' : ''}
                      style={{ left: `${pos(de)}%`, width: `${Math.max(1, pos(ate) - pos(de))}%`, background: c.cor, '--c': c.cor } as React.CSSProperties}
                      aria-label={`${c.nome} em ${t.nome}, de ${data(de)} a ${data(ate)}`}
                      {...dica(`${c.nome}${k.variedade ? `, ${k.variedade}` : ''}\n${data(de)} a ${data(ate)}\n${k.situacao === 'colhido' ? `${n1(k.producaoKg / c.kgSaca / k.areaHa)} sc/ha colhidas` : `Meta de ${n1(k.metaScHa)} sc/ha`}`)}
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
