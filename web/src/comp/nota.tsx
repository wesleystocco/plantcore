// Entrada no estoque pela nota do fornecedor: lê o XML no aparelho, casa os itens e lança tudo de uma vez.
import { CalendarClock, FileUp, PackageCheck, ReceiptText, Wallet } from 'lucide-react'
import { type FormEvent, useRef, useState } from 'react'
import { CATEGORIAS, UNIDADES } from '../../../shared/nomes.ts'
import { type Categoria, casarProduto, converter, type ItemNota, lerNfe, type Nota, type Unidade } from '../../../shared/nfe.ts'
import { useChave, useDados, useIndice } from '../dados.tsx'
import { dataAno, lerNumero, plural, qtd, reais } from '../formato.ts'
import { Gaveta } from './base.tsx'

interface Linha {
  item: ItemNota
  /** Produto do estoque, 'novo' para cadastrar ou vazio para deixar de fora. */
  usar: string
  nome: string
  categoria: Categoria
  unidade: Unidade
  quantidade: string
}
const escrever = (v: number | null) => (v === null ? '' : String(Math.round(v * 1000) / 1000).replace('.', ','))
/** "GLIFOSATO 480 SL BB 20L" vira "Glifosato 480 SL": sem a embalagem no fim e sem gritar. */
const nomeBonito = (s: string) =>
  s
    .replace(/\s+((BB|GL|BIG ?BAG|BAG|SC|CX|FR|TB)\s+)?\d+([.,]\d+)?\s*(KG|ML|LTS?|L|TON|T|G)$/i, '')
    .toLowerCase()
    .replace(/^\p{L}/u, l => l.toUpperCase())
    .replace(/\b(sl|sc|wg|ec|wp|npk)\b/g, l => l.toUpperCase())
    .replace(/\bg\/l\b/g, 'g/L')

const TRAZ: [typeof FileUp, string, string][] = [
  [PackageCheck, 'Produtos e quantidades', 'Galão, balde e saco viram litro ou quilo. Produto que já existe recebe o saldo.'],
  [CalendarClock, 'Lotes e validades', 'O sistema avisa antes de vencer e usa primeiro o lote que vence antes.'],
  [ReceiptText, 'Preço de verdade', 'Frete e desconto entram no custo, e o custo por hectare sai certo.'],
  [Wallet, 'Parcelas', 'Cada vencimento vira uma conta a pagar.'],
]

