import { Download, PackagePlus, Plus, Share2 } from 'lucide-react'
import { useState } from 'react'
import { CATEGORIAS, UNIDADES } from '../../../shared/esquemas.ts'
import { diasEntre } from '../../../shared/regras.ts'
import { csv, Faixa, Gaveta, Secao, Selo, Vazio } from '../comp/base.tsx'
import { Formulario } from '../comp/formulario.tsx'
import { useDados, useIndice } from '../dados.tsx'
import { data, dataAno, n0, n1, plural, qtd, quando, reais, reaisCurto } from '../formato.ts'
import type { Lote, Produto } from '../tipos.ts'

type Abrir = { que: 'produto' | 'entrada' | 'ver' | 'editar'; p?: Produto } | { que: 'ajuste'; p: Produto; lote: Lote | null } | null
const MOTIVOS: Record<string, string> = { entrada: 'Entrada', aplicacao: 'Aplicação', ajuste: 'Ajuste' }

function Validade({ v }: { v: string | null }) {
  const ix = useIndice()
  if (!v) return <span className="fraco">sem validade</span>
  const d = diasEntre(ix.hoje, v)
  return d < 0 ? <Selo tipo="ruim">venceu em {data(v)}</Selo> : d <= 60 ? <Selo tipo="atencao">vence {quando(v)}</Selo> : <>{dataAno(v)}</>
}

