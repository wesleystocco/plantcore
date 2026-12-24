import { ArrowDownLeft, ArrowUpRight, Check, Download, FileUp, PackagePlus, Plus, Scale, Share2, TriangleAlert } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { Link } from 'react-router'
import { CATEGORIAS, UNIDADES } from '../../../shared/nomes.ts'
import { diasEntre, somarDias } from '../../../shared/regras.ts'
import { Colunas, csv, Faixa, Gaveta, Secao, Selo, Silhueta, useAbrirPorLink, useDica, Vazio } from '../comp/base.tsx'
import { Comeco } from '../comp/comeco.tsx'
import { Formulario } from '../comp/formulario.tsx'
import { Anel, FotoCartao, fotoInsumo, Medida } from '../comp/vidro.tsx'
import { corArea, useDados, useIndice } from '../dados.tsx'
import { data, dataAno, n0, n1, plural, qtd, quando, reais, reaisCurto } from '../formato.ts'
import type { Lote, Produto } from '../tipos.ts'

const LerNota = lazy(() => import('../comp/nota.tsx'))
type Abrir =
  | {
      que: 'produto' | 'entrada' | 'ver' | 'editar'
      p?: Produto
      /** Recém-cadastrado, ainda chegando do servidor. */ id?: string
      categoria?: (typeof CATEGORIAS)[number]
    }
  | { que: 'ajuste'; p: Produto; lote: Lote | null }
  | { que: 'nota' }
  | null
const MOTIVOS: Record<string, string> = { entrada: 'Entrada', aplicacao: 'Aplicação', ajuste: 'Ajuste' }
/** Os cartões do topo juntam as categorias que o produtor pensa como uma coisa só. */
const GRUPOS = [
  { nome: 'Sementes', foto: 'insumo-sementes', cats: ['Sementes'] },
  { nome: 'Fertilizantes', foto: 'insumo-fertilizantes', cats: ['Fertilizantes'] },
  { nome: 'Defensivos', foto: 'insumo-defensivos', cats: ['Herbicidas', 'Fungicidas', 'Inseticidas', 'Adjuvantes'] },
  { nome: 'Corretivos e outros', foto: 'insumo-corretivos', cats: ['Corretivos', 'Outros'] },
]

/** Conta nova: cada foto abre o cadastro já na categoria certa. */
const COMECO: [string, string, (typeof CATEGORIAS)[number], string][] = [
  ['Sementes', 'insumo-sementes', 'Sementes', 'Variedade, lote e validade.'],
  ['Fertilizantes', 'insumo-fertilizantes', 'Fertilizantes', 'Fórmula, dose e saldo em quilos.'],
  ['Defensivos', 'insumo-defensivos', 'Herbicidas', 'Carência e vencimento sempre à vista.'],
  ['Corretivos', 'insumo-corretivos', 'Corretivos', 'Calcário e gesso por tonelada.'],
  ['Outros', 'insumo-outros', 'Outros', 'Inoculante, óleo e o que mais usar.'],
]
const UNIDADE_USUAL: Record<string, string> = { Sementes: 'kg', Fertilizantes: 'kg', Corretivos: 't' }

function Validade({ v }: { v: string | null }) {
  const ix = useIndice()
  if (!v) return <span className="fraco">sem validade</span>
  const d = diasEntre(ix.hoje, v)
  return d < 0 ? <Selo tipo="ruim">venceu em {data(v)}</Selo> : d <= 60 ? <Selo tipo="atencao">vence {quando(v)}</Selo> : <>{dataAno(v)}</>
}