export default function LerNota({ fechar }: { fechar(): void }) {
  const { r, enviar, avisar } = useDados(),
    ix = useIndice(),
    chave = useChave()
  const [nota, setNota] = useState<Nota | null>(null),
    [linhas, setLinhas] = useState<Linha[]>([]),
    [local, setLocal] = useState(''),
    [pagar, setPagar] = useState(true)
  const [erro, setErro] = useState(''),
    [enviando, setEnviando] = useState(false),
    [sobre, setSobre] = useState(false),
    alerta = useRef<HTMLDivElement>(null)

  const abrir = async (f?: File) => {
    if (!f) return
    setErro('')
    try {
      const n = lerNfe(await f.text())
      setNota(n)
      setLinhas(
        n.itens.map(item => {
          const p = casarProduto(item.descricao, r.produtos),
            unidade = item.unidade ?? 'un'
          return {
            item,
            usar: p?.id ?? 'novo',
            nome: nomeBonito(item.descricao).slice(0, 120),
            categoria: item.categoria,
            unidade,
            quantidade: escrever(p ? converter(item.quantidade, item.unidade, p.unidade) : item.quantidade),
          }
        }),
      )
      const conhecido = r.lotes.find(l => l.fornecedor === n.fornecedor)?.local
      setLocal(conhecido ?? '')
    } catch (x) {
      setErro((x as Error).message)
    }
  }
  const mudar = (i: number, x: Partial<Linha>) => setLinhas(l => l.map((a, k) => (k === i ? { ...a, ...x } : a)))
  const escolher = (i: number, usar: string) => {
    const { item, unidade } = linhas[i],
      p = ix.produto.get(usar)
    mudar(i, {
      usar,
      quantidade: escrever(converter(item.quantidade, item.unidade, p?.unidade ?? unidade) ?? (p ? null : item.quantidade)),
    })
  }
  const dentro = linhas.filter(l => l.usar)

  const salvar = async (e: FormEvent) => {
    e.preventDefault()
    if (!nota || enviando) return
    setErro('')
    setEnviando(true)
    try {
      if (!dentro.length) throw new Error('Escolha pelo menos um item da nota.')
      const itens = dentro.map(l => {
        const q = lerNumero(l.quantidade)
        if (!q || !(q > 0)) throw new Error(`Informe a quantidade de "${l.item.descricao}".`)
        const novo = l.usar === 'novo'
        if (novo && !l.nome.trim()) throw new Error(`Dê um nome para "${l.item.descricao}".`)
        return {
          produtoId: novo ? null : l.usar,
          novo: novo ? { nome: l.nome.trim(), categoria: l.categoria, unidade: l.unidade } : null,
          quantidade: q,
          custoUnit: Math.round((l.item.custo / q) * 10_000) / 10_000,
          codigo: l.item.lote ?? 'Sem lote',
          validade: l.item.validade,
        }
      })
      const dados = {
        chave: nota.chave,
        numero: nota.numero,
        fornecedor: nota.fornecedor,
        documento: nota.documento,
        emitida: nota.emitida,
        valor: nota.valor,
        local,
        itens,
        parcelas: pagar ? nota.parcelas : [],
      }
      await enviar('nota', dados, `Nota ${nota.numero}`, chave(dados))
      avisar(
        `Entrada feita: ${plural(itens.length, 'lote', 'lotes')} no estoque${dados.parcelas.length ? ` e ${plural(dados.parcelas.length, 'parcela', 'parcelas')} em contas a pagar` : ''}.`,
      )
      fechar()
    } catch (x) {
      setErro((x as Error).message)
      setEnviando(false)
      requestAnimationFrame(() => alerta.current?.scrollIntoView({ block: 'nearest' }))
    }
  }

  const aviso = (
    <div ref={alerta} role="alert">
      {erro && <p className="recado erro">{erro}</p>}
    </div>
  )
  if (!nota)
    return (
      <Gaveta foto="estoque" titulo="Ler nota do fornecedor" sub="Lotes, validades, preços e parcelas entram sozinhos." fechar={fechar}>
        <div className="meio pilha-v">
          <label
            className="solta-arquivo"
            data-sobre={sobre || undefined}
            onDragOver={e => {
              e.preventDefault()
              setSobre(true)
            }}
            onDragLeave={() => setSobre(false)}
            onDrop={e => {
              e.preventDefault()
              setSobre(false)
              void abrir(e.dataTransfer.files[0])
            }}
          >
            <FileUp size={34} strokeWidth={1.3} aria-hidden />
            <b>Escolher o arquivo XML</b>
            <small>É o arquivo que vem no e-mail junto com o DANFE. Também dá para arrastar para cá.</small>
            <input
              type="file"
              className="so-leitor"
              accept=".xml,text/xml,application/xml"
              onChange={e => void abrir(e.target.files?.[0])}
            />
          </label>
          {aviso}
          <div>
            <h3 className="nota-traz-titulo">O que ela preenche para você</h3>
            <ul className="nota-traz">
              {TRAZ.map(([Icone, nome, texto]) => (
                <li key={nome}>
                  <span className="disco">
                    <Icone size={19} strokeWidth={1.6} aria-hidden />
                  </span>
                  <div>
                    <b>{nome}</b>
                    <p>{texto}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <p className="fraco">A nota é lida no seu aparelho. Nada muda no estoque até você confirmar.</p>
        </div>
      </Gaveta>
    )

  return (
    <Gaveta
      titulo={`Nota ${nota.numero}`}
      sub={`${nota.fornecedor}, ${dataAno(nota.emitida)}, ${reais(nota.valor, 2)}`}
      fechar={fechar}
      travada
    >
      <form onSubmit={salvar} noValidate style={{ display: 'contents' }}>
        <div className="meio pilha-v">
          {aviso}
          <ul className="nota-itens">
            {linhas.map((l, i) => {
              const p = ix.produto.get(l.usar),
                un = p?.unidade ?? l.unidade,
                q = lerNumero(l.quantidade),
                antes = p ? linhas.slice(0, i).reduce((s, x) => s + (x.usar === l.usar ? lerNumero(x.quantidade) || 0 : 0), p.saldo) : 0,
                trocou = l.usar && l.usar !== 'novo' && l.item.unidade !== un
              return (
                <li key={i} data-fora={!l.usar || undefined}>
                  <div className="entre">
                    <b>{l.item.descricao}</b>
                    <span>{reais(l.item.custo, 2)}</span>
                  </div>
                  <small>
                    {l.item.embalagem}
                    {l.item.lote && `, lote ${l.item.lote}`}
                    {l.item.validade && `, vence em ${dataAno(l.item.validade)}`}
                  </small>
                  <div className="nota-campos">
                    <select
                      className="entrada"
                      aria-label={`Produto do estoque para ${l.item.descricao}`}
                      value={l.usar}
                      onChange={e => escolher(i, e.target.value)}
                    >
                      <option value="novo">Cadastrar produto novo</option>
                      <option value="">Deixar de fora</option>
                      {r.produtos.map(x => (
                        <option key={x.id} value={x.id}>
                          {x.nome}
                        </option>
                      ))}
                    </select>
                    {l.usar && (
                      <div className="com-sufixo">
                        <input
                          className="entrada"
                          inputMode="decimal"
                          aria-label={`Quantidade em ${un}`}
                          value={l.quantidade}
                          onChange={e => mudar(i, { quantidade: e.target.value })}
                        />
                        <span>{un}</span>
                      </div>
                    )}
                    {l.usar === 'novo' && (
                      <>
                        <input
                          className="entrada"
                          aria-label="Nome do produto"
                          value={l.nome}
                          maxLength={120}
                          onChange={e => mudar(i, { nome: e.target.value })}
                        />
                        <div className="linha">
                          <select
                            className="entrada"
                            aria-label="Categoria"
                            value={l.categoria}
                            onChange={e => mudar(i, { categoria: e.target.value as Categoria })}
                          >
                            {CATEGORIAS.map(c => (
                              <option key={c}>{c}</option>
                            ))}
                          </select>
                          <select
                            className="entrada"
                            aria-label="Unidade"
                            value={l.unidade}
                            onChange={e =>
                              mudar(i, {
                                unidade: e.target.value as Unidade,
                                quantidade: escrever(converter(l.item.quantidade, l.item.unidade, e.target.value) ?? l.item.quantidade),
                              })
                            }
                          >
                            {UNIDADES.map(c => (
                              <option key={c}>{c}</option>
                            ))}
                          </select>
                        </div>
                      </>
                    )}
                  </div>
                  {l.usar && (
                    <small>
                      {trocou && converter(1, l.item.unidade, un) === null ? (
                        <b className="neg">Este produto é controlado em {un}. Informe quanto veio. </b>
                      ) : null}
                      {q && q > 0 ? `${reais(l.item.custo / q, 2)} por ${un}` : ''}
                      {p && q && q > 0 ? `. O estoque fica com ${qtd(antes + q, un)}.` : ''}
                    </small>
                  )}
                </li>
              )
            })}
          </ul>
          <div className="campo">
            <label htmlFor="nota-local">
              Onde vai ficar guardado<small> (opcional)</small>
            </label>
            <input id="nota-local" className="entrada" list="nota-locais" value={local} onChange={e => setLocal(e.target.value)} />
            <datalist id="nota-locais">
              {[...new Set(r.lotes.map(l => l.local).filter(Boolean))].map(l => (
                <option key={l} value={l} />
              ))}
            </datalist>
          </div>
          {nota.parcelas.length > 0 && (
            <label className="linha nota-parcelas">
              <input type="checkbox" checked={pagar} onChange={e => setPagar(e.target.checked)} />
              <span>
                Lançar {plural(nota.parcelas.length, 'parcela', 'parcelas')} em contas a pagar
                <small>{nota.parcelas.map(p => `${reais(p.valor, 2)} em ${dataAno(p.vencimento)}`).join(', ')}</small>
              </span>
            </label>
          )}
        </div>
        <footer>
          <button className="bt" disabled={enviando || !dentro.length}>
            {enviando ? 'Salvando' : `Dar entrada em ${plural(dentro.length, 'item', 'itens')}`}
          </button>
          <button type="button" className="bt claro" onClick={() => setNota(null)}>
            Trocar arquivo
          </button>
        </footer>
      </form>
    </Gaveta>
  )
}
