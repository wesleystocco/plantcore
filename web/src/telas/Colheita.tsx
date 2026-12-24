import { Check, Download, PackageCheck, Pencil, Plus, Scale, TriangleAlert } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { classificarCarga, diasEntre, somarDias } from '../../../shared/regras.ts'
import { BotaoSeguro, Colunas, csv, Faixa, Gaveta, Pilha, Secao, Selo, Silhueta, useDica, Vazio } from '../comp/base.tsx'
import { Comeco, Convite } from '../comp/comeco.tsx'
import { EncerrarCultivo } from '../comp/cultivo.tsx'
import { Formulario } from '../comp/formulario.tsx'
import { DesenhoSilo } from '../comp/silo.tsx'
import { Anel, CartaoFoto, fotoCultura, Medida } from '../comp/vidro.tsx'
import { useAgir, useDados, useIndice } from '../dados.tsx'
import { data, dataAno, n0, n1, plural, quando, reais, reaisCurto } from '../formato.ts'
import type { Contrato, Cultivo, Cultura, Retrato } from '../tipos.ts'

type Silo = Retrato['silos'][number]
type Abrir =
  | { que: 'carga' }
  | { que: 'silo'; s?: Silo }
  | { que: 'contrato'; t?: Contrato }
  | { que: 'entrega' | 'entregas'; t: Contrato }
  | { que: 'encerrar'; k: Cultivo }
  | null
const POR_VEZ = 12
/** Menos que isso é sobra de arredondamento, não grão guardado. */
const RESTO_KG = 60
const noSilo = (s: Silo) => s.graos.reduce((t, g) => t + g.kg, 0)

