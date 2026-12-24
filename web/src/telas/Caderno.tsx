// Caderno de campo: o registro do cultivo em uma folha para imprimir ou salvar em PDF.
import { ArrowLeft, Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { TIPOS_OPERACAO } from '../../../shared/esquemas.ts'
import { diasEntre } from '../../../shared/regras.ts'
import { Silhueta, Vazio } from '../comp/base.tsx'
import { foiFeita } from '../comp/operacao.tsx'
import { useDados, useIndice } from '../dados.tsx'
import { dataAno, n1, qtd } from '../formato.ts'

export default function Caderno() {
  const { id } = useParams(), { r, safra } = useDados(), ix = useIndice(), a = ix.area.get(id ?? ''), ciclos = ix.ciclos.get(id ?? '') ?? []
  const [escolhido, setEscolhido] = useState(''), k = ciclos.find((x) => x.id === escolhido) ?? ix.atual.get(id ?? ''), c = k && ix.cultura.get(k.culturaId)
  useEffect(() => {
    document.title = `Caderno de campo ${a?.nome ?? ''} | Plantcore`
  }, [a])
  if (!a || !k || !c)
    return (
      <div className="conteudo">
        <Vazio titulo="Não há cultivo para mostrar" acao={<Link className="bt" to={a ? `/talhao/${a.id}` : '/'}>Voltar</Link>}>
          O caderno de campo é montado a partir do cultivo e das operações concluídas.
        </Vazio>
      </div>
    )
  const f = r.fazendas.find((x) => x.id === a.fazendaId)!, plantio = k.plantioReal ?? k.plantioPrevisto
  const ops = r.operacoes.filter((o) => o.cultivoId === k.id && foiFeita(o)).sort((x, y) => x.concluidaEm!.localeCompare(y.concluidaEm!))
  const cargas = r.cargas.filter((x) => x.cultivoId === k.id), chuva = r.chuvas.filter((x) => x.fazendaId === f.id && x.data >= plantio && x.data <= (k.colheitaFinal ?? ix.hoje)).reduce((s, x) => s + x.mm, 0)
  const dados: [string, string][] = [
    ['Produtor', r.org.nome],
    ['Propriedade', [f.nome, f.municipio, f.uf].filter(Boolean).join(', ')],
    ...(f.car ? [['CAR', f.car] as [string, string]] : []),
    ...(f.matriculas ? [['Matrícula', f.matriculas] as [string, string]] : []),
    ['Cultura', `${c.nome}${k.variedade ? `, ${k.variedade}` : ''}`],
    ['Área plantada', `${n1(k.areaHa)} ha`],
    ['Plantio', k.plantioReal ? dataAno(k.plantioReal) : `previsto para ${dataAno(k.plantioPrevisto)}`],
    ['Colheita', k.colheitaFinal ? dataAno(k.colheitaFinal) : `prevista para ${dataAno(k.colheitaPrevista)}`],
    ...(chuva ? [['Chuva no período', `${n1(chuva)} mm`] as [string, string]] : []),
  ]
  return (
    <div className="caderno">
      <div className="caderno-barra">
        <Link className="bt claro" to={`/talhao/${a.id}`}>
          <ArrowLeft size={17} />
          Voltar ao talhão
        </Link>
        <div className="linha">
          {ciclos.length > 1 && (
            <select className="filtro" aria-label="Cultivo" value={k.id} onChange={(e) => setEscolhido(e.target.value)}>
              {ciclos.map((x) => (
                <option key={x.id} value={x.id}>
                  {ix.cultura.get(x.culturaId)?.nome}, {dataAno(x.plantioReal ?? x.plantioPrevisto)}
                </option>
              ))}
            </select>
          )}
          <button className="bt" onClick={() => print()}>
            <Printer size={17} />
            Imprimir ou salvar em PDF
          </button>
        </div>
      </div>
      <article className="caderno-folha">
        <header>
          <div>
            <p>Caderno de campo, safra {safra?.nome}</p>
            <h1>Talhão {a.nome}</h1>
          </div>
          <Silhueta area={a} cor={c.cor} tam={84} />
        </header>
        <dl>
          {dados.map(([t, d]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
        <h2>Operações realizadas</h2>
        {ops.length ? (
          <table>
            <thead>
              <tr>
                <th>Data</th>
                <th>Dias do plantio</th>
                <th>Operação</th>
                <th>Produto e lote</th>
                <th className="n">Dose</th>
                <th className="n">Quantidade</th>
                <th className="n">Área</th>
                <th>Responsável</th>
              </tr>
            </thead>
            <tbody>
              {ops.flatMap((o) => {
                const linhas = o.insumos.filter((i) => i.usado !== 0), dia = o.concluidaEm!, n = Math.max(1, linhas.length)
                return Array.from({ length: n }, (_, j) => {
                  const i = linhas[j], p = i && ix.produto.get(i.produtoId)
                  return (
                    <tr key={`${o.id}${j}`} className={j ? 'continua' : ''}>
                      {!j && (
                        <>
                          <td rowSpan={n}>{dataAno(dia)}</td>
                          <td rowSpan={n}>{diasEntre(plantio, dia.slice(0, 10))}</td>
                          <td rowSpan={n}>
                            {o.titulo}
                            <small>{TIPOS_OPERACAO[o.tipo as keyof typeof TIPOS_OPERACAO]}</small>
                          </td>
                        </>
                      )}
                      <td>
                        {p?.nome ?? 'Sem insumos'}
                        {p && (
                          <small>
                            {[p.principioAtivo, i.lotes && `lote ${i.lotes}`, p.carenciaDias && `carência de ${p.carenciaDias} dias`].filter(Boolean).join(', ')}
                          </small>
                        )}
                      </td>
                      <td className="n">{p && `${n1((i.usado ?? 0) / (o.areaFeitaHa || 1))} ${p.unidade}/ha`}</td>
                      <td className="n">{p && qtd(i.usado ?? 0, p.unidade)}</td>
                      {!j && (
                        <>
                          <td className="n" rowSpan={n}>
                            {n1(o.areaFeitaHa ?? 0)} ha
                          </td>
                          <td rowSpan={n}>
                            {ix.pessoa.get(o.operadorId ?? '')?.nome}
                            {o.maquinaId && <small>{ix.maquina.get(o.maquinaId)?.nome}</small>}
                          </td>
                        </>
                      )}
                    </tr>
                  )
                })
              })}
            </tbody>
          </table>
        ) : (
          <p>Nenhuma operação concluída neste cultivo.</p>
        )}
        {cargas.length > 0 && (
          <>
            <h2>Colheita</h2>
            <p>
              {cargas.length} cargas pesadas, {n1(k.producaoKg / 1000)} t após os descontos, {n1(k.producaoKg / c.kgSaca)} sacas de {c.kgSaca} kg, {n1(k.producaoKg / c.kgSaca / k.areaHa)} sacas por hectare.
            </p>
          </>
        )}
        <footer>
          <div>Responsável pela propriedade</div>
          <div>Responsável técnico e registro no CREA</div>
          <p>Emitido em {dataAno(ix.hoje)} por {r.usuario.nome}, pelo sistema Plantcore.</p>
        </footer>
      </article>
    </div>
  )
}
