import { Download, Fuel, Plus, Wrench } from 'lucide-react'
import { useState } from 'react'
import { revisao } from '../../../shared/regras.ts'
import { BotaoSeguro, Colunas, csv, Faixa, Gaveta, Secao, Selo, Vazio } from '../comp/base.tsx'
import { Formulario } from '../comp/formulario.tsx'
import { useAgir, useDados, useIndice } from '../dados.tsx'
import { data, mes, n0, n1, plural, reais } from '../formato.ts'
import type { Maquina } from '../tipos.ts'

type Abrir = { que: 'maquina' | 'editar' | 'ver' | 'abastecer' | 'manutencao'; m?: Maquina } | null
const TIPOS = ['Trator', 'Pulverizador', 'Colhedora', 'Plantadeira', 'Distribuidor', 'Caminhão', 'Implemento', 'Outro']

function SeloRevisao({ m }: { m: Maquina }) {
  const v = revisao(m.horimetro, m.revisaoUltima, m.revisaoIntervalo)
  return v.estado === 'vencida' ? <Selo tipo="ruim">{v.faltam ? `venceu há ${n0(-v.faltam)} h` : 'vence agora'}</Selo> : v.estado === 'proxima' ? <Selo tipo="atencao">faltam {n0(v.faltam)} h</Selo> : <Selo tipo="bom">faltam {n0(v.faltam)} h</Selo>
}