export default function Colheita() {
  const { r, tudo, safra, pode } = useDados(),
    ix = useIndice(),
    { agir } = useAgir(),
    [abrir, setAbrir] = useState<Abrir>(null),
    [mostrar, setMostrar] = useState(POR_VEZ)
  const mexe = pode('colheita'),
    vende = r.veValores,
    kg = r.cargas.reduce((s, c) => s + c.pesoFinal, 0),
    colhidos = r.cultivos.filter(k => k.producaoKg > 0)
  const guardado = r.silos.reduce((s, x) => s + noSilo(x), 0),
    capacidade = r.silos.reduce((s, x) => s + x.capacidadeT * 1000, 0)
  const desconto = r.cargas.reduce((s, c) => s + c.pesoLiquido - c.pesoFinal, 0),
    liquido = r.cargas.reduce((s, c) => s + c.pesoLiquido, 0)
  const podePesar = mexe && r.silos.length > 0 && r.cultivos.some(k => k.situacao === 'em_campo' || k.situacao === 'colhido')
  const naFrente = r.cultivos
    .filter(k => k.situacao === 'em_campo')
    .sort((a, b) => +(b.producaoKg > 0) - +(a.producaoKg > 0) || a.colheitaPrevista.localeCompare(b.colheitaPrevista))
  const espaco = capacidade > 0 && naFrente.length > 0 && <Espaco ks={tudo.cultivos} guardado={guardado} capacidade={capacidade} />
  const novata = !r.silos.length && !r.cargas.length && !r.contratos.length
  const baixar = () =>
    csv(`cargas-${safra?.nome.replace('/', '-') ?? ''}`, [
      [
        'Romaneio',
        'Data',
        'Talhão',
        'Cultura',
        'Silo',
        'Placa',
        'Motorista',
        'Peso bruto (kg)',
        'Tara (kg)',
        'Peso líquido (kg)',
        'Umidade (%)',
        'Impureza (%)',
        'Peso final (kg)',
      ],
      ...r.cargas.map(c => {
        const k = ix.cultivo.get(c.cultivoId)
        return [
          c.numero,
          c.data,
          ix.area.get(k?.areaId ?? '')?.nome,
          ix.cultura.get(k?.culturaId ?? '')?.nome,
          r.silos.find(s => s.id === c.siloId)?.nome,
          c.placa,
          c.motorista,
          c.pesoBruto,
          c.tara,
          c.pesoLiquido,
          c.umidade,
          c.impureza,
          c.pesoFinal,
        ]
      }),
    ])

  return (
    <>
      <Faixa
        foto="colheita"
        titulo="Colheita"
        sub="Da balança ao contrato: cada carga vira produtividade do talhão, saldo do silo e receita."
        numeros={[
          [
            <>
              {n0(kg / 1000)}
              <small>t</small>
            </>,
            'colhidas na safra',
          ],
          [
            <>
              {n0(guardado / 1000)}
              <small>t</small>
            </>,
            'guardadas nos silos',
          ],
          [`${n1(liquido ? (desconto / liquido) * 100 : 0)} %`, 'de desconto médio'],
        ]}
      />
      <div className="conteudo">
        {novata ? (
          <>
            <Comeco
              titulo="Para onde vai a colheita?"
              texto="Comece pelo destino. Cada carga pesada mostra na hora quantas sacas o talhão deu, o que está guardado e o que falta vender."
              itens={[
                {
                  titulo: 'Silo ou cooperativa',
                  foto: 'silos',
                  texto: 'Para onde a colheita vai e quanto ainda cabe.',
                  tocar: mexe ? () => setAbrir({ que: 'silo' }) : undefined,
                },
                {
                  titulo: 'Contrato de venda',
                  foto: 'cultura-soja',
                  texto: 'Sacas, preço e prazo de entrega.',
                  tocar: vende && r.safraId ? () => setAbrir({ que: 'contrato' }) : undefined,
                },
                { titulo: 'Carga na balança', foto: 'maquina-caminhao', texto: 'Peso, umidade e impureza, depois de cadastrar o silo.' },
              ]}
              acao={
                mexe && (
                  <button className="bt" onClick={() => setAbrir({ que: 'silo' })}>
                    <Plus size={16} />
                    Cadastrar silo
                  </button>
                )
              }
            />
            {naFrente.length > 0 && (
              <div className="duas">
                <PelaFrente ks={naFrente} />
                <div>
                  <Proxima k={naFrente[0]} />
                </div>
              </div>
            )}
          </>
        ) : (
          <>
            <div className={naFrente.length ? 'duas' : undefined}>
              <div className="coluna">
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
                      {r.silos.map(s => (
                        <FichaSilo key={s.id} s={s} editar={mexe ? () => setAbrir({ que: 'silo', s }) : undefined} />
                      ))}
                      {mexe && r.silos.length === 1 && (
                        <Convite
                          foto="silos"
                          titulo="Outro destino"
                          texto="Armazém de terceiros, cooperativa ou um segundo silo."
                          tocar={() => setAbrir({ que: 'silo' })}
                        />
                      )}
                    </div>
                  ) : (
                    <Vazio
                      foto="silos"
                      titulo="Nenhum silo cadastrado"
                      acao={
                        mexe && (
                          <button className="bt" onClick={() => setAbrir({ que: 'silo' })}>
                            <Plus size={16} />
                            Cadastrar silo
                          </button>
                        )
                      }
                    >
                      Cadastre o silo, o armazém ou a cooperativa para onde a colheita vai.
                    </Vazio>
                  )}
                </Secao>
                {r.silos.length <= 2 && espaco}
              </div>
              {naFrente.length > 0 && (
                <div>
                  <Proxima k={naFrente[0]} />
                  {espaco && r.silos.length > 2 && espaco}
                </div>
              )}
            </div>

            {r.cargas.length > 0 && (
              <div className="duas iguais">
                <Recebimento />
                <Qualidade />
              </div>
            )}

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
                    <table className="empilha tres cargas">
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
                        {r.cargas.slice(0, mostrar).map(c => {
                          const k = ix.cultivo.get(c.cultivoId),
                            cult = ix.cultura.get(k?.culturaId ?? ''),
                            a = ix.area.get(k?.areaId ?? '')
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
                              <td data-r="Destino">{r.silos.find(s => s.id === c.siloId)?.nome}</td>
                              <td data-r="Peso líquido" className="n">
                                {n0(c.pesoLiquido)} kg
                              </td>
                              <td data-r="Umidade" className="n">
                                {n1(c.umidade)} %
                              </td>
                              <td data-r="Impureza" className="n">
                                {n1(c.impureza)} %
                              </td>
                              <td data-r="Peso final" className="n no-alto">
                                <b>{n0(c.pesoFinal)} kg</b>
                                <small>{n1(c.pesoFinal / (cult?.kgSaca ?? 60))} sc</small>
                              </td>
                              {mexe && (
                                <td className="n">
                                  {!c.pendente && (
                                    <BotaoSeguro
                                      className="link fraco"
                                      confirmar="Excluir?"
                                      fazer={async () => {
                                        await agir('cargaExcluir', { id: c.id }, 'Carga', `Carga nº ${c.numero} excluída.`)
                                      }}
                                    >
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
                    <button className="bt claro mais-itens" onClick={() => setMostrar(mostrar + POR_VEZ * 2)}>
                      Mostrar mais {Math.min(POR_VEZ * 2, r.cargas.length - mostrar)}
                    </button>
                  )}
                </>
              ) : (
                <Vazio foto="maquina-caminhao" titulo="Nenhuma carga pesada nesta safra">
                  {r.silos.length
                    ? 'Informe peso bruto, tara, umidade e impureza. O desconto e as sacas são calculados na hora.'
                    : 'Cadastre primeiro um silo ou destino.'}
                </Vazio>
              )}
            </Secao>

            {colhidos.length > 0 && (
              <Secao titulo="Produtividade por talhão" sub="Sacas por hectare já pesadas. O traço marca a meta.">
                <Produtividade ks={colhidos} encerrar={k => setAbrir({ que: 'encerrar', k })} />
              </Secao>
            )}
            {vende && <Vendas abrir={setAbrir} />}
          </>
        )}
      </div>

      {abrir?.que === 'carga' && <FormCarga fechar={() => setAbrir(null)} />}
      {abrir?.que === 'silo' && <FormSilo s={abrir.s} fechar={() => setAbrir(null)} />}
      {abrir?.que === 'contrato' && <FormContrato t={abrir.t} fechar={() => setAbrir(null)} />}
      {abrir?.que === 'entrega' && <FormEntrega t={abrir.t} fechar={() => setAbrir(null)} />}
      {abrir?.que === 'entregas' && <Entregas t={r.contratos.find(t => t.id === abrir.t.id) ?? abrir.t} fechar={() => setAbrir(null)} />}
      {abrir?.que === 'encerrar' && <EncerrarCultivo k={abrir.k} fechar={() => setAbrir(null)} />}
    </>
  )
}

function FichaSilo({ s, editar }: { s: Silo; editar?(): void }) {
  const ix = useIndice(),
    graos = s.graos.filter(g => g.kg >= RESTO_KG).map(g => ({ ...g, c: ix.cultura.get(g.culturaId) })),
    cheio = graos.reduce((t, g) => t + g.kg, 0) / 1000
  return (
    <figure className="silo">
      <DesenhoSilo
        rotulo={s.nome}
        capacidadeKg={s.capacidadeT * 1000}
        camadas={graos.map(g => ({ nome: g.c?.nome ?? '', cor: g.c?.cor ?? '#999', kg: g.kg }))}
      />
      <figcaption>
        <div className="linha entre">
          <b>{s.nome}</b>
          {editar && (
            <button className="link fraco" onClick={editar}>
              Editar
            </button>
          )}
        </div>
        <p className="numero-grande">
          {n0((cheio / s.capacidadeT) * 100)}
          <small>%</small>
        </p>
        <p>
          {n0(cheio)} de {n0(s.capacidadeT)} t
        </p>
        <ul className="legenda">
          {graos.map(g => (
            <li key={g.culturaId}>
              <i className="ponto" style={{ background: g.c?.cor }} />
              {g.c?.nome}
              <span>{n0(g.kg / (g.c?.kgSaca ?? 60))} sc</span>
            </li>
          ))}
          {!graos.length && <li>Pronto para receber</li>}
        </ul>
        {cheio > s.capacidadeT && <p className="neg">Acima da capacidade</p>}
      </figcaption>
    </figure>
  )
}

/** O que vem pela frente: o próximo talhão a colher, com quanto deve render. */
/** Antes da primeira carga: o que a meta promete, para já pensar em espaço e em venda. */
function PelaFrente({ ks }: { ks: Cultivo[] }) {
  const { r } = useDados(),
    ix = useIndice(),
    sacas = (k: Cultivo) => k.metaScHa * k.areaHa,
    kg = (k: Cultivo) => sacas(k) * (ix.cultura.get(k.culturaId)?.kgSaca ?? 60)
  const total = ks.reduce((s, k) => s + kg(k), 0),
    valor = ks.reduce((s, k) => s + sacas(k) * ix.preco(k.culturaId), 0)
  return (
    <Secao titulo="O que vem pela frente" sub="Pela meta de cada cultivo em campo.">
      <dl className="miolo frente-numeros">
        <div>
          <dd className="numero-grande">
            {n0(total / 1000)}
            <small>t</small>
          </dd>
          <dt>para guardar ou entregar</dt>
        </div>
        <div>
          <dd className="numero-grande">
            {n0(ks.reduce((s, k) => s + sacas(k), 0))}
            <small>sacas</small>
          </dd>
          <dt>para vender</dt>
        </div>
        {r.veValores && valor > 0 && (
          <div>
            <dd className="numero-grande">{reaisCurto(valor)}</dd>
            <dt>ao preço de hoje</dt>
          </div>
        )}
      </dl>
      <ul className="lista">
        {ks.slice(0, 5).map(k => {
          const a = ix.area.get(k.areaId),
            c = ix.cultura.get(k.culturaId)
          return (
            <li key={k.id}>
              <Silhueta area={a} cor={c?.cor ?? '#999'} tam={38} />
              <Link to={`/talhao/${k.areaId}`} className="cresce">
                <b>{a?.nome}</b>
                <div className="fraco">
                  {c?.nome}, meta de {n1(k.metaScHa)} sc/ha
                </div>
              </Link>
              <div className="prod-valor" style={{ whiteSpace: 'nowrap' }}>
                <b>{n0(kg(k) / 1000)} t</b>
                <div className="fraco">a partir de {data(k.colheitaPrevista)}</div>
              </div>
            </li>
          )
        })}
      </ul>
    </Secao>
  )
}

function Proxima({ k }: { k: Cultivo }) {
  const ix = useIndice(),
    c = ix.cultura.get(k.culturaId),
    a = ix.area.get(k.areaId),
    dias = diasEntre(ix.hoje, k.colheitaPrevista),
    esperado = k.metaScHa * k.areaHa * (c?.kgSaca ?? 60),
    colhendo = k.producaoKg > 0
  return (
    <CartaoFoto foto={fotoCultura(c?.nome)} para={`/talhao/${k.areaId}`} className="proxima">
      <span className="entre">
        <span>{colhendo ? 'Colhendo agora' : dias > 0 ? 'Próxima a colher' : 'No ponto de colher'}</span>
        <Silhueta area={a} cor="#fff" tam={42} />
      </span>
      <span>
        <b>
          {c?.nome}, {a?.nome}
        </b>
        <span className="linha quebra">
          <Medida>
            {colhendo
              ? `${n0(k.producaoKg / 1000)} t já pesadas`
              : dias > 0
                ? `a partir de ${data(k.colheitaPrevista)}, em ${plural(dias, 'dia', 'dias')}`
                : `previsto ${quando(k.colheitaPrevista)}`}
          </Medida>
          <Medida>{colhendo ? `de ${n0(esperado / 1000)} t esperadas` : `${n0(esperado / 1000)} t esperadas`}</Medida>
        </span>
      </span>
    </CartaoFoto>
  )
}

/** Compara o que falta colher com o espaço livre, para decidir a tempo se vende antes ou aluga armazém. */
function Espaco({ ks, guardado, capacidade }: { ks: Cultivo[]; guardado: number; capacidade: number }) {
  const ix = useIndice(),
    dica = useDica()
  const falta = ks
    .filter(k => k.situacao === 'em_campo')
    .reduce((s, k) => s + Math.max(0, k.metaScHa * k.areaHa * (ix.cultura.get(k.culturaId)?.kgSaca ?? 60) - k.producaoKg), 0)
  const livre = Math.max(0, capacidade - guardado),
    cabe = Math.min(falta, livre),
    sobra = falta - livre,
    escala = Math.max(capacidade, guardado + falta),
    t = (v: number) => `${n0(v / 1000)} t`
  return (
    <Secao titulo="Cabe o que falta colher?">
      <div className="miolo espaco">
        <p className="linha">
          <span className="numero-grande">
            {n0(falta / 1000)}
            <small>t por colher</small>
          </span>
        </p>
        <div
          className="espaco-barra"
          role="img"
          aria-label={`${t(guardado)} guardadas, ${t(cabe)} por colher que cabem${sobra > 0 ? ` e ${t(sobra)} sem lugar` : ''}`}
        >
          <i style={{ flex: guardado / escala }} className="tem" {...dica(`Já guardado\n${t(guardado)}`)} />
          <i style={{ flex: cabe / escala }} className="vem" {...dica(`Por colher e com lugar\n${t(cabe)}`)} />
          {sobra > 0 ? (
            <i style={{ flex: sobra / escala }} className="fora" {...dica(`Por colher e sem lugar\n${t(sobra)}`)} />
          ) : (
            <i style={{ flex: (livre - falta) / escala }} />
          )}
        </div>
        <ul className="legenda">
          <li>
            <i className="ponto tem" />
            Já guardado<span>{t(guardado)}</span>
          </li>
          <li>
            <i className="ponto vem" />
            Por colher, com lugar<span>{t(cabe)}</span>
          </li>
          {sobra > 0 && (
            <li>
              <i className="ponto fora" />
              Por colher, sem lugar<span>{t(sobra)}</span>
            </li>
          )}
        </ul>
        {sobra > 0 ? (
          <p className="recado atencao">
            <TriangleAlert size={17} aria-hidden /> Entregue uma parte antes da colheita ou reserve {t(sobra)} em outro armazém.
          </p>
        ) : (
          <p className="recado">
            <Check size={17} aria-hidden /> Cabe tudo e ainda sobram {t(-sobra)}.
          </p>
        )}
      </div>
    </Secao>
  )
}

/** Toneladas que entraram em cada semana, da primeira carga até a última. */
function Recebimento() {
  const { r } = useDados(),
    ix = useIndice(),
    datas = r.cargas.map(c => c.data).sort(),
    fim = datas.at(-1)!,
    total = Math.min(14, Math.floor(diasEntre(datas[0], fim) / 7) + 1)
  const inicio = total === 14 ? somarDias(fim, -14 * 7 + 1) : datas[0]
  const semanas = Array.from({ length: total }, (_, i) => {
    const de = somarDias(inicio, i * 7),
      ate = somarDias(de, 6),
      l = r.cargas.filter(c => c.data >= de && c.data <= ate),
      soma = new Map<string, number>()
    for (const c of l) {
      const id = ix.cultivo.get(c.cultivoId)?.culturaId ?? ''
      soma.set(id, (soma.get(id) ?? 0) + c.pesoFinal / 1000)
    }
    const partes = r.culturas.filter(c => soma.has(c.id)).map(c => ({ nome: c.nome, v: soma.get(c.id)!, cor: c.cor })),
      v = partes.reduce((s, p) => s + p.v, 0)
    return {
      nome: data(de),
      v,
      txt: v ? n0(v) : '',
      cor: partes[0]?.cor ?? '',
      partes,
      dica: `${data(de)} a ${data(ate)}\n${partes.map(p => `${p.nome}: ${n0(p.v)} t`).join('\n') || 'Nada entrou'}\n${plural(l.length, 'carga', 'cargas')}`,
    }
  })
  const usadas = r.culturas.filter(c => semanas.some(s => s.partes.some(p => p.nome === c.nome)))
  return (
    <Secao titulo="Entrada por semana" sub="Toneladas já com desconto de umidade e impureza.">
      <div className="miolo encosta">
        <Colunas itens={semanas} altura={230} />
        {usadas.length > 1 && (
          <ul className="legenda deitada">
            {usadas.map(c => (
              <li key={c.id}>
                <i className="ponto" style={{ background: c.cor }} />
                {c.nome}
              </li>
            ))}
          </ul>
        )}
      </div>
    </Secao>
  )
}

/** Umidade de cada cultura: a faixa vai da carga mais seca à mais úmida, e a marca é o padrão da balança. */
function Qualidade() {
  const { r } = useDados(),
    ix = useIndice(),
    dica = useDica(),
    MIN = 8,
    MAX = 24,
    x = (v: number) => `${((Math.max(MIN, Math.min(MAX, v)) - MIN) / (MAX - MIN)) * 100}%`
  const linhas = r.culturas.flatMap(c => {
    const l = r.cargas.filter(g => ix.cultivo.get(g.cultivoId)?.culturaId === c.id),
      peso = l.reduce((s, g) => s + g.pesoLiquido, 0)
    if (!peso) return []
    const media = (f: (g: (typeof l)[number]) => number) => l.reduce((s, g) => s + f(g) * g.pesoLiquido, 0) / peso
    const perdido = l.reduce((s, g) => s + g.pesoLiquido - g.pesoFinal, 0)
    return [
      {
        c,
        perdido,
        media: media(g => g.umidade),
        impureza: media(g => g.impureza),
        min: Math.min(...l.map(g => g.umidade)),
        max: Math.max(...l.map(g => g.umidade)),
        acima: l.filter(g => g.umidade > c.umidadePadrao).length,
        n: l.length,
        desconto: (perdido / peso) * 100,
      },
    ]
  })
  const perdido = linhas.reduce((s, x) => s + x.perdido, 0),
    valor = r.veValores ? linhas.reduce((s, x) => s + (x.perdido / x.c.kgSaca) * (ix.preco(x.c.id) ?? 0), 0) : 0
  return (
    <Secao
      titulo="Umidade na balança"
      sub="A faixa mostra da carga mais seca à mais úmida. O traço é o padrão, e passar dele vira desconto."
    >
      <ul className="lista umidades">
        {linhas.map(({ c, media, impureza, min, max, acima, n, desconto }) => (
          <li key={c.id}>
            <div className="entre">
              <span className="linha">
                <i className="ponto" style={{ background: c.cor }} />
                <b>{c.nome}</b>
              </span>
              <span>
                <b>{n1(media)} %</b> em média
              </span>
            </div>
            <div
              className="umidade"
              {...dica(`${c.nome}\nDe ${n1(min)} % a ${n1(max)} %, média de ${n1(media)} %\nPadrão de ${n1(c.umidadePadrao)} %`)}
            >
              <i style={{ left: x(min), right: `calc(100% - ${x(max)})`, background: c.cor }} />
              <u style={{ left: x(c.umidadePadrao) }} />
              <em style={{ left: x(media) }} />
            </div>
            <small>
              {acima ? `${acima} de ${plural(n, 'carga', 'cargas')} acima do padrão` : 'Todas as cargas dentro do padrão'}, impureza de{' '}
              {n1(impureza)} %, desconto de {n1(desconto)} %
            </small>
          </li>
        ))}
      </ul>
      {perdido > 0 && (
        <div className="miolo encosta">
          <p className="recado">
            Os descontos tiraram {n1(perdido / 1000)} t da safra{valor > 0 && `, cerca de ${reaisCurto(valor)}`}. Colher mais perto do
            padrão reduz essa perda.
          </p>
        </div>
      )}
    </Secao>
  )
}

function Produtividade({ ks, encerrar }: { ks: Cultivo[]; encerrar(k: Cultivo): void }) {
  const { pode } = useDados(),
    ix = useIndice(),
    linhas = ks
      .map(k => ({ k, c: ix.cultura.get(k.culturaId)!, v: k.producaoKg / ix.cultura.get(k.culturaId)!.kgSaca / k.areaHa }))
      .sort((a, b) => a.c.nome.localeCompare(b.c.nome) || b.v - a.v)
  // Cada cultura tem a sua escala: milho e soja não se comparam em sacas.
  const max = new Map<string, number>()
  for (const { k, v } of linhas) max.set(k.culturaId, Math.max(max.get(k.culturaId) ?? 0, v, k.metaScHa))
  return (
    <ul className="lista produtividade">
      {linhas.map(({ k, c, v }) => {
        const a = ix.area.get(k.areaId),
          m = max.get(k.culturaId)! * 1.02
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
            <div className="prod-fim">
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
            </div>
          </li>
        )
      })}
    </ul>
  )
}