export default function Estoque() {
  const { r, pode, avisar } = useDados(),
    ix = useIndice()
  const [abrir, setAbrir] = useState<Abrir>(null),
    [categoria, setCategoria] = useState(''),
    [busca, setBusca] = useState(''),
    [grupo, setGrupo] = useState('')
  useAbrirPorLink('p', id => ix.produto.has(id) && setAbrir({ que: 'ver', p: ix.produto.get(id) }))
  const doGrupo = GRUPOS.find(g => g.nome === grupo)?.cats
  const mexe = pode('estoque'),
    necessidade = new Map(ix.necessidade.map(n => [n.produtoId, n]))
  // Cobre o que está planejado e ainda deixa o mínimo na prateleira.
  const comprar = r.produtos
    .map(p => ({ p, n: necessidade.get(p.id), falta: Math.max(0, (necessidade.get(p.id)?.necessario ?? 0) + p.estoqueMinimo - p.saldo) }))
    .filter(x => x.falta > 0.005)
    .sort((a, b) => (a.n?.faltaEm ?? '9999').localeCompare(b.n?.faltaEm ?? '9999'))
  const vencendo = r.lotes.filter(l => l.saldo > 0 && l.validade && diasEntre(ix.hoje, l.validade) <= 60)
  const valor = r.lotes.reduce((s, l) => s + l.saldo * (l.custoUnit ?? 0), 0),
    alvo = busca.trim().toLowerCase()
  const lista = r.produtos.filter(
    p =>
      (!doGrupo || doGrupo.includes(p.categoria)) &&
      (!categoria || p.categoria === categoria) &&
      (!alvo || `${p.nome} ${p.principioAtivo ?? ''}`.toLowerCase().includes(alvo)),
  )
  const validade = new Map<string, string>()
  for (const l of r.lotes)
    if (l.saldo > 0 && l.validade && l.validade < (validade.get(l.produtoId) ?? '9999')) validade.set(l.produtoId, l.validade)

  // Os usos previstos consomem o estoque em ordem de data: quem vem primeiro leva.
  const resta = new Map(r.produtos.map(p => [p.id, p.saldo]))
  const usos = ix.abertas
    .filter(o => o.insumos.length)
    .sort((a, b) => a.dataPrevista.localeCompare(b.dataPrevista))
    .map(o => {
      const faltas: { p: Produto; falta: number }[] = []
      let valor = 0
      for (const i of o.insumos) {
        const usa = i.doseHa * o.areaPrevistaHa,
          tem = resta.get(i.produtoId) ?? 0,
          p = ix.produto.get(i.produtoId)
        resta.set(i.produtoId, tem - usa)
        valor += usa * (p?.custoMedio ?? 0)
        if (p && tem < usa - 0.005) faltas.push({ p, falta: usa - Math.max(0, tem) })
      }
      return { o, faltas, valor }
    })
  // As cinco próximas e, se todas têm insumo, a primeira que vai ficar sem.
  const cinco = usos.slice(0, 5),
    proximos = [...cinco, ...(cinco.some(u => u.faltas.length) ? usos.slice(5, 6) : usos.filter(u => u.faltas.length).slice(0, 1))]
  const semanas = Array.from({ length: 8 }, (_, i) => {
    const de = somarDias(ix.hoje, i * 7),
      ate = somarDias(de, 6),
      l = usos.filter(({ o }) => (i === 0 ? o.dataPrevista <= ate : o.dataPrevista >= de && o.dataPrevista <= ate))
    return { de, ate, n: l.length, v: r.veValores ? l.reduce((s, x) => s + x.valor, 0) : l.reduce((s, x) => s + x.o.areaPrevistaHa, 0) }
  })

  const compartilhar = async () => {
    const texto = [
      `Lista de compra, ${r.org.nome}`,
      ...comprar.map(({ p, n, falta }) => `${p.nome}: ${qtd(falta, p.unidade)}${n?.faltaEm ? `, até ${data(n.faltaEm)}` : ''}`),
    ].join('\n')
    try {
      if (navigator.share) await navigator.share({ title: 'Lista de compra', text: texto })
      else {
        await navigator.clipboard.writeText(texto)
        avisar('Lista copiada. Cole no WhatsApp ou no e-mail.')
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') avisar('Este navegador não deixou compartilhar. Use a planilha.')
    }
  }
  const baixarCompra = () =>
    csv('lista-de-compra', [
      [
        'Produto',
        'Unidade',
        'Vai usar',
        'Estoque mínimo',
        'Em estoque',
        'Comprar',
        'Falta em',
        ...(r.veValores ? ['Último custo (R$)', 'Estimativa (R$)'] : []),
      ],
      ...comprar.map(({ p, n, falta }) => [
        p.nome,
        p.unidade,
        n?.necessario ?? 0,
        p.estoqueMinimo,
        p.saldo,
        Math.round(falta * 100) / 100,
        n?.faltaEm,
        ...(r.veValores ? [p.custoMedio, Math.round(falta * (p.custoMedio ?? 0) * 100) / 100] : []),
      ]),
    ])
  const baixarEstoque = () =>
    csv('estoque', [
      [
        'Produto',
        'Categoria',
        'Princípio ativo',
        'Lote',
        'Validade',
        'Local',
        'Fornecedor',
        'Nota',
        'Saldo',
        'Unidade',
        ...(r.veValores ? ['Custo unitário (R$)'] : []),
      ],
      ...r.lotes.map(l => {
        const p = ix.produto.get(l.produtoId)
        return [
          p?.nome,
          p?.categoria,
          p?.principioAtivo,
          l.codigo,
          l.validade,
          l.local,
          l.fornecedor,
          l.nota,
          l.saldo,
          p?.unidade,
          ...(r.veValores ? [l.custoUnit] : []),
        ]
      }),
    ])

  return (
    <>
      <Faixa
        foto="estoque"
        titulo="Estoque"
        sub="Sementes, fertilizantes e defensivos por lote, com o que as próximas operações vão consumir."
        numeros={[
          ...(r.veValores ? [[reaisCurto(valor), 'em produtos'] as [string, string]] : []),
          [n0(comprar.length), comprar.length === 1 ? 'produto para comprar' : 'produtos para comprar'],
          [n0(vencendo.length), vencendo.length === 1 ? 'lote vence em 60 dias' : 'lotes vencem em 60 dias'],
        ]}
      />
      <div className="conteudo">
        {r.produtos.length > 0 && (
          <div className="culturas">
            {GRUPOS.filter(g => r.produtos.some(p => g.cats.includes(p.categoria))).map(g => (
              <CartaoGrupo
                key={g.nome}
                g={g}
                comprar={comprar.filter(x => g.cats.includes(x.p.categoria)).length}
                vencendo={vencendo.filter(l => g.cats.includes(ix.produto.get(l.produtoId)?.categoria ?? '')).length}
                ativo={grupo === g.nome}
                apagado={!!grupo && grupo !== g.nome}
                tocar={() => {
                  setGrupo(grupo === g.nome ? '' : g.nome)
                  setCategoria('')
                }}
              />
            ))}
          </div>
        )}
        {comprar.length > 0 && (
          <Secao
            titulo="Precisa comprar"
            sub="Soma as operações em aberto de todas as fazendas e mantém o estoque mínimo."
            acao={
              <div className="linha quebra">
                <button className="bt claro" onClick={baixarCompra}>
                  <Download size={16} />
                  Baixar planilha
                </button>
                <button className="bt" onClick={compartilhar}>
                  <Share2 size={16} />
                  Enviar lista
                </button>
              </div>
            }
          >
            <div className="tab">
              <table className="empilha tres">
                <thead>
                  <tr>
                    <th>Produto</th>
                    <th className="n">Vai usar</th>
                    <th className="n">Em estoque</th>
                    <th className="n">Comprar</th>
                    <th>Acaba em</th>
                    {r.veValores && <th className="n">Estimativa</th>}
                    {mexe && <th />}
                  </tr>
                </thead>
                <tbody>
                  {comprar.map(({ p, n, falta }) => (
                    <tr key={p.id}>
                      <td>
                        <button onClick={() => setAbrir({ que: 'ver', p })}>
                          <b>{p.nome}</b>
                          <small>{p.categoria}</small>
                        </button>
                      </td>
                      <td data-r="Vai usar" className="n">
                        {n ? qtd(n.necessario, p.unidade) : 'nada previsto'}
                      </td>
                      <td data-r="Em estoque" className="n">
                        {qtd(p.saldo, p.unidade)}
                      </td>
                      <td data-r="Comprar" className="n no-alto">
                        <b>{qtd(falta, p.unidade)}</b>
                      </td>
                      <td data-r="Acaba em">
                        {n?.faltaEm ? (
                          n.faltaEm < ix.hoje ? (
                            <Selo tipo="ruim">já falta</Selo>
                          ) : (
                            <Selo tipo={diasEntre(ix.hoje, n.faltaEm) <= 14 ? 'ruim' : 'atencao'}>{data(n.faltaEm)}</Selo>
                          )
                        ) : (
                          'abaixo do mínimo'
                        )}
                      </td>
                      {r.veValores && (
                        <td data-r="Estimativa" className="n">
                          {p.custoMedio ? reais(falta * p.custoMedio) : ''}
                        </td>
                      )}
                      {mexe && (
                        <td className="n">
                          <button className="bt claro p" onClick={() => setAbrir({ que: 'entrada', p })}>
                            Dar entrada
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Secao>
        )}

        {usos.length > 0 && (
          <div className="duas estica">
            <Secao titulo="Dá para fazer?" sub="As próximas aplicações, na ordem em que vão usar o estoque.">
              <ul className="lista">
                {proximos.map(({ o, faltas }) => {
                  const a = ix.area.get(o.areaId)
                  return (
                    <li key={o.id}>
                      {a && <Silhueta area={a} cor={corArea(a, ix)} tam={30} />}
                      <div className="cresce">
                        <Link to={`/talhao/${o.areaId}`}>
                          <b>{o.titulo}</b>
                        </Link>
                        <small>
                          {a?.nome}, {quando(o.dataPrevista)}
                        </small>
                      </div>
                      {faltas.length ? (
                        <span className="confere falta">
                          <TriangleAlert size={16} aria-hidden />
                          <span>Falta {faltas.map(f => `${qtd(f.falta, f.p.unidade)} de ${f.p.nome}`).join(' e ')}</span>
                        </span>
                      ) : (
                        <span className="confere">
                          <Check size={16} aria-hidden />
                          Tem tudo
                        </span>
                      )}
                    </li>
                  )
                })}
              </ul>
            </Secao>
            <Secao
              titulo="Consumo das próximas semanas"
              sub={r.veValores ? 'Valor dos insumos que as operações planejadas vão usar.' : 'Hectares com aplicação planejada.'}
            >
              <div className="miolo encosta">
                <Colunas
                  altura={250}
                  itens={semanas.map((s, i) => ({
                    nome: i ? data(s.de) : 'agora',
                    v: s.v,
                    txt: s.v ? (r.veValores ? reaisCurto(s.v).replace('R$ ', '') : n0(s.v)) : '',
                    cor: 'var(--canola)',
                    dica: `De ${data(s.de)} a ${data(s.ate)}\n${plural(s.n, 'operação', 'operações')}${r.veValores ? `, ${reais(s.v)}` : `, ${n0(s.v)} ha`}`,
                  }))}
                />
              </div>
            </Secao>
          </div>
        )}

        {!r.produtos.length ? (
          <Comeco
            titulo={mexe ? 'O que já tem no galpão?' : 'Nenhum produto cadastrado ainda'}
            texto="Comece pelo que você já comprou. Cada operação concluída baixa o estoque sozinha, pelo lote que vence primeiro."
            itens={COMECO.map(([titulo, foto, categoria, texto]) => ({
              titulo,
              foto,
              texto,
              tocar: mexe ? () => setAbrir({ que: 'produto', categoria }) : undefined,
            }))}
            acao={
              mexe && (
                <button className="bt" onClick={() => setAbrir({ que: 'nota' })}>
                  <FileUp size={16} />
                  Ler nota (XML)
                </button>
              )
            }
          />
        ) : (
          <Secao
            titulo={grupo || 'Produtos'}
            sub="A marca na barra mostra quanto as operações planejadas vão usar."
            acao={
              <div className="linha quebra">
                {r.produtos.length > 0 && (
                  <button className="bt claro" onClick={baixarEstoque}>
                    <Download size={16} />
                    Baixar planilha
                  </button>
                )}
                {mexe && (
                  <>
                    <button className="bt claro" onClick={() => setAbrir({ que: 'produto' })}>
                      <Plus size={16} />
                      Cadastrar produto
                    </button>
                    <button className="bt claro" onClick={() => setAbrir({ que: 'nota' })}>
                      <FileUp size={16} />
                      Ler nota (XML)
                    </button>
                    {r.produtos.length > 0 && (
                      <button className="bt" onClick={() => setAbrir({ que: 'entrada' })}>
                        <PackagePlus size={17} />
                        Dar entrada
                      </button>
                    )}
                  </>
                )}
              </div>
            }
          >
            <div className="linha quebra filtros">
              <input
                className="filtro"
                type="search"
                placeholder="Buscar produto"
                aria-label="Buscar produto"
                value={busca}
                onChange={e => setBusca(e.target.value)}
              />
              <select className="filtro" aria-label="Categoria" value={categoria} onChange={e => setCategoria(e.target.value)}>
                <option value="">Todas as categorias</option>
                {CATEGORIAS.filter(c => (!doGrupo || doGrupo.includes(c)) && r.produtos.some(p => p.categoria === c)).map(c => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            {lista.length ? (
              <div className="tab">
                <table className="empilha tres">
                  <thead>
                    <tr>
                      <th>Produto</th>
                      <th>Categoria</th>
                      <th className="n">Em estoque</th>
                      <th className="nivel-celula">Nível</th>
                      <th className="n">Já planejado</th>
                      <th>Próximo vencimento</th>
                      <th className="n">Carência</th>
                      {r.veValores && <th className="n">Custo médio</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {lista.map(p => {
                      const usa = necessidade.get(p.id)?.necessario ?? 0
                      return (
                        <tr key={p.id} className="clica">
                          <td>
                            <button onClick={() => setAbrir({ que: 'ver', p })}>
                              <b>{p.nome}</b>
                              <small>{p.principioAtivo}</small>
                            </button>
                          </td>
                          <td data-r="Categoria" className="no-largo">
                            {p.categoria}
                          </td>
                          <td data-r="Em estoque" className={`n no-alto ${p.saldo < 0 ? 'neg' : ''}`}>
                            {qtd(p.saldo, p.unidade)}
                          </td>
                          <td className="nivel-celula">
                            <Nivel p={p} usa={usa} />
                          </td>
                          <td data-r="Já planejado" className="n">
                            {usa ? <span className={usa > p.saldo ? 'neg' : ''}>{qtd(usa, p.unidade)}</span> : ''}
                          </td>
                          <td data-r="Vence em" className="data">
                            {validade.has(p.id) ? <Validade v={validade.get(p.id)!} /> : ''}
                          </td>
                          <td data-r="Carência" className="n no-largo">
                            {p.carenciaDias ? plural(p.carenciaDias, 'dia', 'dias') : ''}
                          </td>
                          {r.veValores && (
                            <td data-r="Custo médio" className="n">
                              {p.custoMedio ? `${reais(p.custoMedio, 2)}/${p.unidade}` : ''}
                            </td>
                          )}
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <Vazio titulo="Nenhum produto encontrado">Confira a busca ou escolha outra categoria.</Vazio>
            )}
          </Secao>
        )}

        {r.movimentos.length > 0 && (
          <Secao titulo="Últimos movimentos">
            <Movimentos l={r.movimentos.slice(0, 15)} />
          </Secao>
        )}
      </div>

      {abrir?.que === 'produto' && (
        <FormProduto categoria={abrir.categoria} fechar={() => setAbrir(null)} depois={id => setAbrir({ que: 'entrada', id })} />
      )}
      {abrir?.que === 'editar' && <FormProduto p={abrir.p} fechar={() => setAbrir(null)} />}
      {abrir?.que === 'entrada' && (!abrir.id || ix.produto.has(abrir.id)) && (
        <FormEntrada p={abrir.p ?? ix.produto.get(abrir.id ?? '')} fechar={() => setAbrir(null)} />
      )}
      {abrir?.que === 'ajuste' && <FormAjuste p={abrir.p} lote={abrir.lote} fechar={() => setAbrir(null)} />}
      {abrir?.que === 'nota' && (
        <Suspense fallback={null}>
          <LerNota fechar={() => setAbrir(null)} />
        </Suspense>
      )}
      {abrir?.que === 'ver' && <VerProduto p={ix.produto.get(abrir.p!.id) ?? abrir.p!} abrir={setAbrir} />}
    </>
  )
}

/** Grupo de insumos com foto. O anel mostra quanto do uso planejado o estoque já garante. */
function CartaoGrupo({
  g,
  comprar,
  vencendo,
  ativo,
  apagado,
  tocar,
}: {
  g: (typeof GRUPOS)[number]
  comprar: number
  vencendo: number
  ativo: boolean
  apagado: boolean
  tocar(): void
}) {
  const { r } = useDados(),
    ix = useIndice(),
    ps = r.produtos.filter(p => g.cats.includes(p.categoria)),
    ids = new Set(ps.map(p => p.id))
  const valor = r.lotes.filter(l => ids.has(l.produtoId)).reduce((s, l) => s + l.saldo * (l.custoUnit ?? 0), 0)
  const usos = ix.necessidade.filter(n => ids.has(n.produtoId) && n.necessario > 0)
  // Sem acesso aos preços, cada produto pesa igual.
  const peso = (n: (typeof usos)[number]) => (r.veValores ? n.necessario * (ix.produto.get(n.produtoId)?.custoMedio ?? 1) : 1),
    total = usos.reduce((s, n) => s + peso(n), 0)
  const p = total ? usos.reduce((s, n) => s + peso(n) * Math.max(0, Math.min(1, n.saldo / n.necessario)), 0) / total : 1
  return (
    <button
      className="cultura escuro"
      aria-pressed={ativo}
      data-apagado={apagado || undefined}
      onClick={tocar}
      aria-label={ativo ? 'Mostrar todos os produtos' : `Ver só ${g.nome.toLowerCase()}`}
    >
      <FotoCartao nome={g.foto} sizes="(max-width: 700px) 82vw, 440px" />
      <span className="cultura-topo">
        <b>{g.nome}</b>
        {usos.length > 0 && <Anel p={p} cor={p > 0.995 ? 'var(--folha)' : p > 0.6 ? 'var(--canola)' : 'var(--terra)'} tam={62} traco={6} />}
      </span>
      <span className="cultura-pe">
        <span className="numero-grande">
          {r.veValores && <small className="antes">R$</small>}
          {r.veValores ? reaisCurto(valor).replace('R$ ', '') : n0(ps.filter(x => x.saldo > 0).length)}
          <small>{r.veValores ? 'em estoque' : 'produtos com saldo'}</small>
        </span>
        <span className="linha quebra">
          <Medida>{plural(ps.length, 'produto', 'produtos')}</Medida>
          {comprar > 0 ? (
            <Medida cor="#ff8d68">{`comprar ${comprar}`}</Medida>
          ) : usos.length > 0 ? (
            <Medida cor="#7ddb7a">uso garantido</Medida>
          ) : (
            <Medida>sem uso planejado</Medida>
          )}
          {vencendo > 0 && <Medida cor="#f2cf3a">{`${plural(vencendo, 'lote vence', 'lotes vencem')} em 60 dias`}</Medida>}
        </span>
      </span>
    </button>
  )
}

/** Barra do saldo, com a marca do que as operações planejadas vão usar. */
function Nivel({ p, usa }: { p: Produto; usa: number }) {
  const dica = useDica(),
    teto = Math.max(p.saldo, usa, p.estoqueMinimo) * 1.04
  if (!(teto > 0)) return null
  return (
    <span
      className="nivel"
      {...dica(
        `${p.nome}\nEm estoque: ${qtd(p.saldo, p.unidade)}\nJá planejado: ${qtd(usa, p.unidade)}\nMínimo: ${qtd(p.estoqueMinimo, p.unidade)}`,
      )}
    >
      <i
        className={p.saldo < usa ? 'ruim' : p.saldo - usa < p.estoqueMinimo ? 'atencao' : 'bom'}
        style={{ width: `${(Math.max(0, p.saldo) / teto) * 100}%` }}
      />
      {usa > 0 && <u style={{ left: `${(usa / teto) * 100}%` }} />}
    </span>
  )
}

function Movimentos({ l, semProduto }: { l: ReturnType<typeof useDados>['r']['movimentos']; semProduto?: boolean }) {
  const ix = useIndice()
  return (
    <ul className="lista">
      {l.map(m => {
        const p = ix.produto.get(m.produtoId)
        return (
          <li key={m.id}>
            {!semProduto && (
              <span className="bolinha">
                {m.motivo === 'ajuste' ? <Scale size={17} /> : m.quantidade > 0 ? <ArrowDownLeft size={18} /> : <ArrowUpRight size={18} />}
              </span>
            )}
            <div className="cresce">
              <b>{semProduto ? MOTIVOS[m.motivo] : p?.nome}</b>
              <div className="fraco">
                {[!semProduto && MOTIVOS[m.motivo], m.talhao && `talhão ${m.talhao}`, m.obs, m.usuario].filter(Boolean).join(', ')}
              </div>
            </div>
            <span className="fraco">{quando(m.em)}</span>
            <span className={m.quantidade < 0 ? '' : 'pos'}>
              {m.quantidade > 0 ? '+' : '−'}
              {qtd(Math.abs(m.quantidade), p?.unidade ?? '')}
            </span>
          </li>
        )
      })}
    </ul>
  )
}

function VerProduto({ p, abrir }: { p: Produto; abrir(a: Abrir): void }) {
  const { r, pode } = useDados(),
    ix = useIndice(),
    lotes = r.lotes.filter(l => l.produtoId === p.id),
    semLote = p.saldo - lotes.reduce((s, l) => s + l.saldo, 0)
  const usos = ix.abertas.filter(o => o.insumos.some(i => i.produtoId === p.id)).slice(0, 5),
    movimentos = r.movimentos.filter(m => m.produtoId === p.id).slice(0, 10),
    mexe = pode('estoque')
  return (
    <Gaveta
      foto={fotoInsumo(p.categoria)}
      titulo={p.nome}
      sub={[p.categoria, p.principioAtivo].filter(Boolean).join(', ')}
      fechar={() => abrir(null)}
    >
      <div className="meio pilha-v">
        <dl className="pares">
          <div>
            <dt>Em estoque</dt>
            <dd className={p.saldo < 0 ? 'neg' : ''}>{qtd(p.saldo, p.unidade)}</dd>
          </div>
          <div>
            <dt>Estoque mínimo</dt>
            <dd>{qtd(p.estoqueMinimo, p.unidade)}</dd>
          </div>
          {r.veValores && (
            <div>
              <dt>Custo médio</dt>
              <dd>{p.custoMedio ? `${reais(p.custoMedio, 2)}/${p.unidade}` : 'sem compras'}</dd>
            </div>
          )}
          {p.carenciaDias != null && (
            <div>
              <dt>Carência</dt>
              <dd>{plural(p.carenciaDias, 'dia', 'dias')}</dd>
            </div>
          )}
        </dl>
        {Math.abs(semLote) > 0.005 && (
          <div className="recado atencao">
            <p>
              Foram usados {qtd(Math.abs(semLote), p.unidade)} além do que havia nos lotes. Confira a contagem ou registre a compra que
              faltou.
            </p>
            {mexe && (
              <button className="link" onClick={() => abrir({ que: 'ajuste', p, lote: null })}>
                Acertar diferença
              </button>
            )}
          </div>
        )}
        <div>
          <h3>Lotes</h3>
          {lotes.length ? (
            <ul className="lista-simples">
              {lotes.map(l => (
                <li key={l.id}>
                  <div className="cresce">
                    {l.codigo}
                    <small>{[l.local, l.fornecedor, l.nota && `nota ${l.nota}`].filter(Boolean).join(', ')}</small>
                    <small>
                      <Validade v={l.validade} />
                    </small>
                  </div>
                  <b>{qtd(l.saldo, p.unidade)}</b>
                  {mexe && (
                    <button className="bt claro p" onClick={() => abrir({ que: 'ajuste', p, lote: l })}>
                      Contar
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="fraco">Nenhum lote com saldo.</p>
          )}
        </div>
        {usos.length > 0 && (
          <div>
            <h3>Onde vai ser usado</h3>
            <ul className="lista-simples">
              {usos.map(o => (
                <li key={o.id}>
                  <div className="cresce">
                    {o.titulo}
                    <small>
                      {ix.area.get(o.areaId)?.nome}, {quando(o.dataPrevista)}
                    </small>
                  </div>
                  {qtd(o.insumos.find(i => i.produtoId === p.id)!.doseHa * o.areaPrevistaHa, p.unidade)}
                </li>
              ))}
            </ul>
          </div>
        )}
        {movimentos.length > 0 && (
          <div>
            <h3>Movimentos recentes</h3>
            <Movimentos l={movimentos} semProduto />
          </div>
        )}
      </div>
      <footer>
        {mexe ? (
          <>
            <button className="bt" onClick={() => abrir({ que: 'entrada', p })}>
              Dar entrada
            </button>
            <button className="bt claro" onClick={() => abrir({ que: 'editar', p })}>
              Editar produto
            </button>
          </>
        ) : (
          <button className="bt claro" onClick={() => abrir(null)}>
            Fechar
          </button>
        )}
      </footer>
    </Gaveta>
  )
}

function FormProduto({
  p,
  categoria,
  fechar,
  depois,
}: {
  p?: Produto
  categoria?: string
  fechar(): void
  /** Com o produto novo, para já dar entrada. */ depois?(id: string): void
}) {
  return (
    <Formulario
      acao={p ? 'produtoEditar' : 'produto'}
      titulo={p ? `Editar ${p.nome}` : 'Cadastrar produto'}
      botao={p ? 'Salvar' : 'Cadastrar produto'}
      feito={p ? 'Produto salvo.' : 'Produto cadastrado. Agora dê entrada na primeira compra.'}
      fechar={fechar}
      apos={x => x?.id && depois?.(x.id)}
      inicial={p ?? { categoria, unidade: UNIDADE_USUAL[categoria ?? ''] ?? 'L', estoqueMinimo: 0 }}
      campos={[
        { k: 'nome', rotulo: 'Nome comercial' },
        { k: 'categoria', rotulo: 'Categoria', tipo: 'escolha', opcoes: CATEGORIAS.map(c => [c, c]), meia: true },
        {
          k: 'unidade',
          rotulo: 'Unidade',
          tipo: 'escolha',
          opcoes: UNIDADES.map(u => [u, { kg: 'Quilo (kg)', L: 'Litro (L)', un: 'Unidade', sc: 'Saca (sc)', t: 'Tonelada (t)' }[u]]),
          meia: true,
        },
        { k: 'principioAtivo', rotulo: 'Princípio ativo ou fórmula', opcional: true },
        { k: 'estoqueMinimo', rotulo: 'Estoque mínimo', tipo: 'numero', meia: true },
        {
          k: 'carenciaDias',
          rotulo: 'Carência',
          tipo: 'numero',
          sufixo: 'dias',
          meia: true,
          opcional: true,
          dica: 'O intervalo até a colheita que está na bula.',
        },
      ]}
      perigo={
        p && { acao: 'produtoExcluir', rotulo: 'Excluir produto', confirmar: 'Tocar de novo para excluir', feito: 'Produto excluído.' }
      }
    />
  )
}

function FormEntrada({ p, fechar }: { p?: Produto; fechar(): void }) {
  const { r } = useDados(),
    ix = useIndice()
  return (
    <Formulario
      acao="entrada"
      titulo="Dar entrada"
      sub={p ? p.nome : 'Registre uma compra ou devolução.'}
      botao="Dar entrada"
      feito="Entrada registrada."
      fechar={fechar}
      inicial={{
        produtoId: p?.id ?? '',
        custoUnit: p?.custoMedio || undefined,
        local: r.lotes.find(l => l.produtoId === p?.id)?.local ?? '',
      }}
      montar={v => ({ ...v, codigo: v.codigo || 'Sem lote', custoUnit: v.custoUnit ?? 0 })}
      campos={[
        {
          k: 'produtoId',
          rotulo: 'Produto',
          tipo: 'escolha',
          opcoes: r.produtos.map(x => [x.id, `${x.nome} (${x.unidade})`]),
          quando: () => !p,
        },
        { k: 'quantidade', rotulo: 'Quantidade', tipo: 'numero', sufixo: p?.unidade, meia: true },
        { k: 'custoUnit', rotulo: 'Preço por unidade', tipo: 'numero', sufixo: 'R$', meia: true, opcional: true },
        { k: 'codigo', rotulo: 'Lote do fabricante', meia: true, opcional: true },
        { k: 'validade', rotulo: 'Validade', tipo: 'data', meia: true, opcional: true },
        { k: 'fornecedor', rotulo: 'Fornecedor', meia: true, opcional: true },
        { k: 'nota', rotulo: 'Nota fiscal', meia: true, opcional: true },
        { k: 'local', rotulo: 'Onde fica guardado', opcional: true },
        {
          k: 'pagarEm',
          rotulo: 'Vencimento do pagamento',
          tipo: 'data',
          opcional: true,
          dica: 'Preencha para lançar a compra nas contas a pagar.',
        },
      ]}
      previa={v => {
        const x = p ?? ix.produto.get(v.produtoId)
        if (!x || !(v.quantidade > 0)) return null
        const total = v.quantidade * (v.custoUnit || 0),
          saldo = x.saldo + v.quantidade,
          usa = ix.necessidade.find(n => n.produtoId === x.id)?.necessario ?? 0
        return (
          <div className="previa-plano">
            <p className="numero-grande">
              {n1(saldo)}
              <small>{x.unidade} no estoque</small>
            </p>
            <p className="fraco">
              depois desta entrada.
              {usa > 0 &&
                (saldo >= usa
                  ? ' Cobre tudo o que já está planejado.'
                  : ` Ainda faltam ${qtd(usa - saldo, x.unidade)} para o que está planejado.`)}
            </p>
            {total > 0 && (
              <dl className="pares">
                <div>
                  <dt>Total da compra</dt>
                  <dd>{reais(total, 2)}</dd>
                </div>
                {v.pagarEm && (
                  <div>
                    <dt>Conta a pagar em</dt>
                    <dd>{dataAno(v.pagarEm)}</dd>
                  </div>
                )}
              </dl>
            )}
          </div>
        )
      }}
    />
  )
}

function FormAjuste({ p, lote, fechar }: { p: Produto; lote: Lote | null; fechar(): void }) {
  const { r } = useDados(),
    saldo = lote ? lote.saldo : p.saldo - r.lotes.filter(l => l.produtoId === p.id).reduce((s, l) => s + l.saldo, 0)
  return (
    <Formulario
      acao="ajuste"
      titulo={lote ? 'Contar lote' : 'Acertar diferença'}
      sub={`${p.nome}${lote ? `, lote ${lote.codigo}` : ''}. No sistema: ${qtd(saldo, p.unidade)}`}
      botao="Salvar contagem"
      feito="Estoque ajustado."
      fechar={fechar}
      inicial={{ produtoId: p.id, loteId: lote?.id ?? null, contado: lote ? undefined : 0, obs: lote ? '' : 'Acerto do uso sem lote' }}
      campos={[
        { k: 'contado', rotulo: lote ? 'Quantidade contada' : 'Saldo correto fora dos lotes', tipo: 'numero', sufixo: p.unidade },
        { k: 'obs', rotulo: 'Motivo', tipo: 'longo', dica: 'Exemplo: contagem do mês, embalagem danificada.' },
      ]}
    />
  )
}
