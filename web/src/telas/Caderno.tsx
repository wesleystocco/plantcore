// Caderno de campo: o registro do cultivo em uma folha para imprimir ou salvar em PDF.
import { ArrowLeft, Printer } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { TIPOS_OPERACAO } from '../../../shared/nomes.ts'
import { diasEntre } from '../../../shared/regras.ts'
import { lerSolo } from '../../../shared/solo.ts'
import { Foto, Vazio } from '../comp/base.tsx'
import { DesenhoFazenda } from '../comp/desenho.tsx'
import { nomeOcorrencia } from '../comp/ocorrencia.tsx'
import { foiFeita } from '../comp/operacao.tsx'
import { Curvas, fotoLavoura } from '../comp/vidro.tsx'
import { ndviTxt } from '../comp/vigor.ts'
import { useDados, useIndice } from '../dados.tsx'
import { data, dataAno, fino, n0, n1, qtd } from '../formato.ts'

const DIA = 86_400_000,
  GRAVIDADE = ['', 'leve', 'moderada', 'grave']

const diaDoPlantio = (d: number) => (d === 0 ? 'no dia' : `${Math.abs(d)} ${d < 0 ? 'antes' : 'depois'}`)

export default function Caderno() {
  const { id } = useParams(),
    { r, safra } = useDados(),
    ix = useIndice(),
    a = ix.area.get(id ?? ''),
    ciclos = ix.ciclos.get(id ?? '') ?? []
  const [escolhido, setEscolhido] = useState(''),
    k = ciclos.find(x => x.id === escolhido) ?? ix.atual.get(id ?? ''),
    c = k && ix.cultura.get(k.culturaId)
  useEffect(() => {
    document.title = `Caderno de campo ${a?.nome ?? ''} | Plantcore`
  }, [a])
  if (!a || !k || !c)
    return (
      <div className="conteudo">
        <Vazio
          titulo="Não há cultivo para mostrar"
          acao={
            <Link className="bt" to={a ? `/talhao/${a.id}` : '/'}>
              Voltar
            </Link>
          }
        >
          O caderno de campo é montado a partir do cultivo e das operações concluídas.
        </Vazio>
      </div>
    )
  const f = r.fazendas.find(x => x.id === a.fazendaId)!,
    plantio = k.plantioReal ?? k.plantioPrevisto
  const ops = r.operacoes.filter(o => o.cultivoId === k.id && foiFeita(o)).sort((x, y) => x.concluidaEm!.localeCompare(y.concluidaEm!))
  const cargas = r.cargas.filter(x => x.cultivoId === k.id),
    chuva = r.chuvas
      .filter(x => x.fazendaId === f.id && x.data >= plantio && x.data <= (k.colheitaFinal ?? ix.hoje))
      .reduce((s, x) => s + x.mm, 0)
  const fim = k.colheitaFinal ?? ix.hoje,
    vigor = (ix.ndvi.get(a.id) ?? [])
      .filter(v => v.data >= plantio && v.data <= fim)
      .map(v => ({ x: Date.parse(v.data) / DIA, v: v.media })),
    dia = (x: number) => data(new Date(x * DIA).toISOString().slice(0, 10))
  const ocorrencias = r.ocorrencias
    .filter(o => o.areaId === a.id && o.em.slice(0, 10) >= plantio && o.em.slice(0, 10) <= fim)
    .sort((x, y) => x.em.localeCompare(y.em))
  const analise = r.solo.filter(s => s.areaId === a.id && s.data <= fim).sort((x, y) => y.data.localeCompare(x.data))[0],
    solo = analise && lerSolo(analise, undefined, f.uf)
  const areas = r.areas.filter(x => x.fazendaId === f.id)
  const dados: [string, string][] = [
    ['Produtor', r.org.nome],
    ['Propriedade', [f.nome, f.municipio, f.uf].filter(Boolean).join(', ')],
    ...(f.car ? [['CAR', f.car] as [string, string]] : []),
    ...(f.matriculas ? [['Matrícula', f.matriculas] as [string, string]] : []),
    ['Cultura', `${c.nome}${k.variedade ? `, ${k.variedade}` : ''}`],
    ['Área plantada', `${fino(k.areaHa)} ha`],
    ['Plantio', k.plantioReal ? dataAno(k.plantioReal) : `previsto para ${dataAno(k.plantioPrevisto)}`],
    ['Colheita', k.colheitaFinal ? dataAno(k.colheitaFinal) : `prevista para ${dataAno(k.colheitaPrevista)}`],
    ...(chuva ? [['Chuva no período', `${n1(chuva)} mm`] as [string, string]] : []),
  ]
  return (
    <div className="caderno">
      <div className="cenario" aria-hidden>
        <Foto nome={fotoLavoura(c.nome)} />
      </div>
      <div className="caderno-barra">
        <Link className="bt claro" to={`/talhao/${a.id}`}>
          <ArrowLeft size={17} />
          Voltar ao talhão
        </Link>
        <div className="linha">
          {ciclos.length > 1 && (
            <select className="filtro" aria-label="Cultivo" value={k.id} onChange={e => setEscolhido(e.target.value)}>
              {ciclos.map(x => (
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
      <article className="caderno-folha" data-tema="claro">
        <header>
          <div>
            <p>Caderno de campo, safra {safra?.nome}</p>
            <h1>Talhão {a.nome}</h1>
            <p className="caderno-resumo">
              {c.nome} em {fino(k.areaHa)} ha,{' '}
              {k.situacao === 'colhido'
                ? `${n1(k.producaoKg / c.kgSaca / k.areaHa)} sacas por hectare`
                : k.situacao === 'em_campo'
                  ? `no dia ${diasEntre(plantio, ix.hoje)} de ${diasEntre(plantio, k.colheitaPrevista)}, com meta de ${n1(k.metaScHa)} sacas por hectare`
                  : `com meta de ${n1(k.metaScHa)} sacas por hectare`}
              .
            </p>
          </div>
          <figure>
            <DesenhoFazenda areas={areas} cor={x => (x.id === a.id ? c.cor : '#d9e1d6')} marcada={a.id} />
            <figcaption>Posição na fazenda</figcaption>
          </figure>
        </header>
        <dl>
          {dados.map(([t, d]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
        {vigor.length > 2 && (
          <section>
            <h2>Vigor da lavoura por satélite</h2>
            <Curvas
              series={[{ nome: 'NDVI', cor: c.cor, pontos: vigor, fundo: true }]}
              min={0}
              max={1}
              fmt={ndviTxt}
              fmtX={dia}
              marcas={[vigor[0].x, (vigor[0].x + vigor.at(-1)!.x) / 2, vigor.at(-1)!.x]}
              altura={170}
              rotulo={`Índice de vigor de ${a.nome} no ciclo`}
            />
          </section>
        )}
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
              {ops.flatMap(o => {
                const linhas = o.insumos.filter(i => i.usado !== 0),
                  dia = o.concluidaEm!,
                  n = Math.max(1, linhas.length)
                return Array.from({ length: n }, (_, j) => {
                  const i = linhas[j],
                    p = i && ix.produto.get(i.produtoId)
                  return (
                    <tr key={`${o.id}${j}`} className={j ? 'continua' : ''}>
                      {!j && (
                        <>
                          <td rowSpan={n}>{dataAno(dia)}</td>
                          <td rowSpan={n}>{diaDoPlantio(diasEntre(plantio, dia.slice(0, 10)))}</td>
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
                            {[p.principioAtivo, i.lotes && `lote ${i.lotes}`, p.carenciaDias && `carência de ${p.carenciaDias} dias`]
                              .filter(Boolean)
                              .join(', ')}
                          </small>
                        )}
                      </td>
                      <td className="n">{p && `${fino((i.usado ?? 0) / (o.areaFeitaHa || 1))} ${p.unidade}/ha`}</td>
                      <td className="n">{p && qtd(i.usado ?? 0, p.unidade)}</td>
                      {!j && (
                        <>
                          <td className="n" rowSpan={n}>
                            {fino(o.areaFeitaHa ?? 0)} ha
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
              {cargas.length} cargas pesadas, {n1(k.producaoKg / 1000)} t após os descontos, {n1(k.producaoKg / c.kgSaca)} sacas de{' '}
              {c.kgSaca} kg, {n1(k.producaoKg / c.kgSaca / k.areaHa)} sacas por hectare.
            </p>
          </>
        )}
        {ocorrencias.length > 0 && (
          <section>
            <h2>Ocorrências e vistorias</h2>
            <table>
              <thead>
                <tr>
                  <th>Data</th>
                  <th>O que foi visto</th>
                  <th>Gravidade</th>
                  <th>Situação</th>
                  <th>Registrado por</th>
                </tr>
              </thead>
              <tbody>
                {ocorrencias.map(o => (
                  <tr key={o.id}>
                    <td>{dataAno(o.em.slice(0, 10))}</td>
                    <td>
                      {nomeOcorrencia(o)}
                      {o.descricao && <small>{o.descricao}</small>}
                    </td>
                    <td>{GRAVIDADE[o.severidade]}</td>
                    <td>{o.situacao}</td>
                    <td>{o.usuario}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        )}
        {solo && solo.leituras.length > 0 && (
          <section>
            <h2>Solo, análise de {dataAno(analise.data)}</h2>
            <dl className="caderno-solo">
              {analise.argila != null && (
                <div>
                  <dt>Argila</dt>
                  <dd>{n0(analise.argila)}%</dd>
                </div>
              )}
              {solo.leituras.map(x => (
                <div key={x.chave}>
                  <dt>{x.nome}</dt>
                  <dd>
                    {n1(x.valor)} {x.un}
                    <small>{x.classe}</small>
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}
        <footer>
          <div>Responsável pela propriedade</div>
          <div>Responsável técnico e registro no CREA</div>
          <p>
            Emitido em {dataAno(ix.hoje)} por {r.usuario.nome}, pelo sistema Plantcore.
          </p>
        </footer>
      </article>
    </div>
  )
}