export default function Estoque() {
  const { r, pode, avisar } = useDados(), ix = useIndice()
  const [abrir, setAbrir] = useState<Abrir>(null), [categoria, setCategoria] = useState(''), [busca, setBusca] = useState('')
  const mexe = pode('estoque'), necessidade = new Map(ix.necessidade.map((n) => [n.produtoId, n]))
  // Cobre o que está planejado e ainda deixa o mínimo na prateleira.
  const comprar = r.produtos
    .map((p) => ({ p, n: necessidade.get(p.id), falta: Math.max(0, (necessidade.get(p.id)?.necessario ?? 0) + p.estoqueMinimo - p.saldo) }))
    .filter((x) => x.falta > 0.005)
    .sort((a, b) => (a.n?.faltaEm ?? '9999').localeCompare(b.n?.faltaEm ?? '9999'))
  const vencendo = r.lotes.filter((l) => l.saldo > 0 && l.validade && diasEntre(ix.hoje, l.validade) <= 60)
  const valor = r.lotes.reduce((s, l) => s + l.saldo * (l.custoUnit ?? 0), 0), alvo = busca.trim().toLowerCase()
  const lista = r.produtos.filter((p) => (!categoria || p.categoria === categoria) && (!alvo || `${p.nome} ${p.principioAtivo ?? ''}`.toLowerCase().includes(alvo)))
  const validade = new Map<string, string>()
  for (const l of r.lotes) if (l.saldo > 0 && l.validade && l.validade < (validade.get(l.produtoId) ?? '9999')) validade.set(l.produtoId, l.validade)

  const compartilhar = async () => {
    const texto = [`Lista de compra, ${r.org.nome}`, ...comprar.map(({ p, n, falta }) => `${p.nome}: ${qtd(falta, p.unidade)}${n?.faltaEm ? `, até ${data(n.faltaEm)}` : ''}`)].join('\n')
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
      ['Produto', 'Unidade', 'Vai usar', 'Estoque mínimo', 'Em estoque', 'Comprar', 'Falta em', ...(r.veValores ? ['Último custo (R$)', 'Estimativa (R$)'] : [])],
      ...comprar.map(({ p, n, falta }) => [p.nome, p.unidade, n?.necessario ?? 0, p.estoqueMinimo, p.saldo, Math.round(falta * 100) / 100, n?.faltaEm, ...(r.veValores ? [p.custoMedio, Math.round(falta * (p.custoMedio ?? 0) * 100) / 100] : [])]),
    ])
  const baixarEstoque = () =>
    csv('estoque', [
      ['Produto', 'Categoria', 'Princípio ativo', 'Lote', 'Validade', 'Local', 'Fornecedor', 'Nota', 'Saldo', 'Unidade', ...(r.veValores ? ['Custo unitário (R$)'] : [])],
      ...r.lotes.map((l) => {
        const p = ix.produto.get(l.produtoId)
        return [p?.nome, p?.categoria, p?.principioAtivo, l.codigo, l.validade, l.local, l.fornecedor, l.nota, l.saldo, p?.unidade, ...(r.veValores ? [l.custoUnit] : [])]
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
              <table className="empilha">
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
                      <td data-r="Comprar" className="n">
                        <b>{qtd(falta, p.unidade)}</b>
                      </td>
                      <td data-r="Acaba em">{n?.faltaEm ? n.faltaEm < ix.hoje ? <Selo tipo="ruim">já falta</Selo> : <Selo tipo={diasEntre(ix.hoje, n.faltaEm) <= 14 ? 'ruim' : 'atencao'}>{data(n.faltaEm)}</Selo> : 'abaixo do mínimo'}</td>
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

        <Secao
          titulo="Produtos"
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
          {r.produtos.length ? (
            <>
              <div className="linha quebra separa-baixo">
                <input className="filtro" type="search" placeholder="Buscar produto" aria-label="Buscar produto" value={busca} onChange={(e) => setBusca(e.target.value)} />
                <select className="filtro" aria-label="Categoria" value={categoria} onChange={(e) => setCategoria(e.target.value)}>
                  <option value="">Todas as categorias</option>
                  {CATEGORIAS.filter((c) => r.produtos.some((p) => p.categoria === c)).map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </div>
              {lista.length ? (
                <div className="tab">
                  <table className="empilha">
                    <thead>
                      <tr>
                        <th>Produto</th>
                        <th>Categoria</th>
                        <th className="n">Em estoque</th>
                        <th className="n">Já planejado</th>
                        <th>Próximo vencimento</th>
                        <th className="n">Carência</th>
                        {r.veValores && <th className="n">Custo médio</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {lista.map((p) => {
                        const usa = necessidade.get(p.id)?.necessario ?? 0
                        return (
                          <tr key={p.id} className="clica">
                            <td>
                              <button onClick={() => setAbrir({ que: 'ver', p })}>
                                <b>{p.nome}</b>
                                <small>{p.principioAtivo}</small>
                              </button>
                            </td>
                            <td data-r="Categoria">{p.categoria}</td>
                            <td data-r="Em estoque" className={`n ${p.saldo < 0 ? 'neg' : ''}`}>
                              {qtd(p.saldo, p.unidade)}
                            </td>
                            <td data-r="Já planejado" className="n">
                              {usa ? <span className={usa > p.saldo ? 'neg' : ''}>{qtd(usa, p.unidade)}</span> : ''}
                            </td>
                            <td data-r="Próximo vencimento">{validade.has(p.id) ? <Validade v={validade.get(p.id)!} /> : ''}</td>
                            <td data-r="Carência" className="n">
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
            </>
          ) : (
            <Vazio titulo="Nenhum produto cadastrado">Cadastre sementes, fertilizantes e defensivos. Cada operação concluída baixa o estoque sozinha, pelo lote que vence primeiro.</Vazio>
          )}
        </Secao>

        {r.movimentos.length > 0 && (
          <Secao titulo="Últimos movimentos">
            <Movimentos l={r.movimentos.slice(0, 15)} />
          </Secao>
        )}
      </div>

      {abrir?.que === 'produto' && <FormProduto fechar={() => setAbrir(null)} />}
      {abrir?.que === 'editar' && <FormProduto p={abrir.p} fechar={() => setAbrir(null)} />}
      {abrir?.que === 'entrada' && <FormEntrada p={abrir.p} fechar={() => setAbrir(null)} />}
      {abrir?.que === 'ajuste' && <FormAjuste p={abrir.p} lote={abrir.lote} fechar={() => setAbrir(null)} />}
      {abrir?.que === 'ver' && <VerProduto p={ix.produto.get(abrir.p!.id) ?? abrir.p!} abrir={setAbrir} />}
    </>
  )
}

function Movimentos({ l, semProduto }: { l: ReturnType<typeof useDados>['r']['movimentos']; semProduto?: boolean }) {
  const ix = useIndice()
  return (
    <ul className="lista">
      {l.map((m) => {
        const p = ix.produto.get(m.produtoId)
        return (
          <li key={m.id}>
            <div className="cresce">
              <b>{semProduto ? MOTIVOS[m.motivo] : p?.nome}</b>
              <div className="fraco">{[!semProduto && MOTIVOS[m.motivo], m.talhao && `talhão ${m.talhao}`, m.obs, m.usuario].filter(Boolean).join(', ')}</div>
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
  const { r, pode } = useDados(), ix = useIndice(), lotes = r.lotes.filter((l) => l.produtoId === p.id), semLote = p.saldo - lotes.reduce((s, l) => s + l.saldo, 0)
  const usos = ix.abertas.filter((o) => o.insumos.some((i) => i.produtoId === p.id)).slice(0, 5), movimentos = r.movimentos.filter((m) => m.produtoId === p.id).slice(0, 10), mexe = pode('estoque')
  return (
    <Gaveta titulo={p.nome} sub={[p.categoria, p.principioAtivo].filter(Boolean).join(', ')} fechar={() => abrir(null)}>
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
            <p>Foram usados {qtd(Math.abs(semLote), p.unidade)} além do que havia nos lotes. Confira a contagem ou registre a compra que faltou.</p>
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
              {lotes.map((l) => (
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
              {usos.map((o) => (
                <li key={o.id}>
                  <div className="cresce">
                    {o.titulo}
                    <small>
                      {ix.area.get(o.areaId)?.nome}, {quando(o.dataPrevista)}
                    </small>
                  </div>
                  {qtd(o.insumos.find((i) => i.produtoId === p.id)!.doseHa * o.areaPrevistaHa, p.unidade)}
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

function FormProduto({ p, fechar }: { p?: Produto; fechar(): void }) {
  return (
    <Formulario
      acao={p ? 'produtoEditar' : 'produto'}
      titulo={p ? `Editar ${p.nome}` : 'Cadastrar produto'}
      botao={p ? 'Salvar' : 'Cadastrar produto'}
      feito={p ? 'Produto salvo.' : 'Produto cadastrado. Agora dê entrada na primeira compra.'}
      fechar={fechar}
      inicial={p ?? { unidade: 'L', estoqueMinimo: 0 }}
      campos={[
        { k: 'nome', rotulo: 'Nome comercial' },
        { k: 'categoria', rotulo: 'Categoria', tipo: 'escolha', opcoes: CATEGORIAS.map((c) => [c, c]), meia: true },
        { k: 'unidade', rotulo: 'Unidade', tipo: 'escolha', opcoes: UNIDADES.map((u) => [u, { kg: 'Quilo (kg)', L: 'Litro (L)', un: 'Unidade', sc: 'Saca (sc)', t: 'Tonelada (t)' }[u]]), meia: true },
        { k: 'principioAtivo', rotulo: 'Princípio ativo ou fórmula', opcional: true },
        { k: 'estoqueMinimo', rotulo: 'Estoque mínimo', tipo: 'numero', meia: true },
        { k: 'carenciaDias', rotulo: 'Carência', tipo: 'numero', sufixo: 'dias', meia: true, opcional: true, dica: 'O intervalo até a colheita que está na bula.' },
      ]}
      perigo={p && { acao: 'produtoExcluir', rotulo: 'Excluir produto', confirmar: 'Tocar de novo para excluir', feito: 'Produto excluído.' }}
    />
  )
}

function FormEntrada({ p, fechar }: { p?: Produto; fechar(): void }) {
  const { r } = useDados(), ix = useIndice()
  return (
    <Formulario
      acao="entrada"
      titulo="Dar entrada"
      sub={p ? p.nome : 'Registre uma compra ou devolução.'}
      botao="Dar entrada"
      feito="Entrada registrada."
      fechar={fechar}
      inicial={{ produtoId: p?.id ?? '', custoUnit: p?.custoMedio ?? undefined, local: r.lotes.find((l) => l.produtoId === p?.id)?.local ?? '' }}
      montar={(v) => ({ ...v, codigo: v.codigo || 'Sem lote', custoUnit: v.custoUnit ?? 0 })}
      campos={[
        { k: 'produtoId', rotulo: 'Produto', tipo: 'escolha', opcoes: r.produtos.map((x) => [x.id, `${x.nome} (${x.unidade})`]), quando: () => !p },
        { k: 'quantidade', rotulo: 'Quantidade', tipo: 'numero', sufixo: p?.unidade, meia: true },
        { k: 'custoUnit', rotulo: 'Preço por unidade', tipo: 'numero', sufixo: 'R$', meia: true, opcional: true },
        { k: 'codigo', rotulo: 'Lote do fabricante', meia: true, opcional: true },
        { k: 'validade', rotulo: 'Validade', tipo: 'data', meia: true, opcional: true },
        { k: 'fornecedor', rotulo: 'Fornecedor', meia: true, opcional: true },
        { k: 'nota', rotulo: 'Nota fiscal', meia: true, opcional: true },
        { k: 'local', rotulo: 'Onde fica guardado', opcional: true },
        { k: 'pagarEm', rotulo: 'Vencimento do pagamento', tipo: 'data', opcional: true, dica: 'Preencha para lançar a compra nas contas a pagar.' },
      ]}
      previa={(v) => {
        const total = (v.quantidade || 0) * (v.custoUnit || 0), un = (p ?? ix.produto.get(v.produtoId))?.unidade
        return total > 0 ? (
          <p className="recado">
            {n1(v.quantidade)} {un} por {reais(total, 2)}
            {v.pagarEm ? `, a pagar em ${dataAno(v.pagarEm)}` : ''}.
          </p>
        ) : null
      }}
    />
  )
}

function FormAjuste({ p, lote, fechar }: { p: Produto; lote: Lote | null; fechar(): void }) {
  const { r } = useDados(), saldo = lote ? lote.saldo : p.saldo - r.lotes.filter((l) => l.produtoId === p.id).reduce((s, l) => s + l.saldo, 0)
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
