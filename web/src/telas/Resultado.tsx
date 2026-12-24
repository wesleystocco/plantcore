import { Download, Plus } from 'lucide-react'
import { type CSSProperties, type ReactNode, useEffect, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { somarDias } from '../../../shared/regras.ts'
import { csv, Faixa, Opcoes, Pilha, Secao, Selo, Silhueta, useDica, Vazio } from '../comp/base.tsx'
import { Comeco } from '../comp/comeco.tsx'
import { useCustos } from '../comp/custos.ts'
import { Formulario } from '../comp/formulario.tsx'
import { CartaoFoto, fotoCultura, Rosca } from '../comp/vidro.tsx'
import { corArea, custoDireto, custoOperacoes, type Indice, useAgir, useDados, useIndice } from '../dados.tsx'
import { data, dataAno, fino, mes, n0, n1, plural, quando, reais, reaisCurto } from '../formato.ts'
import type { Area, Cultivo, Cultura, Lancamento } from '../tipos.ts'

export default function Resultado() {
  const { r, safra, fazenda } = useDados(),
    ix = useIndice(),
    custos = useCustos(),
    { hash } = useLocation()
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
          <Comeco
            titulo="O resultado se monta com o que você registra"
            texto="Planeje o primeiro cultivo com meta e orçamento. A margem de cada talhão aparece na hora e fica mais exata a cada serviço, compra e venda."
            itens={[
              { titulo: 'Cultivos', foto: 'cultura-soja', texto: 'Meta de sacas e orçamento por hectare.', para: '/safra' },
              { titulo: 'Insumos', foto: 'insumo-fertilizantes', texto: 'Quanto custou o que foi para a terra.', para: '/estoque' },
              { titulo: 'Máquinas', foto: 'maquina-colheitadeira', texto: 'Hora de máquina e diesel de cada serviço.', para: '/maquinas' },
              { titulo: 'Vendas', foto: 'cultura-milho', texto: 'Contratos, entregas e preço médio.', para: '/colheita' },
            ]}
            acao={
              <Link className="bt" to="/safra">
                Planejar cultivo
              </Link>
            }
          />
          {contas}
        </div>
      </>
    )

  const res = r.cultivos.map(k => ({ k, x: ix.resultado(k) })),
    soma = (f: (l: (typeof res)[number]) => number) => res.reduce((s, l) => s + f(l), 0)
  const receita = soma(l => l.x.receita),
    custo = soma(l => l.x.custo),
    margem = receita - custo,
    gasto = r.cultivos.reduce((s, k) => s + custoDireto(k), 0),
    projetado = res.some(l => l.x.projetado)
  const partes = custos(r.cultivos),
    gerais = r.cultivos.reduce((s, k) => s + (r.rateioHa ?? 0) * k.areaHa, 0)
  const porCultura = r.culturas.flatMap(c => {
    const l = res.filter(x => x.k.culturaId === c.id),
      ha = l.reduce((s, x) => s + x.k.areaHa, 0)
    if (!ha) return []
    const t = (f: (x: (typeof l)[number]) => number) => l.reduce((s, x) => s + f(x), 0),
      cu = t(x => x.x.custo),
      sc = t(x => x.x.sacas),
      re = t(x => x.x.receita)
    return [{ c, ha, sc, custo: cu, receita: re, margem: re - cu, preco: ix.preco(c.id) }]
  })
  const ganhos = (
    <div className="ganhos">
      {porCultura.map(x => (
        <Ganho key={x.c.id} {...x} projetado={res.some(l => l.k.culturaId === x.c.id && l.x.projetado)} />
      ))}
    </div>
  )
  // Com poucos talhões, as culturas sobem para o lado do dinheiro em vez de deixar o quadro alto e vazio.
  const poucos = new Set(r.cultivos.map(k => k.areaId)).size <= 4 && porCultura.length <= 2
  const juntaContas = poucos && r.lancamentos.length <= 6 && r.cultivos.length <= 3
  const baixar = () =>
    csv(`resultado-${safra?.nome.replace('/', '-') ?? ''}`, [
      [
        'Talhão',
        'Cultura',
        'Área (ha)',
        'Sacas',
        'Sacas por ha',
        'Receita (R$)',
        'Custo (R$)',
        'Margem (R$)',
        'Custo por ha (R$)',
        'Margem por ha (R$)',
        'Custo por saca (R$)',
        'Tipo',
      ],
      ...res.map(({ k, x }) => [
        ix.area.get(k.areaId)?.nome,
        ix.cultura.get(k.culturaId)?.nome,
        k.areaHa,
        x.sacas,
        x.scHa,
        x.receita,
        x.custo,
        x.margem,
        x.custoHa,
        x.margemHa,
        x.custoSaca,
        x.projetado ? 'Projeção' : 'Realizado',
      ]),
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
          [
            <>
              {reais(ix.haLavoura ? margem / ix.haLavoura : 0)}
              <small>/ha</small>
            </>,
            'margem por hectare no ano',
          ],
        ]}
      />
      <div className="conteudo">
        <div className="duas estica">
          <Agrupa junto={poucos} depois={ganhos}>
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
          </Agrupa>
          <Secao titulo="Para onde vai o dinheiro" sub={`${reais(gasto)} já lançados em operações e contas da lavoura.`}>
            <div className="miolo encosta espalha para-onde">
              <div>
                <p className="de-cada">
                  {margem >= 0 ? (
                    <>
                      De cada R$ 100 que entram, <b>{reais(receita ? (margem / receita) * 100 : 0)}</b> ficam na fazenda.
                    </>
                  ) : (
                    <>
                      De cada R$ 100 gastos, só <b>{reais((receita / custo) * 100)}</b> voltam.
                    </>
                  )}
                </p>
                <Pilha
                  partes={[
                    { nome: 'Já gasto na lavoura', v: gasto, cor: 'var(--terra)' },
                    {
                      nome: 'Ainda previsto no orçamento',
                      v: Math.max(0, custo - gasto - gerais),
                      cor: 'color-mix(in srgb, var(--terra) 46%, var(--cartao-2))',
                    },
                    { nome: 'Custos gerais da fazenda', v: gerais, cor: 'var(--tinta-3)' },
                    { nome: 'Fica na fazenda', v: Math.max(0, margem), cor: 'var(--folha)' },
                  ]}
                  fmt={v => reaisCurto(v)}
                />
                {ix.haLavoura > 0 && (
                  <dl className="pares quatro-pares">
                    <div>
                      <dt>Cada hectare rende</dt>
                      <dd>{reais(receita / ix.haLavoura)}</dd>
                    </div>
                    <div>
                      <dt>Cada hectare custa</dt>
                      <dd>{reais(custo / ix.haLavoura)}</dd>
                    </div>
                  </dl>
                )}
              </div>
              {gasto > 0 && (
                <div className="custo-roda estreita">
                  <h3>O que já foi gasto na lavoura</h3>
                  <Rosca partes={partes} fmt={v => reais(v)} traco={30} rotulo="O que já foi gasto na lavoura">
                    <span className="rosca-meio">
                      <b>{reaisCurto(gasto)}</b>
                      <small>já gastos</small>
                    </span>
                  </Rosca>
                  <ul className="legenda">
                    {partes.map(p => (
                      <li key={p.nome}>
                        <i className="ponto" style={{ background: p.cor }} />
                        {p.nome}
                        <span>{n0((p.v / gasto) * 100)}%</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </Secao>
        </div>

        {!poucos && ganhos}

        <div className="duas iguais">
          <Simulador res={res} culturas={porCultura.map(x => x.c)} />
          <Agrupa junto={juntaContas} depois={contas}>
            <Orcado ks={r.cultivos} />
          </Agrupa>
        </div>
        {!juntaContas && contas}
      </div>
    </>
  )
}

const Agrupa = ({ junto, depois, children }: { junto: boolean; depois: ReactNode; children: ReactNode }) =>
  junto ? (
    <div className="margem-e-culturas">
      {children}
      {depois}
    </div>
  ) : (
    <>{children}</>
  )

/** Quanto a cultura deixa por hectare e a folga até o ponto em que ela só se paga. */
function Ganho({
  c,
  ha,
  sc,
  custo,
  margem,
  preco,
  projetado,
}: {
  c: Cultura
  ha: number
  sc: number
  custo: number
  margem: number
  preco: number
  projetado: boolean
}) {
  const colhe = sc / ha,
    empata = preco ? custo / preco / ha : 0,
    topo = Math.max(colhe, empata) * 1.16 || 1,
    folga = colhe - empata
  return (
    <CartaoFoto foto={fotoCultura(c.nome)} className="ganho">
      <div className="entre">
        <b>{c.nome}</b>
        <span>{fino(ha)} ha</span>
      </div>
      <div className="ganho-dados">
        <p className="numero-grande">
          {reais(margem / ha)}
          <small>/ha</small>
        </p>
        <p>{projetado ? 'de margem projetada' : 'de margem'}</p>
        {empata > 0 && (
          <>
            <div
              className="empate"
              role="img"
              aria-label={`${projetado ? 'Deve colher' : 'Colheu'} ${n1(colhe)} sacas por hectare e empata com ${n1(empata)}`}
            >
              <i style={{ width: `${(colhe / topo) * 100}%` }} className={folga < 0 ? 'ruim' : ''} />
              <u style={{ left: `${(empata / topo) * 100}%` }} />
            </div>
            <p>{folga >= 0 ? `Pode perder ${n1(folga)} sc/ha antes de dar prejuízo` : `Faltam ${n1(-folga)} sc/ha para empatar`}</p>
          </>
        )}
        <dl>
          <div>
            <dt>{projetado ? 'Deve colher' : 'Colheu'}</dt>
            <dd>{n1(colhe)} sc/ha</dd>
          </div>
          <div>
            <dt>Empata com</dt>
            <dd>{empata ? `${n1(empata)} sc/ha` : 'sem preço'}</dd>
          </div>
          <div>
            <dt>Preço médio</dt>
            <dd>{preco ? reais(preco, 2) : 'sem preço'}</dd>
          </div>
          <div>
            <dt>Custo da saca</dt>
            <dd>{sc ? reais(custo / sc, 2) : 'sem produção'}</dd>
          </div>
        </dl>
      </div>
    </CartaoFoto>
  )
}

type Linha = { k: Cultivo; x: ReturnType<Indice['resultado']> }
function MargemTalhoes({ res }: { res: Linha[] }) {
  const ix = useIndice(),
    dica = useDica()
  const linhas = ix.talhoes
    .flatMap((a): { a: Area; ls: Linha[]; v: number }[] => {
      const ls = res.filter(l => l.k.areaId === a.id)
      return ls.length ? [{ a, ls, v: ls.reduce((s, l) => s + l.x.margem, 0) / a.areaHa }] : []
    })
    .sort((x, y) => y.v - x.v)
  // Uma escala só, com o zero no mesmo lugar em todas as linhas.
  const max = Math.max(0, ...linhas.map(l => l.v)),
    min = Math.min(0, ...linhas.map(l => l.v)),
    faixa = max - min || 1,
    zero = (-min / faixa) * 100
  return (
    <ul className="lista margens">
      {linhas.map(({ a, ls, v }) => (
        <li key={a.id}>
          <Silhueta area={a} cor={corArea(a, ix)} tam={30} />
          <Link to={`/talhao/${a.id}`} className="prod-nome">
            <b>{a.nome}</b>
            <div className="fraco">{ls.map(l => ix.cultura.get(l.k.culturaId)?.nome).join(' e ')}</div>
          </Link>
          <div
            className="margem-pista"
            {...dica(
              ls
                .map(l => `${ix.cultura.get(l.k.culturaId)?.nome}: ${reais(l.x.margemHa)}/ha${l.x.projetado ? ' (projeção)' : ''}`)
                .join('\n'),
            )}
          >
            <i
              className={v < 0 ? 'ruim' : ''}
              style={{ left: `${v < 0 ? zero - (-v / faixa) * 100 : zero}%`, width: `${(Math.abs(v) / faixa) * 100}%` }}
            />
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
  const ix = useIndice(),
    vivas = culturas.filter(c => res.some(l => l.k.culturaId === c.id && l.x.projetado))
  const [escolhida, setEscolhida] = useState(''),
    c = vivas.find(x => x.id === escolhida) ?? vivas[0]
  const base = useMemo(() => {
    const ls = c ? res.filter(l => l.k.culturaId === c.id && l.x.projetado) : [],
      ha = ls.reduce((s, l) => s + l.k.areaHa, 0)
    return {
      ha,
      custo: ls.reduce((s, l) => s + l.x.custo, 0),
      sc: ha ? ls.reduce((s, l) => s + l.x.sacas, 0) / ha : 0,
      preco: c ? ix.preco(c.id) : 0,
    }
  }, [c, res, ix])
  const [ajuste, setAjuste] = useState<{ id: string; preco: number; sc: number } | null>(null),
    atual = ajuste?.id === c?.id ? ajuste : null
  if (!c || !base.preco || !base.sc) return null
  const preco = atual?.preco ?? base.preco,
    sc = atual?.sc ?? base.sc,
    margem = base.ha * sc * preco - base.custo,
    antes = base.ha * base.sc * base.preco - base.custo,
    dif = margem - antes
  const mudar = (x: object) => setAjuste({ id: c.id, preco, sc, ...x })
  return (
    <Secao
      titulo="E se mudar o preço ou a produtividade?"
      sub={`Só o que ainda não foi colhido: ${fino(base.ha)} ha de ${c.nome.toLowerCase()}.`}
    >
      <div className="folha pilha-v">
        {vivas.length > 1 && <Opcoes rotulo="Cultura" valor={c.id} mudar={setEscolhida} itens={vivas.map(x => [x.id, x.nome])} />}
        <label className="regua">
          <span>
            Preço da saca <b>{reais(preco, 2)}</b>
          </span>
          <input
            type="range"
            min={Math.round(base.preco * 0.5)}
            max={Math.round(base.preco * 1.5)}
            step="1"
            value={preco}
            onChange={e => mudar({ preco: +e.target.value })}
          />
        </label>
        <label className="regua">
          <span>
            Produtividade <b>{n1(sc)} sc/ha</b>
          </span>
          <input
            type="range"
            min={Math.round(base.sc * 0.3)}
            max={Math.round(base.sc * 1.4)}
            step="0.5"
            value={sc}
            onChange={e => mudar({ sc: +e.target.value })}
          />
        </label>
        <div aria-live="polite">
          <p className="fraco">Margem de {c.nome.toLowerCase()}</p>
          <p className={`simulado ${margem < 0 ? 'neg' : ''}`}>{reaisCurto(margem)}</p>
          <p className="fraco">
            {reais(margem / base.ha)} por hectare
            {Math.abs(dif) > 1 && `, ${reaisCurto(Math.abs(dif))} ${dif < 0 ? 'a menos' : 'a mais'} que no plano`}.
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
          <li>
            <span className="cresce">Cada R$ 1 a mais na saca vale</span>
            <b>{reaisCurto(sc * base.ha)}</b>
          </li>
          <li>
            <span className="cresce">Cada saca a mais por hectare vale</span>
            <b>{reaisCurto(preco * base.ha)}</b>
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
  const ix = useIndice(),
    [todos, setTodos] = useState(false),
    linhas = ks
      .filter(k => k.orcamentoHa && k.situacao !== 'planejado')
      .map(k => ({ k, gasto: custoOperacoes(k) / k.areaHa, orcado: k.orcamentoHa! }))
      .sort((a, b) => b.gasto / b.orcado - a.gasto / a.orcado)
  if (!linhas.length) return null
  const max = Math.max(...linhas.map(l => Math.max(l.gasto, l.orcado))) * 1.02
  return (
    <Secao titulo="Orçado e gasto" sub="Custo das operações por hectare. O traço marca o orçamento.">
      <ul className="lista produtividade">
        {(todos ? linhas : linhas.slice(0, 7)).map(({ k, gasto, orcado }) => {
          const a = ix.area.get(k.areaId),
            c = ix.cultura.get(k.culturaId)!,
            passou = gasto / orcado - 1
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
              {passou > 0.005 ? (
                <Selo tipo="ruim">passou {n0(passou * 100)} %</Selo>
              ) : (
                <Selo tipo={k.situacao === 'colhido' || k.situacao === 'perdido' ? 'bom' : ''}>
                  {k.situacao === 'em_campo' ? `usou ${n0((gasto / orcado) * 100)} %` : `sobrou ${n0(-passou * 100)} %`}
                </Selo>
              )}
            </li>
          )
        })}
      </ul>
      {!todos && linhas.length > 7 && (
        <button className="bt claro mais-itens" onClick={() => setTodos(true)}>
          Mostrar mais {linhas.length - 7}
        </button>
      )}
    </Secao>
  )
}

// ───────────── Contas ─────────────
const CATEGORIAS_CONTA = [
  'Insumos',
  'Combustível',
  'Manutenção',
  'Mão de obra',
  'Arrendamento',
  'Energia',
  'Frete',
  'Seguro',
  'Impostos e taxas',
  'Financiamento',
  'Venda de grãos',
  'Outros',
]
function Contas() {
  const { r } = useDados(),
    ix = useIndice(),
    { agir, ocupado } = useAgir(),
    [ver, setVer] = useState<'pagar' | 'receber' | 'baixadas'>('pagar'),
    [form, setForm] = useState<{ l?: Lancamento } | null>(null),
    [mostrar, setMostrar] = useState(8)
  const abertas = r.lancamentos.filter(l => !l.pagoEm),
    l =
      ver === 'baixadas'
        ? r.lancamentos.filter(x => x.pagoEm).sort((a, b) => b.pagoEm!.localeCompare(a.pagoEm!))
        : abertas.filter(x => x.tipo === ver)
  const soma = (x: Lancamento[]) => x.reduce((s, y) => s + y.valor, 0)
  const baixar = () =>
    csv('contas', [
      ['Tipo', 'Descrição', 'Categoria', 'Valor (R$)', 'Vencimento', 'Baixa'],
      ...r.lancamentos.map(x => [x.tipo === 'pagar' ? 'A pagar' : 'A receber', x.descricao, x.categoria, x.valor, x.vencimento, x.pagoEm]),
    ])
  return (
    <div id="contas" className="ancora">
      <Secao
        titulo="Contas a pagar e a receber"
        sub={
          abertas.length
            ? `Em aberto: ${reais(soma(abertas.filter(x => x.tipo === 'pagar')))} a pagar e ${reais(soma(abertas.filter(x => x.tipo === 'receber')))} a receber.`
            : undefined
        }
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
        <div className="filtro-contas">
          <Opcoes
            rotulo="Contas"
            valor={ver}
            mudar={v => {
              setVer(v)
              setMostrar(8)
            }}
            itens={[
              ['pagar', 'A pagar'],
              ['receber', 'A receber'],
              ['baixadas', 'Já baixadas'],
            ]}
          />
        </div>
        {l.length ? (
          <>
            <ul className="lista contas">
              {l.slice(0, mostrar).map(x => {
                const k = ix.cultivo.get(x.cultivoId ?? ''),
                  vencida = !x.pagoEm && x.vencimento < ix.hoje
                return (
                  <li key={x.id}>
                    <button className="cresce" onClick={() => setForm({ l: x })}>
                      <b>{x.descricao}</b>
                      <div className="fraco">
                        {[
                          x.categoria,
                          k && `${ix.area.get(k.areaId)?.nome}, ${ix.cultura.get(k.culturaId)?.nome.toLowerCase()}`,
                          x.noCusto && !k && 'dividida entre os cultivos',
                        ]
                          .filter(Boolean)
                          .join(', ')}
                      </div>
                    </button>
                    {x.pagoEm ? (
                      <span className="fraco">
                        {x.tipo === 'pagar' ? 'paga' : 'recebida'} em {data(x.pagoEm)}
                      </span>
                    ) : vencida ? (
                      <Selo tipo="ruim">venceu {quando(x.vencimento)}</Selo>
                    ) : (
                      <span className="fraco">vence {quando(x.vencimento)}</span>
                    )}
                    <b className={x.tipo === 'receber' ? 'pos' : ''}>{reais(x.valor, 2)}</b>
                    <button
                      className="bt claro p"
                      disabled={ocupado}
                      onClick={() =>
                        agir(
                          'pagarLancamento',
                          { id: x.id, em: x.pagoEm ? null : ix.hoje },
                          x.descricao,
                          x.pagoEm
                            ? 'Baixa desfeita.'
                            : x.tipo === 'pagar'
                              ? 'Conta marcada como paga hoje.'
                              : 'Conta marcada como recebida hoje.',
                        )
                      }
                    >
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
          <Vazio titulo={{ pagar: 'Nada a pagar', receber: 'Nada a receber', baixadas: 'Nenhuma conta baixada' }[ver]}>
            {ver === 'receber'
              ? 'As entregas de contrato entram aqui sozinhas.'
              : ver === 'pagar'
                ? 'Compras com data de pagamento entram aqui sozinhas.'
                : undefined}
          </Vazio>
        )}
      </Secao>
      {form && <FormConta l={form.l} fechar={() => setForm(null)} />}
    </div>
  )
}

/** No celular as colunas do caixa são estreitas: o valor vai sem o R$. */
const semMoeda = (v: number) => reaisCurto(v).replace(/R\$\s/, '')
/** Quanto entra e sai por mês, com o saldo somando mês a mês. */
function Caixa({ abertas }: { abertas: Lancamento[] }) {
  const ix = useIndice(),
    dica = useDica(),
    grupos = new Map<string, { entra: number; sai: number }>()
  for (const l of abertas) {
    const k = l.vencimento < ix.hoje ? 'vencidas' : l.vencimento.slice(0, 7),
      g = grupos.get(k) ?? { entra: 0, sai: 0 }
    grupos.set(k, l.tipo === 'pagar' ? { ...g, sai: g.sai + l.valor } : { ...g, entra: g.entra + l.valor })
  }
  if (grupos.size < 2) return null
  // Mês sem conta também aparece, senão o eixo do tempo engana.
  const comConta = [...grupos.keys()].filter(k => k !== 'vencidas').sort(),
    eixo = grupos.has('vencidas') ? ['vencidas'] : []
  for (
    let d = new Date(`${comConta[0]}-15T12:00:00Z`);
    eixo.length < 10 && d.toISOString().slice(0, 7) <= (comConta.at(-1) ?? '');
    d.setUTCMonth(d.getUTCMonth() + 1)
  )
    eixo.push(d.toISOString().slice(0, 7))
  const meses = eixo.map(k => [k, grupos.get(k) ?? { entra: 0, sai: 0 }] as const)
  // A mesma escala para cima e para baixo: a altura das colunas pode ser comparada.
  const cima = Math.max(...meses.map(([, g]) => g.entra)),
    baixo = Math.max(...meses.map(([, g]) => g.sai)),
    total = cima + baixo || 1
  const em30 = somarDias(ix.hoje, 30),
    soma = (f: (l: Lancamento) => boolean) => abertas.filter(f).reduce((s, l) => s + l.valor, 0),
    vencidas = abertas.filter(l => l.vencimento < ix.hoje)
  const recebe = soma(l => l.tipo === 'receber' && l.vencimento >= ix.hoje && l.vencimento <= em30),
    paga = soma(l => l.tipo === 'pagar' && l.vencimento >= ix.hoje && l.vencimento <= em30)
  let acumulado = 0
  return (
    <div className="caixa">
      <div>
        <div
          className="caixa-meses"
          style={{ '--cima': `${Math.max(0.12, cima / total)}fr`, '--baixo': `${Math.max(0.12, baixo / total)}fr` } as CSSProperties}
        >
          {meses.map(([k, g]) => {
            acumulado += g.entra - g.sai
            const nome = k === 'vencidas' ? 'vencidas' : mes(`${k}-15`) + (k.endsWith('-01') ? ` ${k.slice(2, 4)}` : '')
            return (
              <div
                key={k}
                {...dica(
                  `${k === 'vencidas' ? 'Já vencidas' : `${mes(`${k}-15`)} de ${k.slice(0, 4)}`}\nA receber: ${reais(g.entra)}\nA pagar: ${reais(g.sai)}\nSaldo somado: ${reais(acumulado)}`,
                )}
              >
                <span>
                  {g.entra > 0 && <em data-curto={semMoeda(g.entra)}>{reaisCurto(g.entra)}</em>}
                  <i style={{ '--p': cima ? g.entra / cima : 0 } as CSSProperties} />
                </span>
                <span>
                  <i style={{ '--p': baixo ? g.sai / baixo : 0 } as CSSProperties} />
                  {g.sai > 0 && <em data-curto={semMoeda(g.sai)}>{reaisCurto(g.sai)}</em>}
                </span>
                <b>{nome}</b>
                <small className={acumulado < 0 ? 'neg' : 'pos'} data-curto={semMoeda(acumulado)}>
                  {reaisCurto(acumulado)}
                </small>
              </div>
            )
          })}
        </div>
        <ul className="legenda legenda-linha">
          <li>
            <i className="ponto" style={{ background: 'var(--folha)' }} />
            <span>a receber</span>
          </li>
          <li>
            <i className="ponto" style={{ background: 'var(--terra)' }} />
            <span>a pagar</span>
          </li>
          <li>
            <span>Embaixo do mês, o saldo somado até ali.</span>
          </li>
        </ul>
      </div>
      <dl className="caixa-resumo">
        <div>
          <dt>A receber em 30 dias</dt>
          <dd>{reaisCurto(recebe)}</dd>
        </div>
        <div>
          <dt>A pagar em 30 dias</dt>
          <dd>{reaisCurto(paga)}</dd>
        </div>
        <div>
          <dt>{paga > recebe ? 'Falta nos próximos 30 dias' : 'Sobra nos próximos 30 dias'}</dt>
          <dd className={paga > recebe ? 'neg' : 'pos'}>{reaisCurto(Math.abs(recebe - paga))}</dd>
        </div>
        <div>
          <dt>{vencidas.length ? `${plural(vencidas.length, 'conta já vencida', 'contas já vencidas')}` : 'Já vencidas'}</dt>
          <dd className={vencidas.length ? 'neg' : ''}>
            {vencidas.length ? reaisCurto(vencidas.reduce((s, l) => s + l.valor, 0)) : 'nenhuma'}
          </dd>
        </div>
      </dl>
    </div>
  )
}

function FormConta({ l, fechar }: { l?: Lancamento; fechar(): void }) {
  const { r } = useDados(),
    ix = useIndice()
  return (
    <Formulario
      acao={l ? 'lancamentoEditar' : 'lancamento'}
      titulo={l ? 'Editar conta' : 'Lançar conta'}
      sub={l?.pagoEm ? `Baixada em ${dataAno(l.pagoEm)}` : undefined}
      botao={l ? 'Salvar' : 'Lançar conta'}
      feito={l ? 'Conta salva.' : 'Conta lançada.'}
      fechar={fechar}
      inicial={l ?? { tipo: 'pagar', vencimento: ix.hoje, safraId: r.safraId, noCusto: false }}
      montar={v => ({ ...v, cultivoId: v.cultivoId || null, noCusto: !!v.noCusto })}
      campos={[
        {
          k: 'tipo',
          rotulo: 'Tipo',
          tipo: 'escolha',
          opcoes: [
            ['pagar', 'A pagar'],
            ['receber', 'A receber'],
          ],
          meia: true,
        },
        {
          k: 'categoria',
          rotulo: 'Categoria',
          tipo: 'escolha',
          opcoes: [...new Set([...CATEGORIAS_CONTA, ...(l ? [l.categoria] : [])])].map(c => [c, c]),
          meia: true,
        },
        { k: 'descricao', rotulo: 'Descrição' },
        { k: 'valor', rotulo: 'Valor', tipo: 'numero', sufixo: 'R$', meia: true },
        { k: 'vencimento', rotulo: 'Vencimento', tipo: 'data', meia: true },
        {
          k: 'noCusto',
          rotulo: 'Somar ao custo da lavoura',
          tipo: 'sim',
          dica: 'Para arrendamento, energia, seguro ou administração. Insumos, diesel e horas de máquina já entram pelas operações.',
          quando: v => v.tipo === 'pagar',
        },
        {
          k: 'cultivoId',
          rotulo: 'Cultivo',
          tipo: 'escolha',
          opcional: true,
          opcoes: r.cultivos.map(k => [k.id, `${ix.area.get(k.areaId)?.nome}, ${ix.cultura.get(k.culturaId)?.nome.toLowerCase()}`]),
          dica: `Sem escolher, o valor é dividido entre ${plural(r.cultivos.length, 'cultivo', 'cultivos')} por hectare.`,
          quando: v => v.tipo === 'pagar' && !!v.noCusto,
        },
      ]}
      perigo={
        l && { acao: 'lancamentoExcluir', rotulo: 'Excluir conta', confirmar: 'Tocar de novo para excluir', feito: 'Conta excluída.' }
      }
    />
  )
}
