// Peças visuais: cartões de vidro, fotos, anéis, roscas, barras, curvas, matriz e bússola.
import { ArrowUpRight, type LucideIcon } from 'lucide-react'
import { type CSSProperties, type PointerEvent, type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { FotoCartao, semFoto, useDica } from './base.tsx'

// ───────────── Fotos ─────────────
const semAcento = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
const CULTURAS: [string, RegExp][] = [
  ['soja', /soja/],
  ['milho', /milho/],
  ['trigo', /trigo|triticale|cevada|centeio/],
  ['aveia', /aveia|azevem/],
  ['canola', /canola|colza/],
  ['arroz', /arroz/],
  ['feijao', /feijao|ervilha|lentilha|grao.de.bico/],
  ['cafe', /cafe/],
  ['algodao', /algodao/],
  ['cana', /\bcana\b|cana.de/],
  ['girassol', /girassol/],
  ['batata', /batata|mandioca|cenoura|beterraba/],
  ['uva', /uva|videira/],
  ['pastagem', /past(o|agem)|capim|braquiaria|gado|tifton/],
  ['laranja', /laranja|citr|limao|tangerina|bergamota/],
  ['tomate', /tomate|pimentao/],
  ['horta', /horta|alface|repolho|couve|brocolis|cebola|verdura/],
]
export const fotoCultura = (nome = '') => `cultura-${CULTURAS.find(([, r]) => r.test(semAcento(nome)))?.[0] ?? 'outra'}`
/** Fundo de página com a lavoura da cultura. */
export const fotoLavoura = (nome = '') =>
  /milho|sorgo/.test(semAcento(nome))
    ? 'lavoura-milho'
    : /trigo|aveia|cevada|centeio/.test(semAcento(nome))
      ? 'lavoura-trigo'
      : /canola|colza/.test(semAcento(nome))
        ? 'lavoura-canola'
        : 'talhao'
const GRAOS: [string, RegExp][] = [
  ['soja', /soja/],
  ['milho', /milho/],
  ['canola', /canola|colza|mostarda/],
  ['casca', /aveia|arroz|cevada/],
  ['feijao', /feijao|ervilha|lentilha|grao.de.bico/],
]
/** Textura do grão solto, para encher o silo. */
export const fotoGrao = (nome = '') => `/fotos/grao-${GRAOS.find(([, r]) => r.test(semAcento(nome)))?.[0] ?? 'trigo'}.webp`
const MAQUINAS: [string, RegExp][] = [
  ['colheitadeira', /colh(edora|eitadeira)/],
  ['pulverizador', /pulveriza/],
  ['caminhao', /caminh/],
  ['plantadeira', /plantadeira|semeadora|semeadeira/],
  ['distribuidor', /distribuidor|adubadora|calcar/],
  ['trator', /trator/],
]
/** Foto pelo tipo da máquina. Trator com implemento descrito no modelo aparece trabalhando com ele. */
export function fotoMaquina(m?: { nome?: string; tipo: string; modelo: string }) {
  const tipo = semAcento(m?.tipo ?? ''),
    tudo = `${tipo} ${semAcento(`${m?.modelo ?? ''} ${m?.nome ?? ''}`)}`,
    acha = (t: string) => MAQUINAS.find(([, r]) => r.test(t))?.[0]
  const f = (tipo.includes('trator') ? undefined : acha(tipo)) ?? acha(tudo) ?? 'outra'
  // Dois tratores comuns não repetem a mesma foto.
  return f === 'trator' && Number((m?.nome ?? '').match(/\d+/)?.[0] ?? 1) % 2 === 0 ? 'maquina-trator-2' : `maquina-${f}`
}
/** Foto pelo tipo de operação. */
export const fotoServico = (tipo = '') =>
  ({
    preparo: 'maquinas',
    plantio: 'maquina-plantadeira',
    adubacao: 'maquina-distribuidor',
    pulverizacao: 'maquina-pulverizador',
    irrigacao: 'clima',
    colheita: 'maquina-colheitadeira',
  })[tipo] ?? 'maquina-trator-2'
export const fotoInsumo = (categoria: string) =>
  `insumo-${{ Sementes: 'sementes', Fertilizantes: 'fertilizantes', Corretivos: 'corretivos', Outros: 'outros' }[categoria] ?? 'defensivos'}`

export { FotoCartao }

// ───────────── Cartões ─────────────
/** Cartão de vidro com título. O brilho na base indica o tom do assunto. */
export function Cartao({
  titulo,
  Icone,
  para,
  brilho,
  className = '',
  extra,
  children,
  style,
}: {
  titulo?: ReactNode
  Icone?: LucideIcon
  para?: string
  brilho?: 'dourado' | 'verde' | 'vermelho'
  className?: string
  extra?: ReactNode
  children: ReactNode
  style?: CSSProperties
}) {
  return (
    <section className={`cartao ${className}`} data-brilho={brilho} style={style}>
      {titulo && (
        <header>
          {Icone && <Icone size={17} strokeWidth={1.7} aria-hidden />}
          <h3>{titulo}</h3>
          {extra}
          {para && (
            <Link to={para} aria-label={typeof titulo === 'string' ? `Abrir ${titulo.toLowerCase()}` : 'Abrir'}>
              <ArrowUpRight size={18} strokeWidth={1.7} />
            </Link>
          )}
        </header>
      )}
      {children}
    </section>
  )
}
/** Cartão em que a foto ocupa tudo. Com `para` ou `tocar`, o cartão inteiro responde ao toque. */
export function CartaoFoto({
  foto,
  src,
  para,
  tocar,
  className = '',
  children,
  style,
  sizes,
  rotulo,
}: {
  foto?: string
  /** Endereço pronto, para fotos tiradas no campo. */ src?: string
  para?: string
  tocar?(): void
  className?: string
  children?: ReactNode
  style?: CSSProperties
  sizes?: string
  rotulo?: string
}) {
  const p = { className: `cartao-foto escuro ${className}`, style, 'aria-label': rotulo }
  const dentro = (
    <>
      {src ? (
        <picture className="foto-cartao">
          <img src={src} alt="" loading="lazy" decoding="async" onError={semFoto} />
        </picture>
      ) : (
        <FotoCartao nome={foto!} sizes={sizes} />
      )}
      {children}
    </>
  )
  return para ? (
    <Link to={para} {...p}>
      {dentro}
    </Link>
  ) : tocar ? (
    <button type="button" onClick={tocar} {...p}>
      {dentro}
    </button>
  ) : (
    <div {...p}>{dentro}</div>
  )
}
/** Medida curta em pílula, com ponto de cor quando ela tem situação. */
export const Medida = ({
  Icone,
  cor,
  children,
  className = '',
  style,
}: {
  Icone?: LucideIcon
  cor?: string
  children: ReactNode
  className?: string
  style?: CSSProperties
}) => (
  <span className={`medida ${className}`} style={style}>
    {Icone && <Icone size={15} strokeWidth={1.7} aria-hidden />}
    {cor && <i style={{ background: cor }} />}
    <span>{children}</span>
  </span>
)

// ───────────── Anel e rosca ─────────────
export function Anel({
  p,
  cor = 'var(--canola)',
  tam = 56,
  traco = 5,
  children,
}: {
  p: number
  cor?: string
  tam?: number
  traco?: number
  children?: ReactNode
}) {
  const r = (tam - traco) / 2,
    c = 2 * Math.PI * r,
    v = Math.max(0, Math.min(1, p)),
    m = tam / 2
  return (
    <span className="anel" style={{ width: tam, height: tam }}>
      <svg viewBox={`0 0 ${tam} ${tam}`} aria-hidden>
        <circle cx={m} cy={m} r={r} fill="none" stroke="currentColor" strokeOpacity=".18" strokeWidth={traco} />
        {v > 0 && (
          <circle
            cx={m}
            cy={m}
            r={r}
            fill="none"
            stroke={cor}
            strokeWidth={traco}
            strokeLinecap="round"
            strokeDasharray={`${v * c} ${c}`}
            transform={`rotate(-90 ${m} ${m})`}
          />
        )}
      </svg>
      <span>{children ?? `${Math.round(v * 100)}%`}</span>
    </span>
  )
}
export interface Parte {
  nome: string
  v: number
  cor: string
}
export function Rosca({
  partes,
  fmt,
  traco = 20,
  rotulo,
  children,
}: {
  partes: Parte[]
  fmt(v: number): string
  traco?: number
  rotulo: string
  children?: ReactNode
}) {
  const dica = useDica(),
    ps = partes.filter(p => p.v > 0),
    total = ps.reduce((s, p) => s + p.v, 0) || 1,
    r = 150 - traco / 2,
    c = 2 * Math.PI * r
  let i = 0
  return (
    <div className="rosca" role="img" aria-label={`${rotulo}: ${ps.map(p => `${p.nome} ${fmt(p.v)}`).join(', ')}`}>
      <svg viewBox="0 0 300 300" aria-hidden>
        <circle cx="150" cy="150" r={r} fill="none" stroke="currentColor" strokeOpacity=".08" strokeWidth={traco} />
        {ps.map(p => {
          const f = p.v / total,
            ini = i,
            folga = ps.length > 1 ? 3 : 0
          i += f
          return (
            <circle
              key={p.nome}
              cx="150"
              cy="150"
              r={r}
              fill="none"
              stroke={p.cor}
              strokeWidth={traco}
              strokeDasharray={`${Math.max(f * c - folga, 1)} ${c}`}
              strokeDashoffset={-(ini * c + folga / 2)}
              transform="rotate(-90 150 150)"
              {...dica(`${p.nome}\n${fmt(p.v)}, ${Math.round(f * 100)} %`)}
            />
          )
        })}
      </svg>
      {children}
    </div>
  )
}

// ───────────── Barras com o que falta em hachura ─────────────
export interface Viva {
  nome: string
  p: number
  cor: string
  dica: string
  sub?: string
}
export function BarrasVivas({ itens, altura = 176 }: { itens: Viva[]; altura?: number }) {
  const dica = useDica()
  return (
    <ul className="vivas">
      {itens.map(i => {
        const p = Math.max(0, Math.min(1, i.p)) * 100
        return (
          <li key={i.nome} {...dica(i.dica)}>
            <div style={{ height: altura }}>
              <i style={{ height: `${p}%`, background: i.cor }} />
              <em style={{ bottom: `clamp(5px, calc(${p}% - 45px), calc(100% - 45px))` }}>{Math.round(p)}%</em>
            </div>
            <b>{i.nome}</b>
            {i.sub && <small>{i.sub}</small>}
          </li>
        )
      })}
    </ul>
  )
}

// ───────────── Matriz de situação ─────────────
export interface Celula {
  estado: 'bom' | 'atencao' | 'ruim' | 'nada'
  dica: string
}
const ESTADO = { bom: 'em ordem', atencao: 'atenção', ruim: 'precisa de ação', nada: 'sem dado' }
export function Matriz({
  colunas,
  linhas,
  tocar,
}: {
  colunas: string[]
  linhas: { id: string; nome: string; celulas: Celula[]; ativa?: boolean }[]
  tocar?(id: string): void
}) {
  const dica = useDica()
  return (
    <>
      <table className="matriz">
        <thead>
          <tr>
            <th>
              <span className="so-leitor">Talhão</span>
            </th>
            {colunas.map(c => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map(l => (
            <tr key={l.id} data-ativa={l.ativa || undefined}>
              <th scope="row">{tocar ? <button onClick={() => tocar(l.id)}>{l.nome}</button> : l.nome}</th>
              {l.celulas.map((c, i) => (
                <td key={colunas[i]}>
                  <i className={c.estado} {...dica(`${l.nome}, ${colunas[i].toLowerCase()}\n${c.dica}`)}>
                    <span className="so-leitor">
                      {ESTADO[c.estado]}: {c.dica}
                    </span>
                  </i>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="matriz-legenda">
        {(['bom', 'atencao', 'ruim'] as const).map(e => (
          <li key={e}>
            <i className={e} />
            {ESTADO[e]}
          </li>
        ))}
      </ul>
    </>
  )
}

// ───────────── Curvas com ponteiro ─────────────
export function useLargura<T extends HTMLElement>(padrao = 600) {
  const ref = useRef<T>(null),
    [w, setW] = useState(padrao)
  // Mede antes da primeira pintura: um gráfico mais largo que a tela mudaria a escala da página no celular.
  useLayoutEffect(() => {
    const medir = (l: number) => l && setW(Math.max(220, Math.round(l))),
      e = ref.current!,
      c = getComputedStyle(e),
      o = new ResizeObserver(([x]) => medir(x.contentRect.width))
    medir(e.clientWidth - parseFloat(c.paddingLeft) - parseFloat(c.paddingRight))
    o.observe(e)
    return () => o.disconnect()
  }, [])
  return [ref, w] as const
}
/** Curva suave que não passa dos valores medidos. */
function suave(p: [number, number][]) {
  if (p.length < 3) return p.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join('')
  const n = p.length,
    d = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0] || 1)),
    m = p.map((_, i) => (i === 0 ? d[0] : i === n - 1 ? d[n - 2] : d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2))
  d.forEach((k, i) => {
    if (!k) return void (m[i] = m[i + 1] = 0)
    const a = m[i] / k,
      b = m[i + 1] / k,
      s = a * a + b * b
    if (s > 9) {
      const t = 3 / Math.sqrt(s)
      m[i] = t * a * k
      m[i + 1] = t * b * k
    }
  })
  return p.slice(1).reduce(
    (s, q, i) => {
      const h = (q[0] - p[i][0]) / 3
      return `${s}C${(p[i][0] + h).toFixed(1)} ${(p[i][1] + m[i] * h).toFixed(1)} ${(q[0] - h).toFixed(1)} ${(q[1] - m[i + 1] * h).toFixed(1)} ${q[0].toFixed(1)} ${q[1].toFixed(1)}`
    },
    `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}`,
  )
}
export interface Serie {
  nome: string
  cor: string
  pontos: { x: number; v: number }[]
  fundo?: boolean
}
export function Curvas({
  series,
  min,
  max,
  fmt,
  fmtX,
  marcas,
  altura = 210,
  agora,
  pontos: comPontos = true,
  rotulo,
}: {
  series: Serie[]
  min: number
  max: number
  fmt(v: number): string
  fmtX(x: number): string
  /** Posições rotuladas no eixo horizontal. */ marcas: number[]
  altura?: number
  agora?: number
  pontos?: boolean
  rotulo: string
}) {
  const [ref, W] = useLargura<HTMLDivElement>(),
    [alvo, setAlvo] = useState<number | null>(null)
  const xs = series.flatMap(s => s.pontos.map(p => p.x)),
    x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    E = 42,
    D = 12,
    T = 12,
    B = 26
  const px = (x: number) => E + ((x - x0) / (x1 - x0 || 1)) * (W - E - D),
    py = (v: number) => T + (1 - (Math.max(min, Math.min(max, v)) - min) / (max - min || 1)) * (altura - T - B)
  const niveis = [0, 1, 2, 3].map(i => min + ((max - min) * i) / 3)
  // Em tela estreita ficam só as datas que cabem sem encostar uma na outra; a primeira e a última sempre aparecem.
  const fim = marcas.at(-1)!,
    visiveis = marcas.reduce<number[]>(
      (l, x) => (!l.length || x === fim || (px(x) - px(l.at(-1)!) >= (l.length > 1 ? 58 : 80) && px(fim) - px(x) >= 80) ? [...l, x] : l),
      [],
    )
  const mover = (e: PointerEvent) => {
    const r = e.currentTarget.getBoundingClientRect(),
      mx = ((e.clientX - r.left) / r.width) * W
    setAlvo(xs.reduce((m, x) => (Math.abs(px(x) - mx) < Math.abs(px(m) - mx) ? x : m), xs[0]))
  }
  const lidos =
    alvo === null
      ? []
      : series
          .map(s => ({ s, p: s.pontos.reduce((m, p) => (Math.abs(p.x - alvo) < Math.abs(m.x - alvo) ? p : m), s.pontos[0]) }))
          .filter(l => l.p && Math.abs(px(l.p.x) - px(alvo)) < 26)
  return (
    <div className="curvas" ref={ref}>
      <svg
        width={W}
        height={altura}
        viewBox={`0 0 ${W} ${altura}`}
        role="img"
        aria-label={rotulo}
        onPointerMove={mover}
        onPointerDown={mover}
        onPointerLeave={() => setAlvo(null)}
      >
        {niveis.map(v => (
          <g key={v}>
            <line x1={E} x2={W - D} y1={py(v)} y2={py(v)} className="curva-grade" />
            <text x={E - 8} y={py(v) + 4} textAnchor="end">
              {fmt(v)}
            </text>
          </g>
        ))}
        {visiveis.map((x, i) => (
          <text
            key={x}
            x={px(x)}
            y={altura - 7}
            textAnchor={i === 0 && px(x) < E + 20 ? 'start' : x === fim && px(x) > W - 40 ? 'end' : 'middle'}
          >
            {fmtX(x)}
          </text>
        ))}
        {agora !== undefined && <line x1={px(agora)} x2={px(agora)} y1={T - 6} y2={altura - B} className="curva-agora" />}
        {series.map(s => {
          const p = s.pontos.map((q): [number, number] => [px(q.x), py(q.v)]),
            d = suave(p)
          return (
            <g key={s.nome}>
              {s.fundo && p.length > 1 && (
                <path d={`${d}L${p.at(-1)![0]} ${altura - B}L${p[0][0]} ${altura - B}Z`} fill={s.cor} opacity=".16" />
              )}
              <path d={d} fill="none" stroke={s.cor} strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
              {comPontos && p.map(([x, y], i) => <circle key={i} cx={x} cy={y} r="3" fill={s.cor} />)}
            </g>
          )
        })}
        {alvo !== null && <line x1={px(alvo)} x2={px(alvo)} y1={T - 6} y2={altura - B} className="curva-ponteiro" />}
        {lidos.map(({ s, p }) => (
          <circle key={s.nome} cx={px(p.x)} cy={py(p.v)} r="5.5" fill={s.cor} className="curva-alvo" />
        ))}
      </svg>
      {alvo !== null && lidos.length > 0 && (
        <div className="curva-dica" style={px(alvo) > W / 2 ? { right: W - px(alvo) + 14 } : { left: px(alvo) + 14 }}>
          {fmtX(alvo)}
          {lidos.map(({ s, p }) => (
            <span key={s.nome}>
              <i style={{ background: s.cor }} />
              {series.length > 1 && s.nome}
              <b>{fmt(p.v)}</b>
            </span>
          ))}
        </div>
      )}
      {series.length > 1 && (
        <ul className="curvas-legenda">
          {series.map(s => (
            <li key={s.nome}>
              <i style={{ background: s.cor }} />
              {s.nome}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

// ───────────── Vento ─────────────
const RUMOS = ['norte', 'nordeste', 'leste', 'sudeste', 'sul', 'sudoeste', 'oeste', 'noroeste']
/** `graus` é de onde o vento vem. */
export const rumo = (graus: number) => RUMOS[Math.round(graus / 45) % 8]
export const Bussola = ({ graus, kmh, tam = 168 }: { graus: number; kmh: number; tam?: number }) => (
  <svg
    className="bussola"
    width={tam}
    height={tam}
    viewBox="0 0 168 168"
    role="img"
    aria-label={`Vento de ${rumo(graus)}, ${Math.round(kmh)} km/h`}
  >
    <circle cx="84" cy="84" r="66" fill="none" stroke="currentColor" strokeOpacity=".16" />
    {Array.from({ length: 36 }, (_, i) => (
      <line
        key={i}
        x1="84"
        x2="84"
        y1="18"
        y2={i % 9 ? 24 : 30}
        stroke="currentColor"
        strokeOpacity={i % 9 ? 0.32 : 0.8}
        strokeWidth="1.4"
        transform={`rotate(${i * 10} 84 84)`}
      />
    ))}
    {['N', 'L', 'S', 'O'].map((l, i) => (
      <text key={l} x={84 + Math.sin((i * Math.PI) / 2) * 76} y={84 - Math.cos((i * Math.PI) / 2) * 76 + 4} textAnchor="middle">
        {l}
      </text>
    ))}
    <g transform={`rotate(${graus + 180} 84 84)`}>
      <path d="M84 33 94 54 84 48.500 74 54Z" fill="var(--canola)" />
      <path d="M84 122V134" stroke="var(--canola)" strokeWidth="3" strokeLinecap="round" />
    </g>
    <text x="84" y="90" textAnchor="middle" className="bussola-num">
      {Math.round(kmh)}
    </text>
    <text x="84" y="106" textAnchor="middle">
      km/h
    </text>
  </svg>
)