// ───────────── Venda ─────────────
function saldos(r: Retrato, c: Cultura) {
  const ks = r.cultivos.filter(k => k.culturaId === c.id),
    colhido = ks.reduce((s, k) => s + k.producaoKg, 0) / c.kgSaca
  const porColher = ks
    .filter(k => k.situacao === 'em_campo' || k.situacao === 'planejado')
    .reduce((s, k) => s + Math.max(0, k.metaScHa * k.areaHa - k.producaoKg / c.kgSaca), 0)
  const vendido = r.contratos.filter(t => t.culturaId === c.id).reduce((s, t) => s + t.sacas, 0)
  return { colhido, porColher, vendido, livre: colhido + porColher - vendido }
}
function Vendas({ abrir }: { abrir(a: Abrir): void }) {
  // Contratos são da empresa: a conta usa todas as fazendas.
  const { r, tudo } = useDados(),
    ix = useIndice(),
    dica = useDica()
  const linhas = r.culturas.map(c => ({ c, ...saldos(tudo, c) })).filter(x => x.colhido || x.porColher || x.vendido)
  return (
    <>
      <Secao
        solta
        titulo="Contratos de venda"
        sub={
          r.contratos.length ? `${reaisCurto(r.contratos.reduce((s, t) => s + t.sacas * t.precoSc, 0))} contratados nesta safra` : undefined
        }
        acao={
          r.safraId ? (
            <button className="bt" onClick={() => abrir({ que: 'contrato' })}>
              <Plus size={16} />
              Registrar contrato
            </button>
          ) : undefined
        }
      >
        {r.contratos.length ? (
          <div className="contratos">
            {r.contratos.map(t => {
              const c = ix.cultura.get(t.culturaId),
                falta = t.sacas - t.entregue,
                dias = diasEntre(ix.hoje, t.entregaAte),
                aberto = falta > 0.5
              return (
                <CartaoFoto key={t.id} foto={fotoCultura(c?.nome)} className="contrato">
                  <div className="entre">
                    <b>{t.comprador}</b>
                    <Anel p={t.entregue / t.sacas} tam={58} />
                  </div>
                  <div>
                    <p className="numero-grande">
                      {n0(t.sacas)}
                      <small>sacas a {reais(t.precoSc, 2)}</small>
                    </p>
                    <div className="linha quebra">
                      <Medida cor={c?.cor}>{c?.nome}</Medida>
                      <Medida>{reaisCurto(t.sacas * t.precoSc)}</Medida>
                      <Medida cor={!aberto ? 'var(--folha)' : dias < 0 ? 'var(--terra)' : dias <= 30 ? 'var(--canola)' : undefined}>
                        {!aberto ? 'tudo entregue' : dias < 0 ? `venceu em ${data(t.entregaAte)}` : `entregar até ${data(t.entregaAte)}`}
                      </Medida>
                    </div>
                    <div className="linha quebra">
                      {aberto && (
                        <button className="bt vidrado p" onClick={() => abrir({ que: 'entrega', t })}>
                          <PackageCheck size={16} />
                          Registrar entrega
                        </button>
                      )}
                      {t.entregas.length > 0 && (
                        <button className="bt vidrado p" onClick={() => abrir({ que: 'entregas', t })}>
                          Ver {plural(t.entregas.length, 'entrega', 'entregas')}
                        </button>
                      )}
                      <button className="bt vidrado p" onClick={() => abrir({ que: 'contrato', t })}>
                        <Pencil size={15} />
                        Editar
                      </button>
                    </div>
                  </div>
                </CartaoFoto>
              )
            })}
          </div>
        ) : (
          <Vazio foto="cultura-soja" titulo="Nenhum contrato nesta safra">
            Registre a venda antecipada ou da colheita. O preço médio dos contratos passa a valer no resultado de cada talhão.
          </Vazio>
        )}
      </Secao>
      {linhas.length > 0 && (
        <Secao
          titulo="Quanto ainda pode vender"
          sub="O que já foi colhido mais a meta do que está por colher, menos os contratos. A parte cheia da barra já está vendida."
        >
          <ul className="lista saldo-venda">
            {linhas.map(({ c, colhido, porColher, vendido, livre }) => {
              const total = Math.max(colhido + porColher, vendido, 1),
                p = vendido / total
              return (
                <li key={c.id}>
                  <span className="linha venda-nome">
                    <i className="ponto" style={{ background: c.cor }} />
                    <span>
                      <b>{c.nome}</b>
                      <small>
                        {n0(colhido)} sc colhidas{porColher > 0 && `, ${n0(porColher)} por colher`}
                      </small>
                    </span>
                  </span>
                  <span
                    className="venda-barra"
                    style={{ color: c.cor }}
                    {...dica(`${c.nome}\nVendido: ${n0(vendido)} sc\nLivre: ${n0(Math.max(0, livre))} sc`)}
                  >
                    <i style={{ width: `${Math.min(1, p) * 100}%` }} />
                    <em>{n0(p * 100)} % vendido</em>
                  </span>
                  <span className="venda-livre">
                    {livre >= 0 ? (
                      <>
                        <b>{n0(livre)} sc livres</b>
                        <small>{c.precoRef ? `${reaisCurto(livre * c.precoRef)} a ${reais(c.precoRef, 2)}` : ''}</small>
                      </>
                    ) : (
                      <b className="neg">vendido a mais: {n0(-livre)} sc</b>
                    )}
                  </span>
                </li>
              )
            })}
          </ul>
        </Secao>
      )}
    </>
  )
}
function Entregas({ t, fechar }: { t: Contrato; fechar(): void }) {
  const { r } = useDados(),
    ix = useIndice(),
    { agir } = useAgir()
  return (
    <Gaveta
      foto={fotoCultura(ix.cultura.get(t.culturaId)?.nome)}
      titulo={t.comprador}
      sub={`${n0(t.entregue)} de ${n0(t.sacas)} sacas entregues`}
      fechar={fechar}
    >
      <div className="meio">
        <ul className="lista-simples">
          {t.entregas.map(e => (
            <li key={e.id}>
              <span className="cresce">
                {dataAno(e.data)}
                <small>de {r.silos.find(s => s.id === e.siloId)?.nome}</small>
              </span>
              <b>{n0(e.sacas)} sc</b>
              <BotaoSeguro
                className="link fraco"
                confirmar="Excluir com a conta a receber?"
                fazer={async () => {
                  await agir('entregaExcluir', { id: e.id }, 'Entrega', 'Entrega excluída. As sacas voltaram ao silo.')
                }}
              >
                Excluir
              </BotaoSeguro>
            </li>
          ))}
        </ul>
      </div>
    </Gaveta>
  )
}