export default function Maquinas() {
  const { r, pode } = useDados(), ix = useIndice(), [abrir, setAbrir] = useState<Abrir>(null)
  const mexe = pode('maquinas'), abastece = mexe || pode('executar')
  const soma = (f: (m: Maquina) => number) => r.maquinas.reduce((s, m) => s + f(m), 0), litros = soma((m) => m.litrosSafra), ha = soma((m) => (m.litrosSafra ? m.haSafra : 0))
  const vencidas = r.maquinas.filter((m) => revisao(m.horimetro, m.revisaoUltima, m.revisaoIntervalo).estado === 'vencida').length

  // Diesel dos tanques nos últimos 12 meses, mês a mês.
  const porMes = new Map<string, number>()
  for (const a of r.abastecimentos) porMes.set(a.data.slice(0, 7), (porMes.get(a.data.slice(0, 7)) ?? 0) + a.litros)
  const [ano, m0] = ix.hoje.split('-').map(Number)
  const meses = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(ano, m0 - 12 + i, 1)).toISOString().slice(0, 7))
  const baixar = () =>
    csv('maquinas', [
      ['Máquina', 'Tipo', 'Modelo', 'Ano', 'Horímetro', 'Última revisão', 'Intervalo', 'Horas na safra', 'Hectares na safra', 'Diesel na safra (L)', ...(r.veValores ? ['Custo por hora (R$)', 'Manutenção (R$)'] : [])],
      ...r.maquinas.map((m) => [m.nome, m.tipo, m.modelo, m.ano, m.horimetro, m.revisaoUltima, m.revisaoIntervalo, m.horasSafra, m.haSafra, m.litrosSafra, ...(r.veValores ? [m.custoHora, m.custoManutencao] : [])]),
    ])

  return (
    <>
      <Faixa
        foto="maquinas"
        titulo="Máquinas"
        sub="Horas, diesel e revisões de cada máquina, somados pelas operações concluídas."
        numeros={[
          [<>{n0(soma((m) => m.horasSafra))}<small>h</small></>, 'trabalhadas na safra'],
          [<>{ha ? n1(litros / ha) : 0}<small>L/ha</small></>, 'de diesel, em média'],
          [n0(vencidas), vencidas === 1 ? 'revisão vencida' : 'revisões vencidas'],
        ]}
      />
      <div className="conteudo">
        <Secao
          titulo="Frota"
          sub={r.maquinas.length ? 'Toque no nome para ver abastecimentos e manutenções.' : undefined}
          acao={
            <div className="linha quebra">
              {r.maquinas.length > 0 && (
                <button className="bt claro" onClick={baixar}>
                  <Download size={16} />
                  Baixar planilha
                </button>
              )}
              {abastece && r.maquinas.length > 0 && (
                <button className="bt claro" onClick={() => setAbrir({ que: 'abastecer' })}>
                  <Fuel size={16} />
                  Registrar abastecimento
                </button>
              )}
              {mexe && (
                <button className="bt" onClick={() => setAbrir({ que: 'maquina' })}>
                  <Plus size={17} />
                  Cadastrar máquina
                </button>
              )}
            </div>
          }
        >
          {r.maquinas.length ? (
            <div className="tab">
              <table className="empilha">
                <thead>
                  <tr>
                    <th>Máquina</th>
                    <th className="n">Horímetro</th>
                    <th>Próxima revisão</th>
                    <th className="n">Na safra</th>
                    <th className="n">Rendimento</th>
                    <th className="n">Diesel</th>
                    {r.veValores && <th className="n">Custo por hora</th>}
                  </tr>
                </thead>
                <tbody>
                  {r.maquinas.map((m) => (
                    <tr key={m.id} className="clica">
                      <td>
                        <button onClick={() => setAbrir({ que: 'ver', m })}>
                          <b>{m.nome}</b>
                          <small>{[m.modelo || m.tipo, m.ano].filter(Boolean).join(', ')}</small>
                        </button>
                      </td>
                      <td data-r="Horímetro" className="n">
                        {n0(m.horimetro)} h
                      </td>
                      <td data-r="Próxima revisão">
                        <SeloRevisao m={m} />
                        <div className="trilho revisao">
                          <i style={{ width: `${Math.min(100, Math.max(0, ((m.horimetro - m.revisaoUltima) / m.revisaoIntervalo) * 100))}%` }} />
                        </div>
                      </td>
                      <td data-r="Na safra" className="n">
                        {m.horasSafra ? (
                          <>
                            {n0(m.horasSafra)} h<small>{n0(m.haSafra)} ha</small>
                          </>
                        ) : (
                          ''
                        )}
                      </td>
                      <td data-r="Rendimento" className="n">
                        {m.horasSafra ? `${n1(m.haSafra / m.horasSafra)} ha/h` : ''}
                      </td>
                      <td data-r="Diesel" className="n">
                        {m.litrosSafra && m.haSafra ? (
                          <>
                            {n1(m.litrosSafra / m.haSafra)} L/ha<small>{n1(m.litrosSafra / m.horasSafra)} L/h</small>
                          </>
                        ) : (
                          ''
                        )}
                      </td>
                      {r.veValores && (
                        <td data-r="Custo por hora" className="n">
                          {reais(m.custoHora)}
                          {!!m.custoManutencao && <small>{reais(m.custoManutencao)} em oficina</small>}
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <Vazio titulo="Nenhuma máquina cadastrada">Com o horímetro e o custo por hora, cada operação já calcula o custo da máquina e avisa quando a revisão está perto.</Vazio>
          )}
        </Secao>
        {r.abastecimentos.length > 0 && (
          <Secao titulo="Diesel por mês" sub="Litros colocados nos tanques nos últimos 12 meses.">
            <div className="folha rola">
              <Colunas itens={meses.map((k) => ({ nome: `${mes(`${k}-15`)}${k.endsWith('-01') ? ` ${k.slice(2, 4)}` : ''}`, v: porMes.get(k) ?? 0, txt: porMes.has(k) ? n0(porMes.get(k)!) : '', cor: 'var(--folha)', dica: `${mes(`${k}-15`)} de ${k.slice(0, 4)}\n${n0(porMes.get(k) ?? 0)} litros` }))} />
            </div>
          </Secao>
        )}
      </div>
      {abrir?.que === 'maquina' && <FormMaquina fechar={() => setAbrir(null)} />}
      {abrir?.que === 'editar' && <FormMaquina m={abrir.m} fechar={() => setAbrir(null)} />}
      {abrir?.que === 'ver' && <VerMaquina m={ix.maquina.get(abrir.m!.id) ?? abrir.m!} abrir={setAbrir} />}
      {abrir?.que === 'abastecer' && <FormAbastecer m={abrir.m} fechar={() => setAbrir(null)} />}
      {abrir?.que === 'manutencao' && <FormManutencao m={abrir.m!} fechar={() => setAbrir(null)} />}
    </>
  )
}

function VerMaquina({ m, abrir }: { m: Maquina; abrir(a: Abrir): void }) {
  const { r, pode } = useDados(), { agir } = useAgir(), mexe = pode('maquinas')
  const tanques = r.abastecimentos.filter((a) => a.maquinaId === m.id), oficina = r.manutencoes.filter((x) => x.maquinaId === m.id)
  return (
    <Gaveta titulo={m.nome} sub={[m.tipo, m.modelo, m.ano].filter(Boolean).join(', ')} fechar={() => abrir(null)}>
      <div className="meio pilha-v">
        <dl className="pares">
          <div>
            <dt>Horímetro</dt>
            <dd>{n0(m.horimetro)} h</dd>
          </div>
          <div>
            <dt>Próxima revisão</dt>
            <dd>
              em {n0(m.revisaoUltima + m.revisaoIntervalo)} h <SeloRevisao m={m} />
            </dd>
          </div>
        </dl>
        <div className="linha quebra">
          {(mexe || pode('executar')) && (
            <button className="bt claro" onClick={() => abrir({ que: 'abastecer', m })}>
              <Fuel size={16} />
              Abastecer
            </button>
          )}
          {mexe && (
            <button className="bt claro" onClick={() => abrir({ que: 'manutencao', m })}>
              <Wrench size={16} />
              Registrar manutenção
            </button>
          )}
        </div>
        <div>
          <h3>Manutenções</h3>
          {oficina.length ? (
            <ul className="lista-simples">
              {oficina.slice(0, 20).map((x) => (
                <li key={x.id}>
                  <div className="cresce">
                    {x.descricao}
                    <small>
                      {x.tipo === 'revisao' ? 'Revisão' : 'Conserto'} em {data(x.data)}, com {n0(x.horimetro)} h
                    </small>
                  </div>
                  {r.veValores && reais(x.custo)}
                  {mexe && (
                    <BotaoSeguro className="link fraco" confirmar="Excluir?" fazer={async () => { await agir('manutencaoExcluir', { id: x.id }, 'Manutenção', 'Manutenção excluída.') }}>
                      Excluir
                    </BotaoSeguro>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="fraco">Nenhuma registrada.</p>
          )}
        </div>
        <div>
          <h3>Abastecimentos</h3>
          {tanques.length ? (
            <ul className="lista-simples">
              {tanques.slice(0, 20).map((x) => (
                <li key={x.id}>
                  <div className="cresce">
                    {n0(x.litros)} L
                    <small>
                      {data(x.data)}, com {n0(x.horimetro)} h
                    </small>
                  </div>
                  {r.veValores && !!x.custoTotal && reais(x.custoTotal)}
                  {mexe && (
                    <BotaoSeguro className="link fraco" confirmar="Excluir?" fazer={async () => { await agir('abastecimentoExcluir', { id: x.id }, 'Abastecimento', 'Abastecimento excluído.') }}>
                      Excluir
                    </BotaoSeguro>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <p className="fraco">Nenhum registrado.</p>
          )}
        </div>
      </div>
      <footer>
        {mexe && (
          <button className="bt" onClick={() => abrir({ que: 'editar', m })}>
            Editar máquina
          </button>
        )}
        <button className="bt claro" onClick={() => abrir(null)}>
          Fechar
        </button>
      </footer>
    </Gaveta>
  )
}

function FormMaquina({ m, fechar }: { m?: Maquina; fechar(): void }) {
  return (
    <Formulario
      acao={m ? 'maquinaEditar' : 'maquina'}
      titulo={m ? `Editar ${m.nome}` : 'Cadastrar máquina'}
      botao={m ? 'Salvar' : 'Cadastrar máquina'}
      feito={m ? 'Máquina salva.' : 'Máquina cadastrada.'}
      fechar={fechar}
      inicial={m ?? { tipo: 'Trator', revisaoIntervalo: 250, revisaoUltima: 0 }}
      montar={(v) => ({ ...v, custoHora: v.custoHora ?? 0, revisaoUltima: v.revisaoUltima ?? v.horimetro })}
      campos={[
        { k: 'nome', rotulo: 'Nome', dica: 'Como a equipe chama: Trator 2, Colhedora nova.' },
        { k: 'tipo', rotulo: 'Tipo', tipo: 'escolha', opcoes: [...new Set([...TIPOS, ...(m ? [m.tipo] : [])])].map((t) => [t, t]), meia: true },
        { k: 'modelo', rotulo: 'Marca e modelo', meia: true, opcional: true },
        { k: 'ano', rotulo: 'Ano', tipo: 'numero', meia: true, opcional: true },
        { k: 'horimetro', rotulo: 'Horímetro atual', tipo: 'numero', sufixo: 'h', meia: true },
        { k: 'revisaoIntervalo', rotulo: 'Revisão a cada', tipo: 'numero', sufixo: 'h', meia: true },
        { k: 'revisaoUltima', rotulo: 'Última revisão com', tipo: 'numero', sufixo: 'h', meia: true, opcional: true },
        { k: 'custoHora', rotulo: 'Custo por hora, sem diesel', tipo: 'numero', sufixo: 'R$', opcional: true, dica: 'Depreciação, seguro e manutenção. Se não souber, use o valor que cobraria pelo serviço.' },
      ]}
      perigo={m && { acao: 'maquinaExcluir', rotulo: 'Excluir máquina', confirmar: 'Tocar de novo para excluir', feito: 'Máquina excluída.' }}
    />
  )
}
function FormAbastecer({ m, fechar }: { m?: Maquina; fechar(): void }) {
  const { r } = useDados(), ix = useIndice(), ultimo = r.abastecimentos.find((a) => a.custoTotal), litro = ultimo ? ultimo.custoTotal! / ultimo.litros : 0
  return (
    <Formulario
      acao="abastecimento"
      titulo="Registrar abastecimento"
      sub={m?.nome}
      botao="Registrar abastecimento"
      feito="Abastecimento registrado."
      fechar={fechar}
      inicial={{ maquinaId: m?.id ?? '', data: ix.hoje, horimetro: m?.horimetro }}
      montar={(v) => ({ ...v, custoTotal: v.custoTotal ?? Math.round(v.litros * litro * 100) / 100, horimetro: v.horimetro ?? ix.maquina.get(v.maquinaId)?.horimetro ?? 0 })}
      campos={[
        { k: 'maquinaId', rotulo: 'Máquina', tipo: 'escolha', opcoes: r.maquinas.map((x) => [x.id, x.nome]), quando: () => !m },
        { k: 'data', rotulo: 'Data', tipo: 'data', meia: true },
        { k: 'litros', rotulo: 'Litros', tipo: 'numero', sufixo: 'L', meia: true },
        { k: 'horimetro', rotulo: 'Horímetro', tipo: 'numero', sufixo: 'h', meia: true, opcional: true },
        ...(r.veValores ? [{ k: 'custoTotal', rotulo: 'Valor total', tipo: 'numero' as const, sufixo: 'R$', meia: true, opcional: true, dica: litro ? `Em branco usa ${reais(litro, 2)} por litro, do último abastecimento.` : undefined }] : []),
      ]}
    />
  )
}
function FormManutencao({ m, fechar }: { m: Maquina; fechar(): void }) {
  const ix = useIndice()
  return (
    <Formulario
      acao="manutencao"
      titulo="Registrar manutenção"
      sub={m.nome}
      botao="Registrar manutenção"
      feito="Manutenção registrada."
      fechar={fechar}
      inicial={{ maquinaId: m.id, tipo: 'revisao', data: ix.hoje, horimetro: m.horimetro }}
      montar={(v) => ({ ...v, custo: v.custo ?? 0 })}
      campos={[
        { k: 'tipo', rotulo: 'Tipo', tipo: 'escolha', opcoes: [['revisao', 'Revisão programada'], ['conserto', 'Conserto']], meia: true },
        { k: 'data', rotulo: 'Data', tipo: 'data', meia: true },
        { k: 'horimetro', rotulo: 'Horímetro', tipo: 'numero', sufixo: 'h', meia: true },
        { k: 'custo', rotulo: 'Custo', tipo: 'numero', sufixo: 'R$', meia: true, opcional: true },
        { k: 'descricao', rotulo: 'O que foi feito', tipo: 'longo', dica: 'Exemplo: óleo do motor, filtros e graxa.' },
      ]}
      previa={(v) => (v.tipo === 'revisao' ? <p className="recado">A próxima revisão passa para {plural((v.horimetro || 0) + m.revisaoIntervalo, 'hora', 'horas')}.</p> : null)}
    />
  )
}
