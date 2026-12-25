import { Droplets, Plus, Wind } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { deltaT } from '../../../shared/agua.ts'
import { type Clima as DadosClima, condicaoPulverizar } from '../../../shared/regras.ts'
import { QuadroAgua, useAgua } from '../comp/agua.tsx'
import { Colunas, csv, Faixa, Secao, useDica, Vazio } from '../comp/base.tsx'
import { IconeTempo, textoTempo, useClima } from '../comp/clima.tsx'
import { Formulario } from '../comp/formulario.tsx'
import { Bussola, Cartao, Curvas, Medida, rumo } from '../comp/vidro.tsx'
import { useDados, useIndice } from '../dados.tsx'
import { data, mes, n0, n1, plural, quando, semana } from '../formato.ts'
import { janelaDoDia, proximas, umDia } from '../previsao.ts'

const CONDICOES = { boa: 'Boa', atencao: 'Com cuidado', ruim: 'Evite' }
const HORAS_DO_DIA = Array.from({ length: 24 }, (_, n) => n)

export default function Clima() {
  const { data: c, error, dataUpdatedAt } = useClima(),
    { r } = useDados(),
    ix = useIndice(),
    agua = useAgua()
  return (
    <>
      <Faixa
        foto="clima"
        titulo="Clima"
        sub="Previsão para o ponto da sua lavoura, os melhores horários para pulverizar e a água que resta no solo."
      />
      <div className="conteudo">
        {c ? (
          <>
            <Agora c={c} />
            <Secao
              titulo="Quando pulverizar"
              sub="Vento de 3 a 10 km/h, até 30 °C, umidade acima de 55 %, Delta T de 2 ou mais e sem chuva nas seis horas seguintes. Confira sempre a bula do produto e o vento no local."
            >
              <Pulverizar c={c} />
            </Secao>
            {agua.length > 0 && (
              <Secao
                titulo="Água no solo"
                sub={
                  <>
                    Estimada pela chuva, pelo consumo da lavoura e pelo tipo de solo, sem sensor, com dados da{' '}
                    <Fonte para="https://www.cpc.ncep.noaa.gov/">NOAA</Fonte> e da{' '}
                    <Fonte para="https://power.larc.nasa.gov/">NASA POWER</Fonte>. Antes de irrigar, confira a umidade no campo.
                  </>
                }
              >
                <QuadroAgua linhas={agua} />
              </Secao>
            )}
            <Secao
              titulo="Próximos sete dias"
              sub={
                <>
                  Previsão da <Fonte para="https://www.met.no/en">MET Norway</Fonte> (
                  <Fonte para="https://creativecommons.org/licenses/by/4.0/deed.pt-br">CC BY 4.0</Fonte>), resumida por dia. Atualizada às{' '}
                  {new Date(dataUpdatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.
                </>
              }
            >
              <ul className="semana">
                {c.dias.map((d, i) => (
                  <li key={d.data} data-hoje={!i || undefined}>
                    <b>{i ? semana(d.data) : 'hoje'}</b>
                    <small>{data(d.data)}</small>
                    <IconeTempo codigo={d.codigo} noite={!i && c.horas[0].noite} tam={40} />
                    <p>
                      {n0(d.max)}°<small>{n0(d.min)}°</small>
                    </p>
                    <span>{textoTempo(d.codigo, !i && c.horas[0].noite)}</span>
                    <span className="linha">
                      <Droplets size={15} />
                      {d.chuva >= 0.5 ? `${n0(d.chuva)} mm` : 'seco'}
                    </span>
                    <span className="linha">
                      <Wind size={15} />
                      até {n0(d.vento)} km/h
                    </span>
                  </li>
                ))}
              </ul>
            </Secao>
          </>
        ) : (
          <Vazio
            foto="clima"
            titulo={error ? 'A previsão não respondeu' : r.areas.length ? 'Carregando a previsão' : 'Marque a fazenda no mapa'}
            acao={
              !r.areas.length && (
                <Link className="bt" to="/">
                  Abrir o mapa
                </Link>
              )
            }
          >
            {error
              ? 'Confira a internet. Tentaremos de novo em instantes.'
              : !r.areas.length
                ? 'A previsão usa a localização do primeiro talhão.'
                : undefined}
          </Vazio>
        )}
        <Chuvas hoje={ix.hoje} />
      </div>
    </>
  )
}

/** De onde vem o dado, com o endereço de quem publica. */
const Fonte = ({ para, children }: { para: string; children: string }) => (
  <a href={para} target="_blank" rel="noreferrer">
    {children}
  </a>
)

/** O tempo neste momento, para onde o vento leva a gota e como fica nas próximas 48 horas. */
function Agora({ c }: { c: DadosClima }) {
  const hs = proximas(c, 48),
    a = hs[0],
    dica = useDica()
  if (!a) return null
  const p = condicaoPulverizar(a),
    dt = deltaT(a.temp, a.umidade),
    temps = hs.map(h => h.temp),
    dia = umDia(c),
    chuva = hs.reduce((s, h) => s + h.chuva, 0),
    forte = hs.reduce((x, h) => (h.chuva > x.chuva ? h : x), a),
    min = Math.floor(Math.min(...temps) / 3) * 3,
    max = min + Math.max(6, Math.ceil((Math.max(...temps) - min) / 3) * 3)
  const hora = (i: number) => (hs[i] ? `${semana(hs[i].hora)} ${Number(hs[i].hora.slice(11, 13))}h` : ''),
    marcas = [0, 12, 24, 36, hs.length - 1].filter((i, n, l) => hs[i] && l.indexOf(i) === n)
  const numeros: [string, string, string][] = [
    [`${n0(a.umidade)}%`, 'umidade do ar', ''],
    [n1(dt), 'Delta T', dt >= 2 && dt <= 8 ? 'bom' : 'ruim'],
    [`${n0(dia.chuva)} mm`, 'de chuva em 24 horas', ''],
  ]
  return (
    <div className="clima-topo">
      <Cartao className="agora" brilho={p.condicao === 'boa' ? 'verde' : 'dourado'}>
        <div className="linha entre">
          <p className="numero-enorme">{n0(a.temp)}°</p>
          <IconeTempo codigo={a.codigo ?? c.dias[0].codigo} noite={a.noite} tam={74} />
        </div>
        <p className="agora-texto">
          {textoTempo(a.codigo ?? c.dias[0].codigo, a.noite)}, de {n0(dia.min)}° a {n0(dia.max)}° nas próximas 24 horas
        </p>
        <dl className="tres-numeros">
          {numeros.map(([v, t, s]) => (
            <div
              key={t}
              {...(t === 'Delta T' ? dica('Mostra se a gota evapora antes de chegar na folha.\nDe 2 a 8 é o ideal para pulverizar.') : {})}
            >
              <dd className={s === 'ruim' ? 'neg' : s === 'bom' ? 'pos' : ''}>{v}</dd>
              <dt>{t}</dt>
            </div>
          ))}
        </dl>
        <Medida cor={{ boa: '#7ddb7a', atencao: '#f2cf3a', ruim: '#ff8a66' }[p.condicao]}>
          {p.condicao === 'boa' ? 'Bom para pulverizar agora' : `Para pulverizar agora: ${p.motivo}`}
        </Medida>
      </Cartao>
      {a.rumo !== undefined && (
        <Cartao titulo="Vento" className="vento">
          <Bussola graus={a.rumo} kmh={a.vento} tam={208} />
          <p>
            Vem de {rumo(a.rumo)}. A deriva vai para <b>{rumo((a.rumo + 180) % 360)}</b>.
          </p>
        </Cartao>
      )}
      <Cartao titulo="Próximas 48 horas" className="horas48">
        <h4>Temperatura</h4>
        <Curvas
          series={[{ nome: 'Temperatura', cor: 'var(--canola)', pontos: temps.map((v, x) => ({ x, v })), fundo: true }]}
          min={min}
          max={max}
          fmt={v => `${n0(v)}°`}
          fmtX={hora}
          marcas={marcas}
          altura={156}
          pontos={false}
          rotulo="Temperatura nas próximas 48 horas"
        />
        <h4>
          {chuva < 0.5
            ? 'Sem chuva prevista'
            : `Chuva de ${n0(chuva)} mm, mais forte ${quando(forte.hora)} às ${Number(forte.hora.slice(11, 13))}h`}
        </h4>
        <div className="chuva48" role="img" aria-label="Chuva prevista, hora a hora">
          {hs.map((h, i) => (
            <i key={h.hora} {...dica(`${hora(i)}: ${h.chuva >= 0.1 ? `${n1(h.chuva)} mm` : 'sem chuva'}`)}>
              <b style={{ height: `${Math.max(3, (h.chuva / Math.max(4, forte.chuva)) * 100)}%` }} />
            </i>
          ))}
        </div>
      </Cartao>
    </div>
  )
}

/** Sete dias por vinte e quatro horas: o verde mostra quando dá para entrar na lavoura. */
function Pulverizar({ c }: { c: DadosClima }) {
  const dica = useDica(),
    ix = useIndice(),
    agora = proximas(c, 1)[0]?.hora ?? ''
  return (
    <div className="folha rola">
      <div className="grade-horas">
        <div className="grade-linha grade-topo" aria-hidden>
          <span />
          <div>
            {[0, 3, 6, 9, 12, 15, 18, 21].map(h => (
              <span key={h}>{h}h</span>
            ))}
          </div>
          <span>Melhor horário</span>
        </div>
        {c.dias.map((d, i) => {
          const hs = new Map(c.horas.filter(h => h.hora.startsWith(d.data)).map(h => [Number(h.hora.slice(11, 13)), h])),
            j = janelaDoDia(c, d.data)
          return (
            <div className="grade-linha" key={d.data}>
              <span>{d.data === ix.hoje || !i ? 'hoje' : `${semana(d.data)} ${d.data.slice(8)}`}</span>
              <div className="grade-celulas">
                {HORAS_DO_DIA.map(n => {
                  const h = hs.get(n)
                  if (!h || h.hora < agora) return <i key={n} className="passou" />
                  const x = condicaoPulverizar(h)
                  return (
                    <i
                      key={n}
                      className={h.estimada ? `${x.condicao} estimada` : x.condicao}
                      {...dica(
                        `${semana(d.data)}, ${n}h: ${CONDICOES[x.condicao].toLowerCase()}, ${x.motivo}\nVento ${n0(h.vento)} km/h, ${n0(h.temp)} °C, umidade ${n0(h.umidade)} %${h.chuva >= 0.1 ? `\nChuva: ${n1(h.chuva)} mm` : ''}${h.estimada ? '\nEstimada entre duas previsões' : ''}`,
                      )}
                    />
                  )
                })}
              </div>
              <span className={j?.bom ? 'pos' : 'fraco'}>{j?.curto}</span>
            </div>
          )
        })}
      </div>
      <ul className="legenda legenda-linha">
        {Object.entries(CONDICOES).map(([k, n]) => (
          <li key={k}>
            <i className={`ponto cond-${k}`} />
            <span>{n}</span>
          </li>
        ))}
        {c.horas.some(h => h.estimada) && <li>As horas menores são estimadas: a previsão delas vem de 6 em 6 horas</li>}
      </ul>
    </div>
  )
}

function Chuvas({ hoje }: { hoje: string }) {
  const { r, fazenda, safra, pode } = useDados(),
    [abrir, setAbrir] = useState(false)
  // Com várias fazendas e nenhuma escolhida, mostra a média entre elas para não somar a mesma chuva.
  const n = fazenda ? 1 : Math.max(1, new Set(r.chuvas.map(c => c.fazendaId)).size),
    l = fazenda ? r.chuvas.filter(c => c.fazendaId === fazenda.id) : r.chuvas
  const [ano, m0] = hoje.split('-').map(Number),
    meses = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(ano, m0 - 12 + i, 1)).toISOString().slice(0, 7))
  const soma = (f: (d: string) => boolean) => l.filter(c => f(c.data)).reduce((s, c) => s + c.mm, 0) / n
  const noPeriodo = safra ? soma(d => d >= safra.inicio && d <= safra.fim) : 0,
    nome = new Map(r.fazendas.map(f => [f.id, f.nome]))
  return (
    <Secao
      titulo="Chuva na fazenda"
      sub={l.length ? `${n0(noPeriodo)} mm medidos na safra ${safra?.nome ?? ''}${n > 1 ? `, média de ${n} fazendas` : ''}.` : undefined}
      acao={
        <div className="linha quebra">
          {l.length > 0 && (
            <button
              className="bt claro"
              onClick={() => csv('chuvas', [['Fazenda', 'Data', 'Chuva (mm)'], ...l.map(c => [nome.get(c.fazendaId), c.data, c.mm])])}
            >
              Baixar planilha
            </button>
          )}
          {pode('monitorar') && r.fazendas.length > 0 && (
            <button className="bt" onClick={() => setAbrir(true)}>
              <Plus size={17} />
              Registrar chuva
            </button>
          )}
        </div>
      }
    >
      {l.length ? (
        <div className="duas estica">
          <div className="folha rola miolo encosta">
            <Colunas
              altura={240}
              itens={meses.map(k => {
                const v = soma(d => d.startsWith(k)),
                  dias = new Set(l.filter(c => c.data.startsWith(k) && c.mm > 0).map(c => c.data)).size
                return {
                  nome: `${mes(`${k}-15`)}${k.endsWith('-01') ? ` ${k.slice(2, 4)}` : ''}`,
                  v,
                  txt: v ? n0(v) : '',
                  cor: 'var(--chuva)',
                  dica: `${mes(`${k}-15`)} de ${k.slice(0, 4)}\n${n1(v)} mm em ${plural(dias, 'dia', 'dias')} de chuva`,
                }
              })}
            />
          </div>
          <ul className="lista">
            {[...l]
              .reverse()
              .slice(0, 6)
              .map(c => (
                <li key={c.fazendaId + c.data}>
                  <span className="cresce">
                    {data(c.data)}
                    {r.fazendas.length > 1 && <span className="fraco">, {nome.get(c.fazendaId)}</span>}
                  </span>
                  <b>{n1(c.mm)} mm</b>
                </li>
              ))}
          </ul>
        </div>
      ) : (
        <Vazio foto="clima" titulo="Nenhuma chuva registrada">
          Anote a leitura do pluviômetro. Funciona sem sinal e entra no caderno de campo.
        </Vazio>
      )}
      {abrir && (
        <Formulario
          acao="chuva"
          titulo="Registrar chuva"
          sub="Uma leitura por dia. Lançar de novo corrige a anterior."
          botao="Registrar chuva"
          feito="Chuva registrada."
          fechar={() => setAbrir(false)}
          inicial={{ fazendaId: fazenda?.id ?? '', data: hoje }}
          campos={[
            { k: 'fazendaId', rotulo: 'Fazenda', tipo: 'escolha', opcoes: r.fazendas.map(f => [f.id, f.nome]), quando: () => !fazenda },
            { k: 'data', rotulo: 'Data', tipo: 'data', meia: true },
            { k: 'mm', rotulo: 'Chuva medida', tipo: 'numero', sufixo: 'mm', meia: true },
          ]}
        />
      )}
    </Secao>
  )
}
