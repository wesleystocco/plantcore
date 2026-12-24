import { Download, Plus } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { csv, Faixa, Opcoes, Pilha, Secao, Selo, Silhueta, useDica, Vazio } from '../comp/base.tsx'
import { useCustos } from '../comp/custos.ts'
import { Formulario } from '../comp/formulario.tsx'
import { corArea, custoDireto, type Indice, useAgir, useDados, useIndice } from '../dados.tsx'
import { data, dataAno, mes, n0, n1, plural, quando, reais, reaisCurto } from '../formato.ts'
import type { Area, Cultivo, Cultura, Lancamento } from '../tipos.ts'

export default function Resultado() {
  const { r, safra, fazenda } = useDados(), ix = useIndice(), custos = useCustos(), { hash } = useLocation()
  // O aviso do mapa abre direto nas contas.
  useEffect(() => {
    if (hash !== '#contas') return
    const t = setTimeout(() => document.getElementById('contas')?.scrollIntoView({ behavior: 'smooth' }), 120)
    return () => clearTimeout(t)
  }, [hash])

  const contas = <Contas />
  if (!r.cultivos.length)
    return (
      <>
        <Faixa foto="resultado" titulo="Resultado" sub="Custo, receita e margem de cada talhão." />
        <div className="conteudo">
          <Vazio titulo="Ainda não há cultivos nesta safra" acao={<Link className="bt" to="/safra">Planejar cultivo</Link>}>
            O resultado aparece assim que um cultivo tem meta e orçamento.
          </Vazio>
          {contas}
        </div>
      </>
    )

  const res = r.cultivos.map((k) => ({ k, x: ix.resultado(k) })), soma = (f: (l: (typeof res)[number]) => number) => res.reduce((s, l) => s + f(l), 0)
  const receita = soma((l) => l.x.receita), custo = soma((l) => l.x.custo), margem = receita - custo, gasto = r.cultivos.reduce((s, k) => s + custoDireto(k), 0), projetado = res.some((l) => l.x.projetado)
  const porCultura = r.culturas.flatMap((c) => {
    const l = res.filter((x) => x.k.culturaId === c.id), ha = l.reduce((s, x) => s + x.k.areaHa, 0)
    if (!ha) return []
    const t = (f: (x: (typeof l)[number]) => number) => l.reduce((s, x) => s + f(x), 0), cu = t((x) => x.x.custo), sc = t((x) => x.x.sacas), re = t((x) => x.x.receita)
    return [{ c, ha, sc, custo: cu, receita: re, margem: re - cu, preco: ix.preco(c.id) }]
  })
  const baixar = () =>
    csv(`resultado-${safra?.nome.replace('/', '-') ?? ''}`, [
      ['Talhão', 'Cultura', 'Área (ha)', 'Sacas', 'Sacas por ha', 'Receita (R$)', 'Custo (R$)', 'Margem (R$)', 'Custo por ha (R$)', 'Margem por ha (R$)', 'Custo por saca (R$)', 'Tipo'],
      ...res.map(({ k, x }) => [ix.area.get(k.areaId)?.nome, ix.cultura.get(k.culturaId)?.nome, k.areaHa, x.sacas, x.scHa, x.receita, x.custo, x.margem, x.custoHa, x.margemHa, x.custoSaca, x.projetado ? 'Projeção' : 'Realizado']),
    ])

  return (
    <>
      <Faixa
        foto="resultado"
        titulo="Resultado"
        sub={`Safra ${safra?.nome}${fazenda && r.fazendas.length > 1 ? `, ${fazenda.nome}` : ''}. ${projetado ? 'O que ainda não foi colhido usa a meta e o orçamento.' : 'Todos os cultivos já foram encerrados.'}`}
        numeros={[
          [reaisCurto(receita), projetado ? 'receita prevista' : 'receita'],
          [reaisCurto(custo), projetado ? 'custo previsto' : 'custo'],
          [reaisCurto(margem), 'margem'],
          [<>{reais(ix.haLavoura ? margem / ix.haLavoura : 0)}<small>/ha</small></>, 'margem por hectare no ano'],
        ]}
      />
      <div className="conteudo">
        <Secao
          titulo="Margem por talhão"
          sub="Soma dos cultivos da safra, em reais por hectare."
          acao={
            <button className="bt claro" onClick={baixar}>
              <Download size={16} />
              Baixar planilha
            </button>
          }
        >
          <MargemTalhoes res={res} />
        </Secao>

        <Secao titulo="Por cultura">
          <div className="tab">
            <table className="empilha">
              <thead>
                <tr>
                  <th>Cultura</th>
                  <th className="n">Área</th>
                  <th className="n">Produtividade</th>
                  <th className="n">Preço médio</th>
                  <th className="n">Custo por hectare</th>
                  <th className="n">Custo por saca</th>
                  <th className="n">Empata com</th>
                  <th className="n">Margem por hectare</th>
                </tr>
              </thead>
              <tbody>
                {porCultura.map(({ c, ha, sc, custo, margem, preco }) => (
                  <tr key={c.id}>
                    <td>
                      <span className="linha">
                        <i className="ponto" style={{ background: c.cor }} />
                        <b>{c.nome}</b>
                      </span>
                    </td>
                    <td data-r="Área" className="n">
                      {n1(ha)} ha
                    </td>
                    <td data-r="Produtividade" className="n">
                      {n1(sc / ha)} sc/ha
                    </td>
                    <td data-r="Preço médio" className="n">
                      {preco ? `${reais(preco, 2)}/sc` : 'sem preço'}
                    </td>
                    <td data-r="Custo por hectare" className="n">
                      {reais(custo / ha)}
                    </td>
                    <td data-r="Custo por saca" className="n">
                      {sc ? reais(custo / sc, 2) : ''}
                    </td>
                    <td data-r="Empata com" className="n">
                      {preco ? `${n1(custo / preco / ha)} sc/ha` : ''}
                    </td>
                    <td data-r="Margem por hectare" className="n">
                      <b className={margem < 0 ? 'neg' : 'pos'}>{reais(margem / ha)}</b>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Secao>

        <div className="duas iguais">
          <Simulador res={res} culturas={porCultura.map((x) => x.c)} />
          <Secao titulo="Para onde foi o dinheiro" sub={`${reais(gasto)} já lançados em operações e contas da lavoura.`}>
            {gasto > 0 ? (
              <div className="folha pilha-v">
                <Pilha partes={custos(r.cultivos)} fmt={(v) => reais(v)} />
                {!!r.rateioHa && (
                  <p className="fraco">
                    Além disso, {reais(r.rateioHa, 2)} por hectare de custos gerais são divididos entre todos os cultivos.
                  </p>
                )}
              </div>
            ) : (
              <Vazio titulo="Nenhum gasto lançado">Os custos entram quando as operações são concluídas.</Vazio>
            )}
          </Secao>
        </div>
        <Orcado ks={r.cultivos} />
        {contas}
      </div>
    </>
  )
}

type Linha = { k: Cultivo; x: ReturnType<Indice['resultado']> }
function MargemTalhoes({ res }: { res: Linha[] }) {
  const ix = useIndice(), dica = useDica()
  const linhas = ix.talhoes
    .flatMap((a): { a: Area; ls: Linha[]; v: number }[] => {
      const ls = res.filter((l) => l.k.areaId === a.id)
      return ls.length ? [{ a, ls, v: ls.reduce((s, l) => s + l.x.margem, 0) / a.areaHa }] : []
    })
    .sort((x, y) => y.v - x.v)
  // Uma escala só, com o zero no mesmo lugar em todas as linhas.
  const max = Math.max(0, ...linhas.map((l) => l.v)), min = Math.min(0, ...linhas.map((l) => l.v)), faixa = max - min || 1, zero = (-min / faixa) * 100
  return (
    <ul className="lista margens">
      {linhas.map(({ a, ls, v }) => (
        <li key={a.id}>
          <Silhueta area={a} cor={corArea(a, ix)} tam={30} />
          <Link to={`/talhao/${a.id}`} className="prod-nome">
            <b>{a.nome}</b>
            <div className="fraco">{ls.map((l) => ix.cultura.get(l.k.culturaId)?.nome).join(' e ')}</div>
          </Link>
          <div className="margem-pista" {...dica(ls.map((l) => `${ix.cultura.get(l.k.culturaId)?.nome}: ${reais(l.x.margemHa)}/ha${l.x.projetado ? ' (projeção)' : ''}`).join('\n'))}>
            <i className={v < 0 ? 'ruim' : ''} style={{ left: `${v < 0 ? zero - (-v / faixa) * 100 : zero}%`, width: `${(Math.abs(v) / faixa) * 100}%` }} />
            {min < 0 && <u style={{ left: `${zero}%` }} />}
          </div>
          <div className="prod-valor">
            <b className={v < 0 ? 'neg' : ''}>{reais(v)}/ha</b>
            <div className="fraco">{reaisCurto(v * a.areaHa)}</div>
          </div>
        </li>
      ))}
    </ul>
  )
}

/** E se o preço cair ou a chuva faltar? Mexe só no que ainda não foi colhido. */
function Simulador({ res, culturas }: { res: Linha[]; culturas: Cultura[] }) {
  const ix = useIndice(), vivas = culturas.filter((c) => res.some((l) => l.k.culturaId === c.id && l.x.projetado))
  const [escolhida, setEscolhida] = useState(''), c = vivas.find((x) => x.id === escolhida) ?? vivas[0]
  const base = useMemo(() => {
    const ls = c ? res.filter((l) => l.k.culturaId === c.id && l.x.projetado) : [], ha = ls.reduce((s, l) => s + l.k.areaHa, 0)
    return { ha, custo: ls.reduce((s, l) => s + l.x.custo, 0), sc: ha ? ls.reduce((s, l) => s + l.x.sacas, 0) / ha : 0, preco: c ? ix.preco(c.id) : 0 }
  }, [c, res, ix])
  const [ajuste, setAjuste] = useState<{ id: string; preco: number; sc: number } | null>(null), atual = ajuste?.id === c?.id ? ajuste : null
  if (!c || !base.preco || !base.sc) return null
  const preco = atual?.preco ?? base.preco, sc = atual?.sc ?? base.sc, margem = base.ha * sc * preco - base.custo, antes = base.ha * base.sc * base.preco - base.custo, dif = margem - antes
  const mudar = (x: object) => setAjuste({ id: c.id, preco, sc, ...x })
  return (
    <Secao titulo="E se mudar o preço ou a produtividade?" sub={`Só o que ainda não foi colhido: ${n1(base.ha)} ha de ${c.nome.toLowerCase()}.`}>
      <div className="folha pilha-v">
        {vivas.length > 1 && <Opcoes rotulo="Cultura" valor={c.id} mudar={setEscolhida} itens={vivas.map((x) => [x.id, x.nome])} />}
        <label className="regua">
          <span>
            Preço da saca <b>{reais(preco, 2)}</b>
          </span>
          <input type="range" min={Math.round(base.preco * 0.5)} max={Math.round(base.preco * 1.5)} step="1" value={preco} onChange={(e) => mudar({ preco: +e.target.value })} />
        </label>
        <label className="regua">
          <span>
            Produtividade <b>{n1(sc)} sc/ha</b>
          </span>
          <input type="range" min={Math.round(base.sc * 0.3)} max={Math.round(base.sc * 1.4)} step="0.5" value={sc} onChange={(e) => mudar({ sc: +e.target.value })} />
        </label>
        <div aria-live="polite">
          <p className="fraco">Margem de {c.nome.toLowerCase()}</p>
          <p className={`simulado ${margem < 0 ? 'neg' : ''}`}>{reaisCurto(margem)}</p>
          <p className="fraco">
            {reais(margem / base.ha)} por hectare{Math.abs(dif) > 1 && `, ${reaisCurto(Math.abs(dif))} ${dif < 0 ? 'a menos' : 'a mais'} que no plano`}.
          </p>
        </div>
        <ul className="lista-simples">
          <li>
            <span className="cresce">Neste preço, empata com</span>
            <b>{n1(base.custo / preco / base.ha)} sc/ha</b>
          </li>
          <li>
            <span className="cresce">Nesta produtividade, empata com</span>
            <b>{reais(base.custo / (sc * base.ha), 2)}/sc</b>
          </li>
        </ul>
        {atual && (
          <div>
            <button className="bt claro p" onClick={() => setAjuste(null)}>
              Voltar ao plano
            </button>
          </div>
        )}
      </div>
    </Secao>
  )
}

function Orcado({ ks }: { ks: Cultivo[] }) {
  const { r } = useDados(), ix = useIndice(), linhas = ks.filter((k) => k.orcamentoHa && k.situacao !== 'planejado').map((k) => ({ k, gasto: custoDireto(k) / k.areaHa, orcado: k.orcamentoHa! })).sort((a, b) => b.gasto / b.orcado - a.gasto / a.orcado)
  if (!linhas.length) return null
  const max = Math.max(...linhas.map((l) => Math.max(l.gasto, l.orcado))) * 1.02
  return (
    <Secao titulo="Orçado e gasto" sub={`Reais por hectare em cada cultivo já plantado${r.rateioHa ? ', sem os custos gerais' : ''}. O traço marca o orçamento.`}>
      <ul className="lista produtividade">
        {linhas.map(({ k, gasto, orcado }) => {
          const a = ix.area.get(k.areaId), c = ix.cultura.get(k.culturaId)!, passou = gasto / orcado - 1
          return (
            <li key={k.id}>
              <Silhueta area={a} cor={c.cor} tam={30} />
              <Link to={`/talhao/${k.areaId}`} className="prod-nome">
                <b>{a?.nome}</b>
                <div className="fraco">{c.nome}</div>
              </Link>
              <div className="prod-barra" title={`Orçado: ${reais(orcado)}/ha`}>
                <i style={{ width: `${(gasto / max) * 100}%`, background: passou > 0.005 ? 'var(--terra)' : 'var(--folha)' }} />
                <u style={{ left: `${(orcado / max) * 100}%` }} />
              </div>
              <div className="prod-valor">
                <b>{reais(gasto)}</b>
                <div className="fraco">de {reais(orcado)}</div>
              </div>
              {passou > 0.005 ? <Selo tipo="ruim">passou {n0(passou * 100)} %</Selo> : <Selo tipo={k.situacao === 'colhido' || k.situacao === 'perdido' ? 'bom' : ''}>{k.situacao === 'em_campo' ? `usou ${n0((gasto / orcado) * 100)} %` : `sobrou ${n0(-passou * 100)} %`}</Selo>}
            </li>
          )
        })}
      </ul>
    </Secao>
  )
}

// ───────────── Contas ─────────────
const CATEGORIAS_CONTA = ['Insumos', 'Combustível', 'Manutenção', 'Mão de obra', 'Arrendamento', 'Energia', 'Frete', 'Seguro', 'Impostos e taxas', 'Financiamento', 'Venda de grãos', 'Outros']
function Contas() {
  const { r } = useDados(), ix = useIndice(), { agir, ocupado } = useAgir(), [ver, setVer] = useState<'pagar' | 'receber' | 'baixadas'>('pagar'), [form, setForm] = useState<{ l?: Lancamento } | null>(null), [mostrar, setMostrar] = useState(15)
  const abertas = r.lancamentos.filter((l) => !l.pagoEm), l = ver === 'baixadas' ? r.lancamentos.filter((x) => x.pagoEm).sort((a, b) => b.pagoEm!.localeCompare(a.pagoEm!)) : abertas.filter((x) => x.tipo === ver)
  const soma = (x: Lancamento[]) => x.reduce((s, y) => s + y.valor, 0)
  const baixar = () => csv('contas', [['Tipo', 'Descrição', 'Categoria', 'Valor (R$)', 'Vencimento', 'Baixa'], ...r.lancamentos.map((x) => [x.tipo === 'pagar' ? 'A pagar' : 'A receber', x.descricao, x.categoria, x.valor, x.vencimento, x.pagoEm])])
  return (
    <div id="contas" className="ancora">
      <Secao
        titulo="Contas a pagar e a receber"
        sub={abertas.length ? `Em aberto: ${reais(soma(abertas.filter((x) => x.tipo === 'pagar')))} a pagar e ${reais(soma(abertas.filter((x) => x.tipo === 'receber')))} a receber.` : undefined}
        acao={
          <div className="linha quebra">
            {r.lancamentos.length > 0 && (
              <button className="bt claro" onClick={baixar}>
                <Download size={16} />
                Baixar planilha
              </button>
            )}
            <button className="bt" onClick={() => setForm({})}>
              <Plus size={17} />
              Lançar conta
            </button>
          </div>
        }
      >
        <Caixa abertas={abertas} />
        <div className="separa separa-baixo">
          <Opcoes rotulo="Contas" valor={ver} mudar={(v) => { setVer(v); setMostrar(15) }} itens={[['pagar', 'A pagar'], ['receber', 'A receber'], ['baixadas', 'Já baixadas']]} />
        </div>
        {l.length ? (
          <>
            <ul className="lista">
              {l.slice(0, mostrar).map((x) => {
                const k = ix.cultivo.get(x.cultivoId ?? ''), vencida = !x.pagoEm && x.vencimento < ix.hoje
                return (
                  <li key={x.id}>
                    <button className="cresce" onClick={() => setForm({ l: x })}>
                      <b>{x.descricao}</b>
                      <div className="fraco">{[x.categoria, k && `${ix.area.get(k.areaId)?.nome}, ${ix.cultura.get(k.culturaId)?.nome.toLowerCase()}`, x.noCusto && !k && 'dividida entre os cultivos'].filter(Boolean).join(', ')}</div>
                    </button>
                    {x.pagoEm ? <span className="fraco">{x.tipo === 'pagar' ? 'paga' : 'recebida'} em {data(x.pagoEm)}</span> : vencida ? <Selo tipo="ruim">venceu {quando(x.vencimento)}</Selo> : <span className="fraco">vence {quando(x.vencimento)}</span>}
                    <b className={x.tipo === 'receber' ? 'pos' : ''}>{reais(x.valor, 2)}</b>
                    <button className="bt claro p" disabled={ocupado} onClick={() => agir('pagarLancamento', { id: x.id, em: x.pagoEm ? null : ix.hoje }, x.descricao, x.pagoEm ? 'Baixa desfeita.' : x.tipo === 'pagar' ? 'Conta marcada como paga hoje.' : 'Conta marcada como recebida hoje.')}>
                      {x.pagoEm ? 'Desfazer' : x.tipo === 'pagar' ? 'Paguei' : 'Recebi'}
                    </button>
                  </li>
                )
              })}
            </ul>
            {l.length > mostrar && (
              <button className="bt claro mais-itens" onClick={() => setMostrar(mostrar + 30)}>
                Mostrar mais {Math.min(30, l.length - mostrar)}
              </button>
            )}
          </>
        ) : (
          <Vazio titulo={{ pagar: 'Nada a pagar', receber: 'Nada a receber', baixadas: 'Nenhuma conta baixada' }[ver]}>{ver === 'receber' ? 'As entregas de contrato entram aqui sozinhas.' : ver === 'pagar' ? 'Compras com data de pagamento entram aqui sozinhas.' : undefined}</Vazio>
        )}
      </Secao>
      {form && <FormConta l={form.l} fechar={() => setForm(null)} />}
    </div>
  )
}

/** Quanto entra e sai por mês, com o saldo somando mês a mês. */
function Caixa({ abertas }: { abertas: Lancamento[] }) {
  const ix = useIndice(), grupos = new Map<string, { entra: number; sai: number }>()
  for (const l of abertas) {
    const k = l.vencimento < ix.hoje ? 'vencidas' : l.vencimento.slice(0, 7), g = grupos.get(k) ?? { entra: 0, sai: 0 }
    grupos.set(k, l.tipo === 'pagar' ? { ...g, sai: g.sai + l.valor } : { ...g, entra: g.entra + l.valor })
  }
  const meses = [...grupos].sort(([a], [b]) => (a === 'vencidas' ? -1 : b === 'vencidas' ? 1 : a.localeCompare(b))).slice(0, 8)
  if (meses.length < 2) return null
  let acumulado = 0
  return (
    <div className="tab">
      <table>
        <thead>
          <tr>
            <th>Vencimento</th>
            <th className="n">A receber</th>
            <th className="n">A pagar</th>
            <th className="n">Saldo somado</th>
          </tr>
        </thead>
        <tbody>
          {meses.map(([k, g]) => {
            acumulado += g.entra - g.sai
            return (
              <tr key={k}>
                <td>{k === 'vencidas' ? <Selo tipo="ruim">já vencidas</Selo> : `${mes(`${k}-15`)} ${k.slice(0, 4)}`}</td>
                <td className="n">{g.entra ? reais(g.entra) : ''}</td>
                <td className="n">{g.sai ? reais(g.sai) : ''}</td>
                <td className={`n ${acumulado < 0 ? 'neg' : 'pos'}`}>{reais(acumulado)}</td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function FormConta({ l, fechar }: { l?: Lancamento; fechar(): void }) {
  const { r } = useDados(), ix = useIndice()
  return (
    <Formulario
      acao={l ? 'lancamentoEditar' : 'lancamento'}
      titulo={l ? 'Editar conta' : 'Lançar conta'}
      sub={l?.pagoEm ? `Baixada em ${dataAno(l.pagoEm)}` : undefined}
      botao={l ? 'Salvar' : 'Lançar conta'}
      feito={l ? 'Conta salva.' : 'Conta lançada.'}
      fechar={fechar}
      inicial={l ?? { tipo: 'pagar', vencimento: ix.hoje, safraId: r.safraId, noCusto: false }}
      montar={(v) => ({ ...v, cultivoId: v.cultivoId || null, noCusto: !!v.noCusto })}
      campos={[
        { k: 'tipo', rotulo: 'Tipo', tipo: 'escolha', opcoes: [['pagar', 'A pagar'], ['receber', 'A receber']], meia: true },
        { k: 'categoria', rotulo: 'Categoria', tipo: 'escolha', opcoes: [...new Set([...CATEGORIAS_CONTA, ...(l ? [l.categoria] : [])])].map((c) => [c, c]), meia: true },
        { k: 'descricao', rotulo: 'Descrição' },
        { k: 'valor', rotulo: 'Valor', tipo: 'numero', sufixo: 'R$', meia: true },
        { k: 'vencimento', rotulo: 'Vencimento', tipo: 'data', meia: true },
        { k: 'noCusto', rotulo: 'Somar ao custo da lavoura', tipo: 'sim', dica: 'Para arrendamento, energia, seguro ou administração. Insumos, diesel e horas de máquina já entram pelas operações.', quando: (v) => v.tipo === 'pagar' },
        { k: 'cultivoId', rotulo: 'Cultivo', tipo: 'escolha', opcional: true, opcoes: r.cultivos.map((k) => [k.id, `${ix.area.get(k.areaId)?.nome}, ${ix.cultura.get(k.culturaId)?.nome.toLowerCase()}`]), dica: `Sem escolher, o valor é dividido entre ${plural(r.cultivos.length, 'cultivo', 'cultivos')} por hectare.`, quando: (v) => v.tipo === 'pagar' && !!v.noCusto },
      ]}
      perigo={l && { acao: 'lancamentoExcluir', rotulo: 'Excluir conta', confirmar: 'Tocar de novo para excluir', feito: 'Conta excluída.' }}
    />
  )
}
