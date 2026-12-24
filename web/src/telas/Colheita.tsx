import { Download, Plus, Scale } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { classificarCarga, diasEntre } from '../../../shared/regras.ts'
import { BotaoSeguro, csv, Faixa, Secao, Selo, Silhueta, Vazio } from '../comp/base.tsx'
import { EncerrarCultivo } from '../comp/cultivo.tsx'
import { Formulario } from '../comp/formulario.tsx'
import { useAgir, useDados, useIndice } from '../dados.tsx'
import { data, dataAno, n0, n1, plural, reais, reaisCurto } from '../formato.ts'
import type { Contrato, Cultivo, Cultura, Retrato } from '../tipos.ts'

type Silo = Retrato['silos'][number]
type Abrir = { que: 'carga' } | { que: 'silo'; s?: Silo } | { que: 'contrato'; t?: Contrato } | { que: 'entrega'; t: Contrato } | { que: 'encerrar'; k: Cultivo } | null
const POR_VEZ = 25

export default function Colheita() {
  const { r, safra, pode } = useDados(), ix = useIndice(), { agir } = useAgir(), [abrir, setAbrir] = useState<Abrir>(null), [mostrar, setMostrar] = useState(POR_VEZ)
  const mexe = pode('colheita'), vende = r.veValores, kg = r.cargas.reduce((s, c) => s + c.pesoFinal, 0), colhidos = r.cultivos.filter((k) => k.producaoKg > 0)
  const guardado = r.silos.reduce((s, x) => s + x.graos.reduce((t, g) => t + g.kg, 0), 0), capacidade = r.silos.reduce((s, x) => s + x.capacidadeT * 1000, 0)
  const desconto = r.cargas.reduce((s, c) => s + c.pesoLiquido - c.pesoFinal, 0), liquido = r.cargas.reduce((s, c) => s + c.pesoLiquido, 0)
  const podePesar = mexe && r.silos.length > 0 && r.cultivos.some((k) => k.situacao === 'em_campo' || k.situacao === 'colhido')
  const baixar = () =>
    csv(`cargas-${safra?.nome.replace('/', '-') ?? ''}`, [
      ['Romaneio', 'Data', 'Talhão', 'Cultura', 'Silo', 'Placa', 'Motorista', 'Peso bruto (kg)', 'Tara (kg)', 'Peso líquido (kg)', 'Umidade (%)', 'Impureza (%)', 'Peso final (kg)'],
      ...r.cargas.map((c) => {
        const k = ix.cultivo.get(c.cultivoId)
        return [c.numero, c.data, ix.area.get(k?.areaId ?? '')?.nome, ix.cultura.get(k?.culturaId ?? '')?.nome, r.silos.find((s) => s.id === c.siloId)?.nome, c.placa, c.motorista, c.pesoBruto, c.tara, c.pesoLiquido, c.umidade, c.impureza, c.pesoFinal]
      }),
    ])

  return (
    <>
      <Faixa
        foto="colheita"
        titulo="Colheita"
        sub="Da balança ao contrato: cada carga vira produtividade do talhão, saldo do silo e receita."
        numeros={[
          [<>{n0(kg / 1000)}<small>t</small></>, 'colhidas na safra'],
          [<>{n0(guardado / 1000)}<small>t</small></>, 'guardadas nos silos'],
          [`${n1(liquido ? (desconto / liquido) * 100 : 0)} %`, 'de desconto médio'],
        ]}
      />
      <div className="conteudo">
        <Secao
          titulo="Silos"
          sub={capacidade ? `Cabem mais ${n0(Math.max(0, capacidade - guardado) / 1000)} t.` : undefined}
          acao={
            mexe && (
              <button className="bt claro" onClick={() => setAbrir({ que: 'silo' })}>
                <Plus size={16} />
                Cadastrar silo
              </button>
            )
          }
        >
          {r.silos.length ? (
            <div className="folha silos">
              {r.silos.map((s) => (
                <DesenhoSilo key={s.id} s={s} editar={mexe ? () => setAbrir({ que: 'silo', s }) : undefined} />
              ))}
            </div>
          ) : (
            <Vazio titulo="Nenhum silo cadastrado">Cadastre o silo, o armazém ou a cooperativa para onde a colheita vai.</Vazio>
          )}
        </Secao>

        <Secao
          titulo="Cargas"
          sub={r.cargas.length ? `${plural(r.cargas.length, 'carga pesada', 'cargas pesadas')} nesta safra` : undefined}
          acao={
            <div className="linha quebra">
              {r.cargas.length > 0 && (
                <button className="bt claro" onClick={baixar}>
                  <Download size={16} />
                  Baixar planilha
                </button>
              )}
              {podePesar && (
                <button className="bt" onClick={() => setAbrir({ que: 'carga' })}>
                  <Scale size={17} />
                  Pesar carga
                </button>
              )}
            </div>
          }
        >
          {r.cargas.length ? (
            <>
              <div className="tab">
                <table className="empilha">
                  <thead>
                    <tr>
                      <th>Romaneio</th>
                      <th>Talhão</th>
                      <th>Transporte</th>
                      <th>Destino</th>
                      <th className="n">Peso líquido</th>
                      <th className="n">Umidade</th>
                      <th className="n">Impureza</th>
                      <th className="n">Peso final</th>
                      {mexe && <th />}
                    </tr>
                  </thead>
                  <tbody>
                    {r.cargas.slice(0, mostrar).map((c) => {
                      const k = ix.cultivo.get(c.cultivoId), cult = ix.cultura.get(k?.culturaId ?? ''), a = ix.area.get(k?.areaId ?? '')
                      return (
                        <tr key={c.id}>
                          <td>
                            <b>{c.pendente ? 'Aguardando envio' : `Nº ${c.numero}`}</b>
                            <small>{data(c.data)}</small>
                          </td>
                          <td data-r="Talhão">
                            <span className="linha">
                              <Silhueta area={a} cor={cult?.cor ?? '#999'} tam={26} />
                              <span>
                                {a?.nome}
                                <small>{cult?.nome}</small>
                              </span>
                            </span>
                          </td>
                          <td data-r="Transporte">
                            {c.placa}
                            <small>{c.motorista}</small>
                          </td>
                          <td data-r="Destino">{r.silos.find((s) => s.id === c.siloId)?.nome}</td>
                          <td data-r="Peso líquido" className="n">
                            {n0(c.pesoLiquido)} kg
                          </td>
                          <td data-r="Umidade" className="n">
                            {n1(c.umidade)} %
                          </td>
                          <td data-r="Impureza" className="n">
                            {n1(c.impureza)} %
                          </td>
                          <td data-r="Peso final" className="n">
                            <b>{n0(c.pesoFinal)} kg</b>
                            <small>{n1(c.pesoFinal / (cult?.kgSaca ?? 60))} sc</small>
                          </td>
                          {mexe && (
                            <td className="n">
                              {!c.pendente && (
                                <BotaoSeguro className="link fraco" confirmar="Excluir?" fazer={async () => { await agir('cargaExcluir', { id: c.id }, 'Carga', `Carga nº ${c.numero} excluída.`) }}>
                                  Excluir
                                </BotaoSeguro>
                              )}
                            </td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {r.cargas.length > mostrar && (
                <button className="bt claro mais-itens" onClick={() => setMostrar(mostrar + POR_VEZ)}>
                  Mostrar mais {Math.min(POR_VEZ, r.cargas.length - mostrar)}
                </button>
              )}
            </>
          ) : (
            <Vazio titulo="Nenhuma carga pesada nesta safra">
              {r.silos.length ? 'Informe peso bruto, tara, umidade e impureza. O desconto e as sacas são calculados na hora.' : 'Cadastre primeiro um silo ou destino.'}
            </Vazio>
          )}
        </Secao>

        {colhidos.length > 0 && (
          <Secao titulo="Produtividade por talhão" sub="Sacas por hectare já pesadas. O traço marca a meta.">
            <Produtividade ks={colhidos} encerrar={(k) => setAbrir({ que: 'encerrar', k })} />
          </Secao>
        )}
        {vende && <Vendas abrir={setAbrir} />}
      </div>

      {abrir?.que === 'carga' && <FormCarga fechar={() => setAbrir(null)} />}
      {abrir?.que === 'silo' && <FormSilo s={abrir.s} fechar={() => setAbrir(null)} />}
      {abrir?.que === 'contrato' && <FormContrato t={abrir.t} fechar={() => setAbrir(null)} />}
      {abrir?.que === 'entrega' && <FormEntrega t={abrir.t} fechar={() => setAbrir(null)} />}
      {abrir?.que === 'encerrar' && <EncerrarCultivo k={abrir.k} fechar={() => setAbrir(null)} />}
    </>
  )
}

/** Silo desenhado com o nível real de cada grão. */
function DesenhoSilo({ s, editar }: { s: Silo; editar?(): void }) {
  const ix = useIndice(), cheio = s.graos.reduce((t, g) => t + g.kg, 0) / 1000, p = Math.min(1, cheio / s.capacidadeT), ALTO = 112, BASE = 164
  let y = BASE
  return (
    <figure className="silo">
      <svg viewBox="0 0 160 182" role="img" aria-label={`${s.nome}: ${n0(cheio)} de ${n0(s.capacidadeT)} toneladas`}>
        <path d="M14 52 80 14l66 38v112a66 11 0 0 1-132 0Z" fill="#e6ede5" />
        {s.graos.map((g) => {
          const h = (Math.min(g.kg / 1000, s.capacidadeT) / s.capacidadeT) * ALTO, cor = ix.cultura.get(g.culturaId)?.cor ?? '#999', base = y
          y -= h
          return (
            <g key={g.culturaId}>
              <path d={`M14 ${y}v${h}a66 11 0 0 0 132 0v${-h}Z`} fill={cor} />
              <ellipse cx="80" cy={y} rx="66" ry="11" fill={`color-mix(in srgb, ${cor} 74%, #fff)`} />
              {base !== BASE && <path d={`M14 ${base}a66 11 0 0 0 132 0`} fill="none" stroke="#fff" strokeWidth="2" />}
            </g>
          )
        })}
        <g fill="none" stroke="rgb(15 39 25 / .1)">
          {[70, 90, 110, 130, 150].map((l) => (
            <path key={l} d={`M14 ${l}a66 11 0 0 0 132 0`} />
          ))}
        </g>
        <path d="M8 53 80 10l72 43a72 12 0 0 1-144 0Z" fill="#c4d0c5" />
        <path d="M80 10v55M80 10 40 62M80 10l40 52" stroke="rgb(15 39 25 / .13)" fill="none" />
      </svg>
      <figcaption>
        <div className="linha entre">
          <b>{s.nome}</b>
          {editar && (
            <button className="link fraco" onClick={editar}>
              Editar
            </button>
          )}
        </div>
        <p>
          <span className="silo-num">{n0(p * 100)} %</span> {n0(cheio)} de {n0(s.capacidadeT)} t
        </p>
        <ul className="legenda">
          {s.graos.map((g) => {
            const c = ix.cultura.get(g.culturaId)
            return (
              <li key={g.culturaId}>
                <i className="ponto" style={{ background: c?.cor }} />
                {c?.nome}
                <span>{n0(g.kg / (c?.kgSaca ?? 60))} sc</span>
              </li>
            )
          })}
        </ul>
        {cheio > s.capacidadeT && <p className="neg">Acima da capacidade</p>}
      </figcaption>
    </figure>
  )
}

function Produtividade({ ks, encerrar }: { ks: Cultivo[]; encerrar(k: Cultivo): void }) {
  const { pode } = useDados(), ix = useIndice(), linhas = ks.map((k) => ({ k, c: ix.cultura.get(k.culturaId)!, v: k.producaoKg / ix.cultura.get(k.culturaId)!.kgSaca / k.areaHa })).sort((a, b) => a.c.nome.localeCompare(b.c.nome) || b.v - a.v)
  // Cada cultura tem a sua escala: milho e soja não se comparam em sacas.
  const max = new Map<string, number>()
  for (const { k, v } of linhas) max.set(k.culturaId, Math.max(max.get(k.culturaId) ?? 0, v, k.metaScHa))
  return (
    <ul className="lista produtividade">
      {linhas.map(({ k, c, v }) => {
        const a = ix.area.get(k.areaId), m = max.get(k.culturaId)! * 1.02
        return (
          <li key={k.id}>
            <Silhueta area={a} cor={c.cor} tam={32} />
            <Link to={`/talhao/${k.areaId}`} className="prod-nome">
              <b>{a?.nome}</b>
              <div className="fraco">{c.nome}</div>
            </Link>
            <div className="prod-barra" title={`Meta de ${n1(k.metaScHa)} sc/ha`}>
              <i style={{ width: `${(v / m) * 100}%`, background: c.cor }} />
              <u style={{ left: `${(k.metaScHa / m) * 100}%` }} />
            </div>
            <div className="prod-valor">
              <b>{n1(v)} sc/ha</b>
              <div className="fraco">meta {n1(k.metaScHa)}</div>
            </div>
            {k.situacao === 'em_campo' ? (
              pode('colheita') || pode('planejar') ? (
                <button className="bt claro p" onClick={() => encerrar(k)}>
                  Encerrar colheita
                </button>
              ) : (
                <Selo tipo="atencao">colhendo</Selo>
              )
            ) : (
              <Selo tipo="bom">encerrado em {data(k.colheitaFinal!)}</Selo>
            )}
          </li>
        )
      })}
    </ul>
  )
}

// ───────────── Venda ─────────────
function saldos(r: Retrato, c: Cultura) {
  const ks = r.cultivos.filter((k) => k.culturaId === c.id), colhido = ks.reduce((s, k) => s + k.producaoKg, 0) / c.kgSaca
  const porColher = ks.filter((k) => k.situacao === 'em_campo' || k.situacao === 'planejado').reduce((s, k) => s + Math.max(0, k.metaScHa * k.areaHa - k.producaoKg / c.kgSaca), 0)
  const vendido = r.contratos.filter((t) => t.culturaId === c.id).reduce((s, t) => s + t.sacas, 0)
  return { colhido, porColher, vendido, livre: colhido + porColher - vendido }
}
function Vendas({ abrir }: { abrir(a: Abrir): void }) {
  // Contratos são da empresa: a conta usa todas as fazendas.
  const { r, tudo } = useDados(), ix = useIndice(), { agir } = useAgir(), [aberto, setAberto] = useState<string | null>(null)
  const linhas = r.culturas.map((c) => ({ c, ...saldos(tudo, c) })).filter((x) => x.colhido || x.porColher || x.vendido)
  return (
    <>
      <Secao
        titulo="Contratos de venda"
        sub={r.contratos.length ? `${reaisCurto(r.contratos.reduce((s, t) => s + t.sacas * t.precoSc, 0))} contratados nesta safra` : undefined}
        acao={
          r.safraId ? (
            <button className="bt claro" onClick={() => abrir({ que: 'contrato' })}>
              <Plus size={16} />
              Registrar contrato
            </button>
          ) : undefined
        }
      >
        {r.contratos.length ? (
          <ul className="lista">
            {r.contratos.map((t) => {
              const c = ix.cultura.get(t.culturaId), falta = t.sacas - t.entregue, dias = diasEntre(ix.hoje, t.entregaAte)
              return (
                <li key={t.id} className="contrato">
                  <i className="ponto" style={{ background: c?.cor }} />
                  <div className="cresce">
                    <b>{t.comprador}</b>
                    <div className="fraco">
                      {n0(t.sacas)} sc de {c?.nome.toLowerCase()} a {reais(t.precoSc, 2)}
                    </div>
                    <div className="trilho separa">
                      <i style={{ width: `${(t.entregue / t.sacas) * 100}%` }} />
                    </div>
                    <div className="fraco">
                      {n0(t.entregue)} sc entregues{falta > 0.5 && `, faltam ${n0(falta)}`}
                      {t.entregas.length > 0 && (
                        <>
                          {'. '}
                          <button className="link" aria-expanded={aberto === t.id} onClick={() => setAberto(aberto === t.id ? null : t.id)}>
                            {aberto === t.id ? 'Esconder entregas' : 'Ver entregas'}
                          </button>
                        </>
                      )}
                    </div>
                    {aberto === t.id && (
                      <ul className="lista-simples separa">
                        {t.entregas.map((e) => (
                          <li key={e.id}>
                            <span className="cresce">
                              {dataAno(e.data)}, de {r.silos.find((s) => s.id === e.siloId)?.nome}
                            </span>
                            {n0(e.sacas)} sc
                            <BotaoSeguro className="link fraco" confirmar="Excluir com a conta a receber?" fazer={async () => { await agir('entregaExcluir', { id: e.id }, 'Entrega', 'Entrega excluída. As sacas voltaram ao silo.') }}>
                              Excluir
                            </BotaoSeguro>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  {falta > 0.5 ? <Selo tipo={dias < 0 ? 'ruim' : dias <= 30 ? 'atencao' : ''}>{dias < 0 ? `venceu em ${data(t.entregaAte)}` : `entregar até ${data(t.entregaAte)}`}</Selo> : <Selo tipo="bom">entregue</Selo>}
                  {falta > 0.5 && (
                    <button className="bt claro p" onClick={() => abrir({ que: 'entrega', t })}>
                      Registrar entrega
                    </button>
                  )}
                  <button className="bt claro p" onClick={() => abrir({ que: 'contrato', t })}>
                    Editar
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <Vazio titulo="Nenhum contrato nesta safra">Registre a venda antecipada ou da colheita. O preço médio dos contratos passa a valer no resultado de cada talhão.</Vazio>
        )}
      </Secao>
      {linhas.length > 0 && (
        <Secao titulo="Quanto ainda pode vender" sub="O que já foi colhido mais a meta do que está por colher, menos os contratos.">
          <div className="tab">
            <table className="empilha">
              <thead>
                <tr>
                  <th>Cultura</th>
                  <th className="n">Colhido</th>
                  <th className="n">Por colher</th>
                  <th className="n">Já vendido</th>
                  <th className="n">Livre para vender</th>
                </tr>
              </thead>
              <tbody>
                {linhas.map(({ c, colhido, porColher, vendido, livre }) => (
                  <tr key={c.id}>
                    <td>
                      <span className="linha">
                        <i className="ponto" style={{ background: c.cor }} />
                        <b>{c.nome}</b>
                      </span>
                    </td>
                    <td data-r="Colhido" className="n">
                      {n0(colhido)} sc
                    </td>
                    <td data-r="Por colher" className="n">
                      {n0(porColher)} sc
                    </td>
                    <td data-r="Já vendido" className="n">
                      {n0(vendido)} sc<small>{colhido + porColher > 0 && `${n0((vendido / (colhido + porColher)) * 100)} %`}</small>
                    </td>
                    <td data-r="Livre para vender" className="n">
                      {livre >= 0 ? (
                        <>
                          <b>{n0(livre)} sc</b>
                          <small>{c.precoRef ? `${reaisCurto(livre * c.precoRef)} a ${reais(c.precoRef, 2)}` : ''}</small>
                        </>
                      ) : (
                        <b className="neg">vendido a mais: {n0(-livre)} sc</b>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Secao>
      )}
    </>
  )
}

// ───────────── Formulários ─────────────
function FormCarga({ fechar }: { fechar(): void }) {
  const { r } = useDados(), ix = useIndice(), ultima = r.cargas[0]
  const prontos = r.cultivos.filter((k) => k.situacao === 'em_campo' || (k.situacao === 'colhido' && diasEntre(k.colheitaFinal!, ix.hoje) < 30)).sort((a, b) => a.colheitaPrevista.localeCompare(b.colheitaPrevista))
  return (
    <Formulario
      acao="carga"
      titulo="Pesar carga"
      botao="Salvar carga"
      feito={(x) => `Carga nº ${x.numero} salva: ${n0(x.final)} kg após os descontos.`}
      fechar={fechar}
      inicial={{ data: ix.hoje, cultivoId: ultima && prontos.some((k) => k.id === ultima.cultivoId) ? ultima.cultivoId : prontos.length === 1 ? prontos[0].id : '', siloId: ultima?.siloId ?? (r.silos.length === 1 ? r.silos[0].id : '') }}
      montar={(v) => ({ ...v, impureza: v.impureza ?? 0 })}
      campos={[
        { k: 'cultivoId', rotulo: 'Talhão', tipo: 'escolha', opcoes: prontos.map((k) => [k.id, `${ix.area.get(k.areaId)?.nome}, ${ix.cultura.get(k.culturaId)?.nome.toLowerCase()}`]) },
        { k: 'siloId', rotulo: 'Destino', tipo: 'escolha', opcoes: r.silos.map((s) => [s.id, s.nome]), meia: true },
        { k: 'data', rotulo: 'Data', tipo: 'data', meia: true },
        { k: 'pesoBruto', rotulo: 'Peso bruto', tipo: 'numero', sufixo: 'kg', meia: true },
        { k: 'tara', rotulo: 'Tara', tipo: 'numero', sufixo: 'kg', meia: true },
        { k: 'umidade', rotulo: 'Umidade', tipo: 'numero', sufixo: '%', meia: true },
        { k: 'impureza', rotulo: 'Impureza', tipo: 'numero', sufixo: '%', meia: true, opcional: true },
        { k: 'placa', rotulo: 'Placa', meia: true, opcional: true },
        { k: 'motorista', rotulo: 'Motorista', meia: true, opcional: true },
      ]}
      previa={(v) => <PreviaCarga v={v} />}
    />
  )
}
function PreviaCarga({ v }: { v: any }) {
  const { r } = useDados(), ix = useIndice(), k = ix.cultivo.get(v.cultivoId), c = ix.cultura.get(k?.culturaId ?? ''), s = r.silos.find((x) => x.id === v.siloId), preso = k && ix.carencia.get(k.areaId)
  const vale = c && v.pesoBruto > 0 && v.tara > 0 && v.pesoBruto > v.tara, p = vale ? classificarCarga({ pesoBruto: v.pesoBruto, tara: v.tara, umidade: v.umidade || 0, impureza: v.impureza || 0 }, c.umidadePadrao) : null
  const cabe = s ? s.capacidadeT * 1000 - s.graos.reduce((t, g) => t + g.kg, 0) : Infinity
  return (
    <>
      {preso && v.data < preso.ate && (
        <p className="recado atencao">
          {ix.area.get(k!.areaId)?.nome} está em carência até {data(preso.ate)}, por causa de {preso.produto}.
        </p>
      )}
      {v.pesoBruto > 0 && v.tara >= v.pesoBruto && <p className="recado erro">A tara precisa ser menor que o peso bruto.</p>}
      {p && c && (
        <div className="recado balanca">
          <dl className="pares">
            <div>
              <dt>Peso líquido</dt>
              <dd>{n0(p.liquido)} kg</dd>
            </div>
            <div>
              <dt>Desconto</dt>
              <dd>
                {n0(p.desconto)} kg <small>{n1((p.desconto / p.liquido) * 100)} %</small>
              </dd>
            </div>
            <div>
              <dt>Peso final</dt>
              <dd>{n0(p.final)} kg</dd>
            </div>
            <div>
              <dt>Em sacas de {n0(c.kgSaca)} kg</dt>
              <dd>{n1(p.final / c.kgSaca)}</dd>
            </div>
          </dl>
          <small>Padrão de {n1(c.umidadePadrao)} % de umidade e 1 % de impureza.</small>
        </div>
      )}
      {p && p.final > cabe && <p className="recado atencao">Esta carga passa da capacidade do {s!.nome}.</p>}
    </>
  )
}
function FormSilo({ s, fechar }: { s?: Silo; fechar(): void }) {
  return (
    <Formulario
      acao={s ? 'siloEditar' : 'silo'}
      titulo={s ? `Editar ${s.nome}` : 'Cadastrar silo'}
      sub="Silo próprio, armazém de terceiros ou cooperativa."
      botao={s ? 'Salvar' : 'Cadastrar silo'}
      feito={s ? 'Silo salvo.' : 'Silo cadastrado.'}
      fechar={fechar}
      inicial={s && { id: s.id, nome: s.nome, capacidadeT: s.capacidadeT }}
      campos={[
        { k: 'nome', rotulo: 'Nome' },
        { k: 'capacidadeT', rotulo: 'Capacidade', tipo: 'numero', sufixo: 't' },
      ]}
      perigo={s && { acao: 'siloExcluir', rotulo: 'Excluir silo', confirmar: 'Tocar de novo para excluir', feito: 'Silo excluído.' }}
    />
  )
}
function FormContrato({ t, fechar }: { t?: Contrato; fechar(): void }) {
  const { r, tudo } = useDados(), ix = useIndice()
  return (
    <Formulario
      acao={t ? 'contratoEditar' : 'contrato'}
      titulo={t ? 'Editar contrato' : 'Registrar contrato'}
      botao={t ? 'Salvar' : 'Registrar contrato'}
      feito={t ? 'Contrato salvo.' : 'Contrato registrado.'}
      fechar={fechar}
      inicial={t ? { id: t.id, comprador: t.comprador, sacas: t.sacas, precoSc: t.precoSc, entregaAte: t.entregaAte } : { safraId: r.safraId, culturaId: '' }}
      campos={[
        ...(t ? [] : [{ k: 'culturaId', rotulo: 'Cultura', tipo: 'escolha' as const, opcoes: r.culturas.map((c): [string, string] => [c.id, c.nome]) }]),
        { k: 'comprador', rotulo: 'Comprador' },
        { k: 'sacas', rotulo: 'Quantidade', tipo: 'numero', sufixo: 'sc', meia: true },
        { k: 'precoSc', rotulo: 'Preço por saca', tipo: 'numero', sufixo: 'R$', meia: true },
        { k: 'entregaAte', rotulo: 'Entregar até', tipo: 'data' },
      ]}
      previa={(v) => {
        const c = ix.cultura.get(t?.culturaId ?? v.culturaId), livre = c ? saldos(tudo, c).livre + (t?.sacas ?? 0) : 0
        return c && v.sacas > 0 ? (
          <p className={`recado ${v.sacas > livre ? 'atencao' : ''}`}>
            {v.precoSc > 0 && `Valor do contrato: ${reais(v.sacas * v.precoSc)}. `}
            {v.sacas > livre ? `Passa em ${n0(v.sacas - Math.max(0, livre))} sacas do que está livre para vender.` : `Depois dele sobram ${n0(livre - v.sacas)} sacas livres.`}
          </p>
        ) : null
      }}
      perigo={t && { acao: 'contratoExcluir', rotulo: 'Excluir contrato', confirmar: 'Tocar de novo para excluir', feito: 'Contrato excluído.' }}
    />
  )
}
function FormEntrega({ t, fechar }: { t: Contrato; fechar(): void }) {
  const { r } = useDados(), ix = useIndice(), c = ix.cultura.get(t.culturaId)!, falta = t.sacas - t.entregue
  const tem = r.silos.map((s) => ({ s, sc: (s.graos.find((g) => g.culturaId === c.id)?.kg ?? 0) / c.kgSaca })).filter((x) => x.sc >= 1)
  return (
    <Formulario
      acao="entrega"
      titulo="Registrar entrega"
      sub={`${t.comprador}, faltam ${n0(falta)} sacas`}
      botao="Registrar entrega"
      feito="Entrega registrada. O valor entrou nas contas a receber."
      fechar={fechar}
      inicial={{ contratoId: t.id, data: ix.hoje, receberEm: ix.hoje, siloId: tem.length === 1 ? tem[0].s.id : '' }}
      campos={[
        { k: 'siloId', rotulo: 'Sai de', tipo: 'escolha', opcoes: tem.map(({ s, sc }) => [s.id, `${s.nome}, ${n0(Math.floor(sc))} sc`]), dica: tem.length ? undefined : `Nenhum silo tem ${c.nome.toLowerCase()} guardado.` },
        { k: 'sacas', rotulo: 'Sacas', tipo: 'numero', sufixo: 'sc', meia: true },
        { k: 'data', rotulo: 'Data', tipo: 'data', meia: true },
        { k: 'receberEm', rotulo: 'Data para receber', tipo: 'data' },
      ]}
      previa={(v) => (v.sacas > 0 ? <p className="recado">A receber: {reais(v.sacas * t.precoSc, 2)}.</p> : null)}
    />
  )
}