// ───────────── Formulários ─────────────
function FormCarga({ fechar }: { fechar(): void }) {
  const { r } = useDados(),
    ix = useIndice(),
    ultima = r.cargas[0]
  const prontos = r.cultivos
    .filter(k => k.situacao === 'em_campo' || (k.situacao === 'colhido' && diasEntre(k.colheitaFinal!, ix.hoje) < 30))
    .sort((a, b) => a.colheitaPrevista.localeCompare(b.colheitaPrevista))
  return (
    <Formulario
      acao="carga"
      titulo="Pesar carga"
      botao="Salvar carga"
      feito={x => `Carga nº ${x.numero} salva: ${n0(x.final)} kg após os descontos.`}
      fechar={fechar}
      inicial={{
        data: ix.hoje,
        cultivoId: ultima && prontos.some(k => k.id === ultima.cultivoId) ? ultima.cultivoId : prontos.length === 1 ? prontos[0].id : '',
        siloId: ultima?.siloId ?? (r.silos.length === 1 ? r.silos[0].id : ''),
      }}
      montar={v => ({ ...v, impureza: v.impureza ?? 0 })}
      campos={[
        {
          k: 'cultivoId',
          rotulo: 'Talhão',
          tipo: 'escolha',
          opcoes: prontos.map(k => [k.id, `${ix.area.get(k.areaId)?.nome}, ${ix.cultura.get(k.culturaId)?.nome.toLowerCase()}`]),
        },
        { k: 'siloId', rotulo: 'Destino', tipo: 'escolha', opcoes: r.silos.map(s => [s.id, s.nome]), meia: true },
        { k: 'data', rotulo: 'Data', tipo: 'data', meia: true },
        { k: 'pesoBruto', rotulo: 'Peso bruto', tipo: 'numero', sufixo: 'kg', meia: true },
        { k: 'tara', rotulo: 'Tara', tipo: 'numero', sufixo: 'kg', meia: true },
        { k: 'umidade', rotulo: 'Umidade', tipo: 'numero', sufixo: '%', meia: true },
        { k: 'impureza', rotulo: 'Impureza', tipo: 'numero', sufixo: '%', meia: true, opcional: true },
        { k: 'placa', rotulo: 'Placa', meia: true, opcional: true },
        { k: 'motorista', rotulo: 'Motorista', meia: true, opcional: true },
      ]}
      previa={v => <PreviaCarga v={v} />}
    />
  )
}
function PreviaCarga({ v }: { v: any }) {
  const { r } = useDados(),
    ix = useIndice(),
    k = ix.cultivo.get(v.cultivoId),
    c = ix.cultura.get(k?.culturaId ?? ''),
    s = r.silos.find(x => x.id === v.siloId),
    preso = k && ix.carencia.get(k.areaId)
  const vale = c && v.pesoBruto > 0 && v.tara > 0 && v.pesoBruto > v.tara,
    p = vale
      ? classificarCarga({ pesoBruto: v.pesoBruto, tara: v.tara, umidade: v.umidade || 0, impureza: v.impureza || 0 }, c.umidadePadrao)
      : null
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
  const { r } = useDados(),
    ix = useIndice(),
    daSafra = new Set(r.cultivos.map(k => k.culturaId)),
    culturas = [...r.culturas].sort((a, b) => +daSafra.has(b.id) - +daSafra.has(a.id))
  return (
    <Formulario
      acao={t ? 'contratoEditar' : 'contrato'}
      titulo={t ? 'Editar contrato' : 'Registrar contrato'}
      botao={t ? 'Salvar' : 'Registrar contrato'}
      feito={t ? 'Contrato salvo.' : 'Contrato registrado.'}
      fechar={fechar}
      inicial={
        t
          ? { id: t.id, comprador: t.comprador, sacas: t.sacas, precoSc: t.precoSc, entregaAte: t.entregaAte }
          : { safraId: r.safraId, culturaId: daSafra.size === 1 ? [...daSafra][0] : '' }
      }
      campos={[
        ...(t
          ? []
          : [
              {
                k: 'culturaId',
                rotulo: 'Cultura',
                tipo: 'escolha' as const,
                opcoes: culturas.map((c): [string, string] => [c.id, c.nome]),
              },
            ]),
        { k: 'comprador', rotulo: 'Comprador' },
        { k: 'sacas', rotulo: 'Quantidade', tipo: 'numero', sufixo: 'sc', meia: true },
        { k: 'precoSc', rotulo: 'Preço por saca', tipo: 'numero', sufixo: 'R$', meia: true },
        { k: 'entregaAte', rotulo: 'Entregar até', tipo: 'data' },
      ]}
      previa={v => (
        <PreviaContrato
          c={ix.cultura.get(t?.culturaId ?? v.culturaId)}
          sacas={v.sacas > 0 ? v.sacas : 0}
          preco={v.precoSc > 0 ? v.precoSc : 0}
          deste={t?.sacas ?? 0}
        />
      )}
      perigo={
        t && { acao: 'contratoExcluir', rotulo: 'Excluir contrato', confirmar: 'Tocar de novo para excluir', feito: 'Contrato excluído.' }
      }
    />
  )
}
/** Quanto o contrato vale, quanto passa do custo da saca e o que ainda fica livre para vender. */
function PreviaContrato({ c, sacas, preco, deste }: { c?: Cultura; sacas: number; preco: number; deste: number }) {
  const { r, tudo } = useDados(),
    ix = useIndice()
  if (!c) return <p className="previa-plano fraco">Escolha a cultura para ver quantas sacas ainda estão livres.</p>
  const s = saldos(tudo, c),
    livre = s.livre + deste,
    sobra = livre - sacas,
    hoje = ix.preco(c.id)
  const contas = r.cultivos.filter(k => k.culturaId === c.id).map(k => ix.resultado(k)),
    total = contas.reduce((t, x) => t + x.sacas, 0),
    custo = total ? contas.reduce((t, x) => t + x.custo, 0) / total : 0
  return (
    <div className="previa-plano">
      {sacas > 0 && preco > 0 ? (
        <p className="numero-grande">
          {reais(sacas * preco)}
          <small>no contrato</small>
        </p>
      ) : (
        <p className="numero-grande">
          {n0(Math.max(0, livre))}
          <small>sacas livres para vender</small>
        </p>
      )}
      {livre > 0 && (
        <Pilha
          legenda={false}
          partes={[
            { nome: 'Já vendidas', v: s.vendido - deste, cor: 'var(--tinta-3)' },
            { nome: 'Neste contrato', v: Math.min(sacas, livre), cor: c.cor },
            { nome: 'Livres', v: Math.max(0, sobra), cor: 'var(--trilho)' },
          ]}
          fmt={x => `${n0(x)} sacas`}
        />
      )}
      <dl className="pares">
        <div>
          <dt>{sobra >= 0 ? 'Ficam livres' : 'Passa do que há livre'}</dt>
          <dd className={sobra < 0 ? 'neg' : ''}>{n0(Math.abs(sobra))} sacas</dd>
        </div>
        {hoje > 0 && (
          <div>
            <dt>Preço cadastrado hoje</dt>
            <dd>{reais(hoje, 2)}</dd>
          </div>
        )}
        {custo > 0 && (
          <div>
            <dt>Custo da saca</dt>
            <dd>{reais(custo, 2)}</dd>
          </div>
        )}
        {custo > 0 && preco > 0 && (
          <div>
            <dt>{preco >= custo ? 'Sobra por saca' : 'Falta por saca'}</dt>
            <dd className={preco < custo ? 'neg' : 'pos'}>{reais(Math.abs(preco - custo), 2)}</dd>
          </div>
        )}
      </dl>
    </div>
  )
}
function FormEntrega({ t, fechar }: { t: Contrato; fechar(): void }) {
  const { r } = useDados(),
    ix = useIndice(),
    c = ix.cultura.get(t.culturaId)!,
    falta = t.sacas - t.entregue
  const tem = r.silos.map(s => ({ s, sc: (s.graos.find(g => g.culturaId === c.id)?.kg ?? 0) / c.kgSaca })).filter(x => x.sc >= 1)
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
        {
          k: 'siloId',
          rotulo: 'Sai de',
          tipo: 'escolha',
          opcoes: tem.map(({ s, sc }) => [s.id, `${s.nome}, ${n0(Math.floor(sc))} sc`]),
          dica: tem.length ? undefined : `Nenhum silo tem ${c.nome.toLowerCase()} guardado.`,
        },
        { k: 'sacas', rotulo: 'Sacas', tipo: 'numero', sufixo: 'sc', meia: true },
        { k: 'data', rotulo: 'Data', tipo: 'data', meia: true },
        { k: 'receberEm', rotulo: 'Data para receber', tipo: 'data' },
      ]}
      previa={v => (v.sacas > 0 ? <p className="recado">A receber: {reais(v.sacas * t.precoSc, 2)}.</p> : null)}
    />
  )
}
