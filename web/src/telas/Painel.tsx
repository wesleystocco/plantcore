// A safra inteira em uma tela: dinheiro, área por cultura, equipe, lavouras de perto, tempo, tarefas e vendas.
import { ArrowRight, Check, CloudRain, Droplets, Plus, Sprout, Tractor, Wind } from 'lucide-react'
import { type ReactNode, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { condicaoPulverizar } from '../../../shared/regras.ts'
import { oQueOlhar } from '../../../shared/vistoria.ts'
import { useChuva } from '../comp/agua.tsx'
import { ListaAvisos, PrimeirosPassos, useAvisos, useEmDia } from '../comp/avisos.tsx'
import { Foto, Silhueta } from '../comp/base.tsx'
import { Horas, IconeTempo, useClima } from '../comp/clima.tsx'
import { Comeco } from '../comp/comeco.tsx'
import { DesenhoFazenda } from '../comp/desenho.tsx'
import { focoDaFoto } from '../comp/foco.ts'
import { V_ALVO } from '../comp/situacao.ts'
import { Anel, Bussola, Cartao, CartaoFoto, Curvas, fotoCultura, fotoMaquina, Medida, Rosca, rumo, type Serie } from '../comp/vidro.tsx'
import { corNdvi, ndviTxt } from '../comp/vigor.ts'
import { COR_TIPO, corArea, custoDireto, useDados, useIndice } from '../dados.tsx'
import { data, fino, ha as txtHa, iniciais, n0, n1, plural, quando, reaisCurto, semana } from '../formato.ts'
import { melhorJanela, proximas, umDia } from '../previsao.ts'
import type { Area, Cultivo } from '../tipos.ts'

const DIA = 86_400_000
const pct = (p: number) => `${n0(p * 100)}%`

/** Valor grande com a unidade pequena: R$ 9,8 mi. */
function Dinheiro({ v }: { v: number }) {
  const [, moeda, numero, escala] = reaisCurto(v).match(/^(−?R\$) ([\d.,]+) ?(.*)$/)!
  return (
    <>
      <small className="antes">{moeda}</small>
      {numero}
      {escala && <small>{escala}</small>}
    </>
  )
}

export default function Painel() {
  const { r, fazenda, safra } = useDados(),
    ix = useIndice()
  const nome = fazenda?.nome ?? r.org.nome
  useEffect(() => {
    document.title = 'Painel | Plantcore'
  }, [])

  if (!safra || !ix.talhoes.length || !r.cultivos.length) return <Comecando nome={nome} />
  return (
    <>
      <Topo titulo={nome} sub={`Safra ${safra.nome}, ${data(safra.inicio)} a ${data(safra.fim)}`} />
      <div className="conteudo">
        <Celular />
        <div className="quadro">
          <Numeros />
          <AreaPorCultura />
          <Gente />
        </div>
        <div className="quadro-campo">
          <DePerto />
          <div className="quadro-lado">
            <Vigor />
            <Atencao />
          </div>
        </div>
        <div className="quadro-tres">
          <Tempo />
          <Tarefas />
          <Vendas />
        </div>
      </div>
    </>
  )
}

/** Enquanto não há cultivo na safra: o que falta, a fazenda desenhada, o tempo e os cadastros que completam o painel. */
function Comecando({ nome }: { nome: string }) {
  const { r, safra, pode } = useDados(),
    ix = useIndice(),
    ir = useNavigate()
  const ha = (t: Area['tipo']) => r.areas.filter(a => a.tipo === t).reduce((s, a) => s + a.areaHa, 0),
    usos = (
      [
        ['talhao', 'Lavoura'],
        ['preservacao', 'Preservação'],
        ['agua', 'Água'],
        ['instalacao', 'Instalações'],
      ] as const
    ).filter(([t]) => ha(t))
  const sub = !ix.talhoes.length
    ? 'Desenhe os talhões no mapa e o painel começa a aparecer.'
    : !safra
      ? 'O mapa está pronto. Agora crie a safra e escolha o que plantar.'
      : `Safra ${safra.nome} criada. Falta escolher o que vai em cada talhão.`
  return (
    <>
      <Topo titulo={nome} sub={sub} />
      <div className="conteudo">
        <div className="quadro-tres">
          <PrimeirosPassos cartao desenhar={() => ir('/')} />
          {r.areas.length > 0 && (
            <Cartao titulo="Sua terra" para="/" className="sua-terra">
              <DesenhoFazenda
                areas={r.areas}
                cor={a => (a.tipo === 'talhao' ? '#3d9a5c' : COR_TIPO[a.tipo])}
                tocar={a => ir(`/talhao/${a.id}`)}
              />
              <dl className="pares">
                <div>
                  <dt>{ix.talhoes.length === 1 ? 'Talhão' : 'Talhões'}</dt>
                  <dd>{n0(ix.talhoes.length)}</dd>
                </div>
                {usos.map(([t, rotulo]) => (
                  <div key={t}>
                    <dt>{rotulo}</dt>
                    <dd>{fino(ha(t))} ha</dd>
                  </div>
                ))}
              </dl>
            </Cartao>
          )}
          {r.areas.length > 0 && <Tempo />}
        </div>
        <Comeco
          titulo="Complete a fazenda no seu ritmo"
          texto="Cada cadastro liga uma parte do painel. Comece pelo que você já tem em mãos."
          itens={[
            { titulo: 'Safra', foto: 'safras', texto: 'O que vai em cada talhão, com meta e custo.', para: '/safra' },
            { titulo: 'Estoque', foto: 'estoque', texto: 'Sementes, adubos e defensivos por lote.', para: '/estoque' },
            { titulo: 'Máquinas', foto: 'maquinas', texto: 'Horas, diesel e a próxima revisão.', para: '/maquinas' },
            ...(pode('equipe')
              ? [{ titulo: 'Equipe', foto: 'cadastros', texto: 'Quem faz o quê e o que cada um pode ver.', para: '/cadastros' }]
              : []),
            ...(pode('documentos')
              ? [{ titulo: 'Documentos', foto: 'documentos', texto: 'CAR e matrícula com aviso antes de vencer.', para: '/documentos' }]
              : []),
          ]}
        />
      </div>
    </>
  )
}

const Topo = ({ titulo, sub }: { titulo: string; sub: string }) => (
  <header className="painel-topo escuro">
    <div className="cenario" aria-hidden>
      <Foto nome="painel" />
    </div>
    <h1>{titulo}</h1>
    <p>{sub}</p>
  </header>
)

/** Soma por cultura do que foi plantado ou está previsto na safra, da maior área para a menor. */
function useCulturas() {
  const { r } = useDados(),
    ix = useIndice()
  return useMemo(
    () =>
      r.culturas
        .flatMap(c => {
          const ks = r.cultivos.filter(k => k.culturaId === c.id),
            ha = ks.reduce((s, k) => s + k.areaHa, 0)
          if (!ha) return []
          const vivos = ks.filter(k => k.situacao === 'em_campo'),
            haVivo = vivos.reduce((s, k) => s + k.areaHa, 0)
          const p = haVivo
            ? vivos.reduce((s, k) => s + ix.progresso(k).p * k.areaHa, 0) / haVivo
            : ks.every(k => k.situacao === 'colhido')
              ? 1
              : 0
          return [{ c, ks, ha, vivos, p, sacas: ks.reduce((s, k) => s + ix.resultado(k).sacas, 0) }]
        })
        .sort((a, b) => b.ha - a.ha),
    [r, ix],
  )
}

// ───────────── Primeira linha ─────────────
function Numeros() {
  const { r } = useDados(),
    ix = useIndice(),
    rs = r.cultivos.map(k => ix.resultado(k)),
    soma = (f: (x: (typeof rs)[number]) => number) => rs.reduce((s, x) => s + f(x), 0)
  const receita = soma(x => x.receita),
    custo = soma(x => x.custo),
    vendido = r.contratos.reduce((s, c) => s + c.sacas * c.precoSc, 0),
    gasto = r.cultivos.reduce((s, k) => s + custoDireto(k) + (r.rateioHa ?? 0) * k.areaHa, 0)
  const vivos = r.cultivos.filter(k => k.situacao === 'em_campo'),
    haCampo = vivos.reduce((s, k) => s + k.areaHa, 0),
    sacas = soma(x => x.sacas),
    feitas = r.operacoes.filter(o => o.concluidaEm).length
  const proxima =
      [...vivos].sort((a, b) => a.colheitaPrevista.localeCompare(b.colheitaPrevista))[0] ??
      r.cultivos.find(k => k.situacao === 'planejado') ??
      r.cultivos[0],
    c = ix.cultura.get(proxima?.culturaId ?? '')
  const degraus: [ReactNode, string, string][] = r.veValores
    ? [
        [<Dinheiro v={receita} key="r" />, receita ? `${pct(Math.min(1, vendido / receita))} vendida` : '', 'Receita prevista da safra'],
        [
          <Dinheiro v={custo} key="c" />,
          custo ? `${pct(Math.min(1, gasto / custo))} já gasto` : '',
          'Custo com insumos, máquinas e equipe',
        ],
        [
          <Dinheiro v={receita - custo} key="m" />,
          receita ? `${pct((receita - custo) / receita)} da receita` : '',
          receita >= custo ? 'Margem prevista' : 'Prejuízo previsto',
        ],
      ]
    : [
        [
          <>
            {n0(haCampo)}
            <small>ha</small>
          </>,
          `${pct(haCampo / (ix.haLavoura || 1))} da lavoura`,
          'Área com lavoura em campo',
        ],
        [
          <>
            {n0(sacas / 1000)}
            <small>mil sc</small>
          </>,
          '',
          'Produção prevista na safra',
        ],
        [<>{n0(feitas)}</>, `${n0(ix.abertas.length)} por fazer`, 'Operações feitas na safra'],
      ]
  return (
    <div className="quadro-col">
      <Cartao
        titulo={r.veValores ? 'Dinheiro da safra' : 'Safra em números'}
        para={r.veValores ? '/resultado' : '/safra'}
        className="com-linha cresce-cartao"
      >
        <dl className="degraus">
          {degraus.map(([v, sup, t]) => (
            <div key={t}>
              <dd className="numero-grande">
                {v}
                {sup && <sup>{sup}</sup>}
              </dd>
              <dt className="legenda-num">{t}</dt>
            </div>
          ))}
        </dl>
        {r.veValores && receita > 0 && (
          <div className="parte-margem">
            <div className="trilho">
              <i style={{ width: `${Math.min(100, (custo / receita) * 100)}%` }} />
            </div>
            <p className="legenda-num">
              {custo <= receita
                ? `De cada R$ 100 que entram, R$ ${n0((custo / receita) * 100)} pagam a lavoura.`
                : 'O custo previsto passa da receita.'}
            </p>
          </div>
        )}
      </Cartao>
      {proxima && c && (
        <CartaoFoto foto={fotoCultura(c.nome)} para={`/talhao/${proxima.areaId}`} className="foto-canto" sizes="320px">
          <span className="canto">
            <b>
              {c.nome} {proxima.situacao === 'planejado' ? 'a plantar' : proxima.situacao === 'em_campo' ? 'colhe primeiro' : ''}
            </b>
            <small>
              {ix.area.get(proxima.areaId)?.nome},{' '}
              {quando(proxima.situacao === 'planejado' ? proxima.plantioPrevisto : (proxima.colheitaFinal ?? proxima.colheitaPrevista))}
            </small>
          </span>
        </CartaoFoto>
      )}
    </div>
  )
}

function AreaPorCultura() {
  const ix = useIndice(),
    l = useCulturas(),
    total = l.reduce((s, x) => s + x.ha, 0) || 1,
    maior = l[0],
    { r } = useDados()
  if (!maior)
    return (
      <Cartao titulo="Área plantada por cultura" className="com-linha central">
        <div className="vazio-dentro">
          <p>Nenhum cultivo planejado nesta safra.</p>
          <Link className="bt" to="/safra">
            Planejar plantio
          </Link>
        </div>
      </Cartao>
    )
  // Seis números sempre: as culturas da safra e, se sobrar lugar, o restante da propriedade.
  const mata = r.areas.filter(a => a.tipo === 'preservacao').reduce((s, a) => s + a.areaHa, 0),
    sacas = l.reduce((s, x) => s + x.sacas, 0)
  const numeros: [string | null, string, string, string][] = [
    ...l.slice(0, 6).map((x): [string, string, string, string] => [x.c.cor, txtHa(x.ha), pct(x.ha / total), x.c.nome]),
    ...([
      ['', txtHa(ix.haLavoura), '', 'Lavoura total'],
      ...(sacas ? [[null, sacas < 10_000 ? n0(sacas) : `${n0(sacas / 1000)} mil`, '', 'Sacas previstas']] : []),
      ...(mata ? [['', txtHa(mata), '', 'Mata preservada']] : []),
      [null, n0(ix.talhoes.length), '', 'Talhões'],
    ] as [string | null, string, string, string][]),
  ].slice(0, 6)
  return (
    <Cartao titulo="Área plantada por cultura" className="com-linha central" para="/safra">
      <div className="roda">
        <div className="roda-texto">
          <p className="numero-enorme">
            {n0((maior.ha / total) * 100)}
            <small>%</small>
          </p>
          <p>da área plantada na safra é de {maior.c.nome.toLowerCase()}</p>
        </div>
        <Rosca
          partes={l.map(x => ({ nome: x.c.nome, v: x.ha, cor: x.c.cor }))}
          fmt={v => `${txtHa(v)} ha`}
          traco={19}
          rotulo="Área plantada por cultura"
        >
          <picture className="espiga" aria-hidden>
            <source type="image/avif" srcSet="/fotos/espiga.avif" />
            <img src="/fotos/espiga.webp" alt="" />
          </picture>
        </Rosca>
      </div>
      <dl className="seis">
        {numeros.map(([cor, v, sup, t]) => (
          <div key={t}>
            <dd className="numero-grande">
              {cor && <i style={{ background: cor }} />}
              {v}
              {cor !== null && <small>ha</small>}
              {sup && <sup>{sup}</sup>}
            </dd>
            <dt className="legenda-num">{t}</dt>
          </div>
        ))}
      </dl>
    </Cartao>
  )
}

function Gente() {
  const { r, pode } = useDados(),
    ix = useIndice(),
    time = r.equipe.filter(p => p.ativo),
    agora = ix.abertas.filter(o => o.situacao === 'em_andamento'),
    o = agora[0] ?? ix.abertas.find(x => x.maquinaId)
  const maquina = ix.maquina.get(o?.maquinaId ?? '') ?? r.maquinas[0]
  // Produtividade em relação à meta: compara soja com soja e milho com milho.
  const colhidos = r.cultivos
    .filter(k => k.situacao === 'colhido' && k.producaoKg > 0 && k.metaScHa > 0)
    .map(k => ({ k, sc: k.producaoKg / ix.cultura.get(k.culturaId)!.kgSaca / k.areaHa }))
    .sort((a, b) => b.sc / b.k.metaScHa - a.sc / a.k.metaScHa)
  const passado = r.historico
    .filter(h => h.situacao === 'colhido' && h.producaoKg > 0)
    .map(h => ({ h, sc: h.producaoKg / (ix.cultura.get(h.culturaId)?.kgSaca ?? 60) / h.areaHa }))
    .sort((a, b) => b.h.fim.localeCompare(a.h.fim))[0]
  const top = colhidos[0],
    area = ix.area.get(top?.k.areaId ?? passado?.h.areaId ?? '')
  return (
    <div className="quadro-col">
      <Cartao titulo="Equipe" className="com-linha" para="/cadastros">
        <p className="numero-grande">
          {time.length}
          <small>{time.length === 1 ? 'pessoa' : 'pessoas'}</small>
          {agora.length > 0 && <sup>{agora.length === 1 ? '1 no campo' : `${agora.length} no campo`}</sup>}
        </p>
        <ul className="rostos">
          {time.slice(0, 8).map(p => (
            <li key={p.id} title={p.nome} data-agora={agora.some(x => x.operadorId === p.id) || undefined}>
              {iniciais(p.nome)}
            </li>
          ))}
          {pode('equipe') && time.length < 8 && (
            <li className="convida">
              <Link to="/cadastros" title="Convidar pessoa" aria-label="Convidar pessoa">
                <Plus size={17} strokeWidth={2} />
              </Link>
            </li>
          )}
        </ul>
        {time.length === 1 && pode('equipe') && (
          <p className="legenda-num separa">Convide quem trabalha com você. Cada um vê só a sua parte.</p>
        )}
      </Cartao>
      {maquina && (
        <CartaoFoto foto={fotoMaquina(maquina)} para={o ? '/operacoes' : '/maquinas'} className="foto-canto cresce-cartao" sizes="340px">
          <span className="canto">
            {agora.length > 0 && (
              <Medida cor="#8fe07a" className="viva">
                trabalhando agora
              </Medida>
            )}
            <b>{maquina.nome}</b>
            <small>
              {o
                ? `${o.titulo}, ${ix.area.get(o.areaId)?.nome}${agora.length ? '' : `, ${quando(o.dataPrevista)}`}`
                : `${n0(maquina.horimetro)} horas trabalhadas`}
            </small>
          </span>
        </CartaoFoto>
      )}
      {!maquina && pode('maquinas') && (
        <CartaoFoto foto="maquina-trator" para="/maquinas" className="foto-canto cresce-cartao" sizes="340px">
          <span className="canto">
            <b>Cadastre a primeira máquina</b>
            <small>Cada serviço passa a somar horas, diesel e custo.</small>
          </span>
        </CartaoFoto>
      )}
      {area && (
        <Cartao titulo="Talhão campeão" className="com-linha" para={`/talhao/${area.id}`}>
          <div className="linha campeao">
            <div className="cresce">
              <p className="numero-grande">1º</p>
              <p className="legenda-num">
                {area.nome},{' '}
                {top
                  ? `${n1(top.sc)} sc/ha de ${ix.cultura.get(top.k.culturaId)!.nome.toLowerCase()}, ${n0((top.sc / top.k.metaScHa) * 100)}% da meta`
                  : `${n1(passado!.sc)} sc/ha na última safra`}
              </p>
            </div>
            <Silhueta area={area} cor={corArea(area, ix)} tam={62} contorno="currentColor" />
          </div>
        </Cartao>
      )}
    </div>
  )
}

// ───────────── Lavoura de perto ─────────────
function DePerto() {
  const { r } = useDados(),
    ix = useIndice()
  const peso = (t: Area) => {
    const k = ix.atual.get(t.id)
    return (
      (ix.vigorBaixo.some(v => v.areaId === t.id) ? 4 : 0) +
      (r.ocorrencias.some(o => o.areaId === t.id && o.situacao === 'aberta') ? 3 : 0) +
      (ix.abertas.some(o => o.areaId === t.id && o.situacao === 'em_andamento') ? 2 : 0) +
      (k?.situacao === 'em_campo' ? 1 : 0)
    )
  }
  const l = [...ix.talhoes].sort((a, b) => peso(b) - peso(a) || b.areaHa - a.areaHa).slice(0, 5),
    [id, setId] = useState(''),
    t = l.find(x => x.id === id) ?? l[0]
  const k = ix.atual.get(t.id),
    c = k && ix.cultura.get(k.culturaId),
    n = ix.ndvi.get(t.id)?.at(-1),
    baixo = ix.vigorBaixo.find(v => v.areaId === t.id),
    solo = r.solo.filter(s => s.areaId === t.id).sort((a, b) => b.data.localeCompare(a.data))[0]
  const chuva = useChuva(t.fazendaId, 15),
    oc = r.ocorrencias.filter(o => o.areaId === t.id && o.situacao === 'aberta'),
    p = k && ix.progresso(k)
  const estado = (x: Area) => {
    if (ix.abertas.some(o => o.areaId === x.id && o.situacao === 'em_andamento')) return ['trabalho agora', '#8fe07a']
    if (r.ocorrencias.some(o => o.areaId === x.id && o.situacao === 'aberta')) return ['com alerta', '#ff8a66']
    if (ix.vigorBaixo.some(v => v.areaId === x.id)) return ['vigor baixo', '#f2cf3a']
    return (
      (
        {
          em_campo: ['em campo', '#8fc46a'],
          colhido: ['colhido', '#d9e1d8'],
          planejado: ['planejado', '#9cc7ec'],
          perdido: ['perdido', '#ff8a66'],
        } as Record<string, [string, string]>
      )[ix.atual.get(x.id)?.situacao ?? ''] ?? ['livre', '#d9e1d8']
    )
  }
  return (
    <section className="perto escuro" aria-label="Lavoura de perto">
      <div className="perto-foto" key={c?.nome}>
        <picture className="foto-cartao">
          <source
            type="image/avif"
            srcSet={`/fotos/${fotoCultura(c?.nome)}-1280.avif 1280w, /fotos/${fotoCultura(c?.nome)}-2560.avif 2560w`}
            sizes="(max-width: 1080px) 100vw, 70vw"
          />
          <img
            src={`/fotos/${fotoCultura(c?.nome)}-1280.webp`}
            alt=""
            decoding="async"
            style={{ objectPosition: focoDaFoto(fotoCultura(c?.nome)) }}
          />
        </picture>
      </div>
      <header>
        <div className="cresce">
          <h2>{c ? `${c.nome} em ${t.nome}` : t.nome}</h2>
          <p>
            {fino(t.areaHa)} ha
            {k &&
              p &&
              (k.situacao === 'em_campo'
                ? `, dia ${p.dia} de ${p.total}, colheita ${quando(k.colheitaPrevista)}`
                : k.situacao === 'planejado'
                  ? `, plantio ${quando(k.plantioPrevisto)}`
                  : k.colheitaFinal
                    ? `, colhido em ${data(k.colheitaFinal)}`
                    : '')}
          </p>
        </div>
        <Link to={`/talhao/${t.id}`} className="bt vidrado">
          Abrir talhão
        </Link>
      </header>
      <div className="mira" aria-hidden>
        <i />
      </div>
      <ul className="mira-medidas">
        <li>
          <Medida cor={n ? (baixo ? '#f2cf3a' : corNdvi(n.media)) : '#9aa79c'}>
            {n ? `Vigor ${ndviTxt(n.media)}${baixo ? ', abaixo do normal' : ''}` : 'Vigor ainda sem leitura'}
          </Medida>
        </li>
        <li>
          <Medida cor={solo?.ph != null ? (solo.vBases != null && solo.vBases < V_ALVO - 3 ? '#f2cf3a' : '#7ddb7a') : '#9aa79c'}>
            {solo?.ph != null ? `pH do solo ${n1(solo.ph)}` : 'Solo sem análise'}
          </Medida>
        </li>
        <li>
          <Medida cor={!chuva ? '#d9e1d8' : chuva.mm >= 20 ? '#7cc0f0' : '#f2cf3a'}>
            {chuva ? `${chuva.medida ? '' : 'cerca de '}${n0(chuva.mm)} mm de chuva em 15 dias` : 'Chuva ainda sem leitura'}
          </Medida>
        </li>
        <li>
          <Medida cor={oc.length ? '#ff8a66' : '#7ddb7a'}>
            {oc.length ? plural(oc.length, 'alerta aberto', 'alertas abertos') : 'Sem alertas'}
          </Medida>
        </li>
      </ul>
      <div className="perto-lista" role="group" aria-label="Escolher talhão">
        {l.map(x => {
          const [nomeEstado, cor] = estado(x)
          return (
            <button key={x.id} aria-pressed={x.id === t.id} onClick={() => setId(x.id)}>
              <Silhueta area={x} cor={corArea(x, ix)} tam={44} contorno="#fff" />
              <span>
                <b>{x.nome}</b>
                <small>
                  <i style={{ background: cor }} />
                  {nomeEstado}
                </small>
              </span>
            </button>
          )
        })}
      </div>
    </section>
  )
}

/** Média de vigor por cultura em cada passagem do satélite, ponderada pela área. */
function Vigor() {
  const { r } = useDados(),
    ix = useIndice()
  const series = useMemo(
    () =>
      r.culturas.flatMap((c): Serie[] => {
        const vivos = ix.talhoes.flatMap(t => {
            const k = ix.atual.get(t.id)
            return k?.situacao === 'em_campo' && k.culturaId === c.id ? [{ t, k }] : []
          }),
          dias = new Map<string, { s: number; ha: number }>()
        for (const { t, k } of vivos)
          for (const n of ix.ndvi.get(t.id) ?? [])
            if (n.data >= (k.plantioReal ?? k.plantioPrevisto)) {
              const d = dias.get(n.data) ?? { s: 0, ha: 0 }
              dias.set(n.data, { s: d.s + n.media * t.areaHa, ha: d.ha + t.areaHa })
            }
        const pontos = [...dias].map(([d, v]) => ({ x: Date.parse(d) / DIA, v: v.s / v.ha })).sort((a, b) => a.x - b.x)
        return pontos.length > 1 ? [{ nome: c.nome, cor: c.cor, pontos }] : []
      }),
    [r, ix],
  )
  const xs = series.flatMap(s => s.pontos.map(p => p.x)),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    dia = (x: number) => data(new Date(x * DIA).toISOString().slice(0, 10))
  return (
    <Cartao titulo="Vigor das lavouras" para="/?ver=vigor">
      {series.length ? (
        <>
          <Curvas
            series={series}
            min={0}
            max={1}
            fmt={v => ndviTxt(v)}
            fmtX={dia}
            marcas={[x0, x0 + (x1 - x0) / 2, x1]}
            altura={196}
            rotulo="Vigor médio por cultura desde o plantio"
          />
          <p className="legenda-num separa">Medido pelo satélite Sentinel-2 desde o plantio, sem drone nem sensor.</p>
        </>
      ) : (
        <div className="vazio-dentro">
          <p>O satélite mede cada talhão de graça, a cada cinco dias. As curvas aparecem depois de duas passagens sem nuvens.</p>
          <Link className="bt claro" to="/?ver=vigor">
            Buscar imagens
          </Link>
        </div>
      )}
    </Cartao>
  )
}
function Atencao() {
  const l = useAvisos(),
    certo = useEmDia().slice(0, Math.max(0, 6 - l.length))
  return (
    <Cartao titulo="Precisa de atenção" className="cresce-cartao" brilho={l.length ? 'dourado' : 'verde'}>
      {l.length > 0 ? <ListaAvisos l={l.slice(0, 5)} /> : <p className="numero-grande tudo-certo">Tudo em ordem</p>}
      {certo.length > 0 && l.length < 5 && (
        <ul className="em-dia">
          {certo.map(t => (
            <li key={t}>
              <Check size={16} strokeWidth={2.2} aria-hidden />
              {t}
            </li>
          ))}
        </ul>
      )}
    </Cartao>
  )
}

// ───────────── Tempo, tarefas e vendas ─────────────
function Tempo() {
  const { data: c } = useClima(),
    h = c && proximas(c, 48),
    a = h?.[0],
    j = h && melhorJanela(h)
  if (!c || !a)
    return (
      <Cartao titulo="Tempo" para="/clima">
        <p className="fraco">A previsão aparece quando houver internet.</p>
      </Cartao>
    )
  const agora = condicaoPulverizar(a),
    dia = umDia(c)
  return (
    <Cartao titulo="Tempo na fazenda" para="/clima" className="tempo">
      <div className="tempo-topo">
        <div>
          <p className="numero-enorme">{n0(a.temp)}°</p>
          <p className="linha">
            <IconeTempo codigo={a.codigo ?? c.dias[0].codigo} noite={a.noite} tam={20} /> {n0(dia.min)}° a {n0(dia.max)}° em 24 horas
          </p>
          <p className="linha fraco">
            <Droplets size={16} strokeWidth={1.7} /> {n0(a.umidade)}% de umidade
          </p>
        </div>
        {a.rumo !== undefined && (
          <figure>
            <Bussola graus={a.rumo} kmh={a.vento} tam={138} />
            <figcaption className="so-leitor">Vento de {rumo(a.rumo)}</figcaption>
          </figure>
        )}
      </div>
      <ul className="bolhas">
        {c.dias.slice(1, 6).map(d => (
          <li key={d.data}>
            <span>{semana(d.data)}</span>
            <IconeTempo codigo={d.codigo} tam={22} />
            <b>{n0(d.max)}°</b>
            <small>{d.chuva >= 0.5 ? `${n0(d.chuva)} mm` : 'seco'}</small>
          </li>
        ))}
      </ul>
      <div className="tempo-pulveriza">
        <p>
          <b>
            {agora.condicao === 'boa' ? 'Bom para pulverizar agora' : j ? `Pulverize ${j}` : 'Sem horário bom para pulverizar em 48 horas'}
          </b>
          <small>{agora.condicao === 'boa' ? 'Vento, umidade e temperatura no ponto certo.' : `Agora: ${agora.motivo}.`}</small>
        </p>
        <Horas hs={h} />
        <p className="linha entre fraco">
          <span>agora</span>
          <span>daqui a 48 horas</span>
        </p>
      </div>
    </Cartao>
  )
}

function Tarefas() {
  const { r } = useDados(),
    ix = useIndice(),
    feitas = r.operacoes
      .filter(o => o.concluidaEm)
      .sort((a, b) => b.concluidaEm!.localeCompare(a.concluidaEm!))
      .slice(0, 2)
  const abertas = [...ix.abertas.filter(o => o.situacao === 'em_andamento'), ...ix.abertas.filter(o => o.situacao === 'planejada')].slice(
      0,
      7 - feitas.length,
    ),
    total = r.operacoes.length,
    prontas = r.operacoes.filter(o => o.concluidaEm).length
  return (
    <Cartao
      titulo="Trabalho no campo"
      para="/operacoes"
      extra={total > 0 && <span className="legenda-num">{`${prontas} de ${total} feitas`}</span>}
    >
      {total > 0 && (
        <div className="trilho separa-baixo">
          <i style={{ width: `${(prontas / total) * 100}%` }} />
        </div>
      )}
      <ul className="afazeres">
        {[...abertas, ...feitas].map(o => (
          <li
            key={o.id}
            data-estado={
              o.concluidaEm ? 'feita' : o.situacao === 'em_andamento' ? 'agora' : ix.atrasadas.includes(o) ? 'atrasada' : 'aberta'
            }
          >
            <i aria-hidden>{o.concluidaEm && <Check size={13} strokeWidth={2.6} />}</i>
            <Link to="/operacoes">
              <b>{o.titulo}</b>
              <small>
                {[ix.area.get(o.areaId)?.nome, ix.pessoa.get(o.operadorId ?? '')?.nome.split(' ')[0]].filter(Boolean).join(', ')}
              </small>
            </Link>
            <span>
              {o.concluidaEm ? `feita ${quando(o.concluidaEm)}` : o.situacao === 'em_andamento' ? 'agora' : quando(o.dataPrevista)}
            </span>
          </li>
        ))}
        {!total && <li className="fraco">Nenhuma operação nesta safra.</li>}
      </ul>
      {abertas.length + feitas.length < 5 && <OlharAgora max={6 - abertas.length - feitas.length} />}
    </Cartao>
  )
}

/** Com pouco serviço marcado, o que vale conferir a pé na lavoura, conforme a fase. */
function OlharAgora({ max }: { max: number }) {
  const { r } = useDados(),
    ix = useIndice()
  const guia = r.cultivos
    .filter(k => k.situacao === 'em_campo')
    .sort((a, b) => b.areaHa - a.areaHa)
    .flatMap(k => {
      const c = ix.cultura.get(k.culturaId),
        g = c && oQueOlhar(c.nome, ix.progresso(k).p)
      return g ? [{ k, c, g }] : []
    })[0]
  if (!guia) return null
  return (
    <div className="entregas">
      <h4>
        Vale olhar em {ix.area.get(guia.k.areaId)?.nome}, {guia.c.nome.toLowerCase()} em {guia.g.fase.toLowerCase()}
      </h4>
      <ul className="olhar-agora">
        {guia.g.itens.slice(0, max).map(i => (
          <li key={i.nome}>
            <Link to={`/talhao/${guia.k.areaId}`}>
              <b>{i.nome}</b>
              <small>{i.onde}</small>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Quanto de cada grão já tem comprador, contra o que a safra deve produzir. */
function Vendas() {
  const { r } = useDados(),
    l = useCulturas(),
    ix = useIndice()
  if (!r.veValores) return <Cargas />
  const linhas = l
    .map(x => {
      const v = r.contratos.filter(c => c.culturaId === x.c.id)
      return {
        ...x,
        vendidas: v.reduce((s, c) => s + c.sacas, 0),
        preco: ix.preco(x.c.id),
        custoSc: x.ks.reduce((s, k) => s + ix.resultado(k).custo, 0) / (ix.preco(x.c.id) || Infinity),
        base: Math.max(
          x.sacas,
          v.reduce((s, c) => s + c.sacas, 0),
          1,
        ),
      }
    })
    .filter(x => x.sacas >= 1)
    .slice(0, 5)
  const entregas = r.contratos
    .filter(c => c.sacas - c.entregue >= 1)
    .sort((a, b) => a.entregaAte.localeCompare(b.entregaAte))
    .slice(0, 3)
  return (
    <Cartao titulo="Vendas da safra" para="/colheita">
      <ul className="vendas">
        {linhas.map(x => (
          <li key={x.c.id}>
            <Anel p={x.vendidas / x.base} cor={x.c.cor} tam={58} traco={6} />
            <span>
              <b>{x.c.nome}</b>
              <small>
                {n0(x.vendidas)} de {n0(x.base)} sacas vendidas
              </small>
            </span>
            <span className="vendas-preco">
              R$ {n0(x.preco)}
              <small>por saca</small>
            </span>
          </li>
        ))}
        {!linhas.length && <li className="fraco">As vendas aparecem quando houver cultivos planejados.</li>}
      </ul>
      {linhas.length + entregas.length < 4 && linhas.some(x => x.custoSc > 0) && (
        <div className="entregas">
          <h4>Quantas sacas pagam a lavoura</h4>
          <ul className="paga-lavoura">
            {linhas
              .filter(x => x.custoSc > 0)
              .map(x => (
                <li key={x.c.id}>
                  <div className="linha entre">
                    <span>{x.c.nome}</span>
                    <b>
                      {n0(x.custoSc)} de {n0(x.sacas)} sc
                    </b>
                  </div>
                  <div
                    className="trilho grosso"
                    role="img"
                    aria-label={`${n0(x.custoSc)} de ${n0(x.sacas)} sacas de ${x.c.nome.toLowerCase()} pagam o custo`}
                  >
                    <i style={{ width: `${Math.min(100, (x.custoSc / x.sacas) * 100)}%`, background: '#cc5c33' }} />
                  </div>
                  <small>
                    {x.custoSc < x.sacas
                      ? `As outras ${n0(x.sacas - x.custoSc)} sacas são sobra, ao preço de hoje.`
                      : 'Ao preço de hoje, a colheita prevista não cobre o custo.'}
                  </small>
                </li>
              ))}
          </ul>
          {!r.contratos.length && (
            <Link className="bt claro p" to="/colheita">
              Registrar contrato
            </Link>
          )}
        </div>
      )}
      {entregas.length > 0 && (
        <div className="entregas">
          <h4>Próximas entregas</h4>
          <ul>
            {entregas.map(c => (
              <li key={c.id}>
                <i className="ponto" style={{ background: ix.cultura.get(c.culturaId)?.cor }} />
                <span className="cresce">{c.comprador}</span>
                <span>
                  {n0(c.sacas - c.entregue)} sc até {data(c.entregaAte)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Cartao>
  )
}
/** Para quem não vê valores, as últimas cargas no lugar das vendas. */
function Cargas() {
  const { r } = useDados(),
    ix = useIndice()
  return (
    <Cartao titulo="Últimas cargas" para="/colheita">
      <ul className="afazeres">
        {r.cargas.slice(0, 7).map(c => {
          const k = ix.cultivo.get(c.cultivoId) as Cultivo | undefined
          return (
            <li key={c.id}>
              <Silhueta area={ix.area.get(k?.areaId ?? '')} cor={corArea(ix.area.get(k?.areaId ?? ''), ix)} tam={30} />
              <span className="cresce">
                <b>{n1(c.pesoLiquido / 1000)} t</b>
                <small>{ix.area.get(k?.areaId ?? '')?.nome}</small>
              </span>
              <span>{data(c.data)}</span>
            </li>
          )
        })}
        {!r.cargas.length && <li className="fraco">Nenhuma carga pesada nesta safra.</li>}
      </ul>
    </Cartao>
  )
}

// ───────────── Abertura no celular ─────────────
function Celular() {
  const { r, pode } = useDados(),
    ix = useIndice(),
    l = useCulturas()
      .filter(x => x.vivos.length)
      .slice(0, 2),
    { data: c } = useClima(),
    agora = ix.abertas.filter(o => o.situacao === 'em_andamento').length,
    time = r.equipe.filter(p => p.ativo).length
  return (
    <div className="painel-celular">
      <div className="celular-abre escuro">
        <div>
          <p>Área de lavoura</p>
          <p className="celular-num">
            {txtHa(ix.haLavoura)}
            <small>ha</small>
          </p>
        </div>
        <Link to={pode('operar') || pode('executar') ? '/operacoes' : '/cadastros'} className="vidro celular-equipe">
          <Tractor size={20} strokeWidth={1.6} />
          <span>{plural(time, 'pessoa', 'pessoas')}</span>
          <span className="linha">
            <Medida cor={agora ? '#8fe07a' : '#d9e1d8'}>{agora ? `${agora} no campo` : 'nenhuma no campo'}</Medida>
          </span>
        </Link>
      </div>
      <div className="celular-culturas">
        {l.map(x => (
          <Link to="/safra" key={x.c.id} className="cartao">
            <h3>
              {x.c.nome}
              <small>{txtHa(x.vivos.reduce((s, k) => s + k.areaHa, 0))} ha em campo</small>
            </h3>
            <span className="linha">
              <Anel p={x.p} cor={x.c.cor} tam={46} traco={5} />
              <span>do ciclo</span>
            </span>
            <span className="linha entre">
              Ver safra
              <i>
                <ArrowRight size={16} />
              </i>
            </span>
          </Link>
        ))}
        {!l.length && (
          <Link to="/safra" className="cartao largura-toda linha">
            <Sprout size={20} /> Nenhuma lavoura em campo agora
          </Link>
        )}
      </div>
      {c && (
        <Link to="/clima" className="celular-tempo">
          <Medida>
            <IconeTempo codigo={proximas(c, 1)[0]?.codigo ?? c.dias[0].codigo} noite={proximas(c, 1)[0]?.noite} tam={17} />{' '}
            {n0(proximas(c, 1)[0]?.temp ?? c.dias[0].max)} °C
          </Medida>
          <Medida Icone={Wind}>{n0(proximas(c, 1)[0]?.vento ?? 0)} km/h</Medida>
          <Medida Icone={CloudRain}>
            {c.dias.find(d => d.chuva >= 1)
              ? `Chuva ${quando(c.dias.find(d => d.chuva >= 1)!.data)}`
              : `Sem chuva até ${data(c.dias.at(-1)!.data)}`}
          </Medida>
        </Link>
      )}
    </div>
  )
}
