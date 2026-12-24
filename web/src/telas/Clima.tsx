import { Droplets, Plus, Wind } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { condicaoPulverizar } from '../../../shared/regras.ts'
import { Colunas, csv, Faixa, Secao, useDica, Vazio } from '../comp/base.tsx'
import { type Clima as DadosClima, IconeTempo, janelaDoDia, proximas, useClima } from '../comp/clima.tsx'
import { Formulario } from '../comp/formulario.tsx'
import { useDados, useIndice } from '../dados.tsx'
import { data, mes, n0, n1, plural, semana } from '../formato.ts'

const CONDICOES = { boa: 'Boa', atencao: 'Com cuidado', ruim: 'Evite' }

export default function Clima() {
  const { data: c, error, dataUpdatedAt } = useClima(), { r } = useDados(), ix = useIndice(), agora = c && proximas(c, 1)[0]
  return (
    <>
      <Faixa
        foto="clima"
        titulo="Clima"
        sub="Previsão para o ponto da sua lavoura e os melhores horários para pulverizar."
        numeros={
          c && agora
            ? [
                [<>{n0(agora.temp)}<small>°C</small></>, 'agora'],
                [<>{n0(agora.vento)}<small>km/h</small></>, 'de vento'],
                [<>{n0(agora.umidade)}<small>%</small></>, 'de umidade'],
                [<>{n0(c.dias.reduce((s, d) => s + d.chuva, 0))}<small>mm</small></>, 'previstos em 7 dias'],
              ]
            : undefined
        }
      />
      <div className="conteudo">
        {c ? (
          <>
            <Secao titulo="Quando pulverizar" sub="Vento de 3 a 10 km/h, até 30 °C, umidade acima de 55 % e sem chuva. Confira sempre a bula do produto e o vento no local.">
              <Pulverizar c={c} />
            </Secao>
            <Secao titulo="Próximos sete dias" sub={`Previsão atualizada às ${new Date(dataUpdatedAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}.`}>
              <ul className="semana">
                {c.dias.map((d, i) => (
                  <li key={d.data} className="folha">
                    <b>{i ? semana(d.data) : 'hoje'}</b>
                    <span className="fraco">{data(d.data)}</span>
                    <IconeTempo codigo={d.codigo} tam={34} />
                    <p>
                      <b>{n0(d.max)}°</b> <span className="fraco">{n0(d.min)}°</span>
                    </p>
                    <span className="linha">
                      <Droplets size={15} />
                      {d.chuva >= 0.5 ? `${n0(d.chuva)} mm` : 'seco'}
                    </span>
                    <span className="fraco">{n0(d.prob)} % de chance</span>
                    <span className="linha">
                      <Wind size={15} />
                      {n0(d.vento)} km/h
                    </span>
                  </li>
                ))}
              </ul>
            </Secao>
          </>
        ) : (
          <Vazio titulo={error ? 'A previsão não respondeu' : r.areas.length ? 'Carregando a previsão' : 'Marque a fazenda no mapa'} acao={!r.areas.length && <Link className="bt" to="/">Abrir o mapa</Link>}>
            {error ? 'Confira a internet. Tentaremos de novo em instantes.' : !r.areas.length ? 'A previsão usa a localização do primeiro talhão.' : undefined}
          </Vazio>
        )}
        <Chuvas hoje={ix.hoje} />
      </div>
    </>
  )
}

/** Sete dias por vinte e quatro horas: o verde mostra quando dá para entrar na lavoura. */
function Pulverizar({ c }: { c: DadosClima }) {
  const dica = useDica(), ix = useIndice(), agora = proximas(c, 1)[0]?.hora ?? ''
  return (
    <div className="folha rola">
      <div className="grade-horas">
        <div className="grade-linha grade-topo" aria-hidden>
          <span />
          <div>
            {[0, 3, 6, 9, 12, 15, 18, 21].map((h) => (
              <span key={h}>{h}h</span>
            ))}
          </div>
          <span>Melhor horário</span>
        </div>
        {c.dias.map((d, i) => {
          const hs = c.horas.filter((h) => h.hora.startsWith(d.data)), j = janelaDoDia(c, d.data)
          return (
            <div className="grade-linha" key={d.data}>
              <span>
                {d.data === ix.hoje || !i ? 'hoje' : `${semana(d.data)} ${d.data.slice(8)}`}
              </span>
              <div className="grade-celulas">
                {hs.map((h) => {
                  const x = condicaoPulverizar(h)
                  return (
                    <i
                      key={h.hora}
                      className={`${x.condicao} ${h.hora < agora ? 'passou' : ''}`}
                      {...dica(`${semana(d.data)}, ${Number(h.hora.slice(11, 13))}h: ${CONDICOES[x.condicao].toLowerCase()}, ${x.motivo}\nVento ${n0(h.vento)} km/h, ${n0(h.temp)} °C, umidade ${n0(h.umidade)} %\nChuva: ${n0(h.probChuva)} % de chance`)}
                    />
                  )
                })}
              </div>
              <span className={j?.bom ? 'pos' : 'fraco'}>{j ? (j.bom ? j.texto.replace('melhor ', '') : 'nenhum') : ''}</span>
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
      </ul>
    </div>
  )
}

function Chuvas({ hoje }: { hoje: string }) {
  const { r, fazenda, safra, pode } = useDados(), [abrir, setAbrir] = useState(false)
  // Com várias fazendas e nenhuma escolhida, mostra a média entre elas para não somar a mesma chuva.
  const n = fazenda ? 1 : Math.max(1, new Set(r.chuvas.map((c) => c.fazendaId)).size), l = fazenda ? r.chuvas.filter((c) => c.fazendaId === fazenda.id) : r.chuvas
  const [ano, m0] = hoje.split('-').map(Number), meses = Array.from({ length: 12 }, (_, i) => new Date(Date.UTC(ano, m0 - 12 + i, 1)).toISOString().slice(0, 7))
  const soma = (f: (d: string) => boolean) => l.filter((c) => f(c.data)).reduce((s, c) => s + c.mm, 0) / n
  const noPeriodo = safra ? soma((d) => d >= safra.inicio && d <= safra.fim) : 0, nome = new Map(r.fazendas.map((f) => [f.id, f.nome]))
  return (
    <Secao
      titulo="Chuva na fazenda"
      sub={l.length ? `${n0(noPeriodo)} mm medidos na safra ${safra?.nome ?? ''}${n > 1 ? `, média de ${n} fazendas` : ''}.` : undefined}
      acao={
        <div className="linha quebra">
          {l.length > 0 && (
            <button className="bt claro" onClick={() => csv('chuvas', [['Fazenda', 'Data', 'Chuva (mm)'], ...l.map((c) => [nome.get(c.fazendaId), c.data, c.mm])])}>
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
        <div className="duas">
          <div className="folha rola">
            <Colunas
              altura={220}
              itens={meses.map((k) => {
                const v = soma((d) => d.startsWith(k)), dias = new Set(l.filter((c) => c.data.startsWith(k) && c.mm > 0).map((c) => c.data)).size
                return { nome: `${mes(`${k}-15`)}${k.endsWith('-01') ? ` ${k.slice(2, 4)}` : ''}`, v, txt: v ? n0(v) : '', cor: '#3b7fa6', dica: `${mes(`${k}-15`)} de ${k.slice(0, 4)}\n${n1(v)} mm em ${plural(dias, 'dia', 'dias')} de chuva` }
              })}
            />
          </div>
          <ul className="lista">
            {[...l].reverse().slice(0, 6).map((c) => (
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
        <Vazio titulo="Nenhuma chuva registrada">Anote a leitura do pluviômetro. Funciona sem sinal e entra no caderno de campo.</Vazio>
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
            { k: 'fazendaId', rotulo: 'Fazenda', tipo: 'escolha', opcoes: r.fazendas.map((f) => [f.id, f.nome]), quando: () => !fazenda },
            { k: 'data', rotulo: 'Data', tipo: 'data', meia: true },
            { k: 'mm', rotulo: 'Chuva medida', tipo: 'numero', sufixo: 'mm', meia: true },
          ]}
        />
      )}
    </Secao>
  )
}
