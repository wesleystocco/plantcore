import { X } from 'lucide-react'
import {
  createContext,
  useContext,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type MouseEvent,
  type ReactNode,
} from 'react'
import { createPortal } from 'react-dom'
import { Link, useSearchParams } from 'react-router'
import { focoDaFoto } from './foco.ts'
import { tomDaFoto } from './tons.ts'
import type { Area } from '../tipos.ts'

export type Tema = 'escuro' | 'claro'
/** A tela escura é a padrão. A clara serve para ler no sol, e a escolha fica guardada no aparelho. */
export function useTema() {
  const [tema, setTema] = useState<Tema>(() => (document.documentElement.dataset.tema === 'claro' ? 'claro' : 'escuro'))
  const mudar = (t: Tema) => {
    if (t === 'claro') document.documentElement.dataset.tema = t
    else delete document.documentElement.dataset.tema
    localStorage.setItem('tema', t)
    setTema(t)
  }
  return [tema, mudar] as const
}

/** Abre o item de um endereço como /estoque?p=ID e depois limpa o endereço, para o botão voltar não abrir de novo. */
export function useAbrirPorLink(chave: string, abrir: (id: string) => void) {
  const [busca, mudar] = useSearchParams(),
    id = busca.get(chave)
  useEffect(() => {
    if (!id) return
    abrir(id)
    mudar({}, { replace: true })
  }, [id])
}

/** Sem internet, uma foto que ainda não foi baixada deixa só o tom dela no lugar, nunca um ícone quebrado. */
export const semFoto = (e: { currentTarget: HTMLImageElement }) => {
  e.currentTarget.style.visibility = 'hidden'
}
/** Foto de fundo em alta resolução: o navegador escolhe até 3840 px conforme a tela. */
export function Foto({ nome, foco = 'center', sizes = '100vw', alt = '' }: { nome: string; foco?: string; sizes?: string; alt?: string }) {
  return (
    <picture style={tomDaFoto(nome)}>
      <source type="image/avif" srcSet={[1280, 2560, 3840].map(w => `/fotos/${nome}-${w}.avif ${w}w`).join(', ')} sizes={sizes} />
      <img
        src={`/fotos/${nome}-2560.webp`}
        alt={alt}
        decoding="async"
        fetchPriority="high"
        style={{ objectPosition: foco }}
        onError={semFoto}
      />
    </picture>
  )
}
export const Simbolo = ({ tam = 32 }: { tam?: number }) => (
  <svg width={tam} height={tam} viewBox="6 3 52 57" aria-hidden>
    <path d="M9 21C21 21 30 29 30 42V57C18 57 9 49 9 36Z" fill="#a4d67c" />
    <path d="M55 21C43 21 34 29 34 42V57C46 57 55 49 55 36Z" fill="#4fa35c" />
    <circle cx="32" cy="13.5" r="8" fill="#f2cf3a" />
  </svg>
)
export const Marca = () => (
  <Link to="/" className="marca" aria-label="Plantcore, ir para o início">
    <Simbolo />
    <span>Plantcore</span>
  </Link>
)

/** A forma real do talhão, usada como identidade em todas as telas. */
export function Silhueta({
  area,
  cor,
  tam = 38,
  contorno,
}: {
  area?: Pick<Area, 'geometria'>
  cor: string
  tam?: number
  contorno?: string
}) {
  const d = useMemo(() => {
    if (!area) return ''
    const polis = area.geometria.type === 'Polygon' ? [area.geometria.coordinates] : area.geometria.coordinates
    const pts = polis.flatMap(p => p[0]),
      lat = (pts[0][1] * Math.PI) / 180,
      kx = Math.cos(lat)
    const xs = pts.map(p => p[0] * kx),
      ys = pts.map(p => -p[1])
    const x0 = Math.min(...xs),
      y0 = Math.min(...ys),
      w = Math.max(...xs) - x0,
      h = Math.max(...ys) - y0,
      e = 36 / Math.max(w, h)
    const dx = 2 + (36 - w * e) / 2,
      dy = 2 + (36 - h * e) / 2
    return polis
      .map(p =>
        p
          .map(a => 'M' + a.map(c => `${((c[0] * kx - x0) * e + dx).toFixed(1)} ${((-c[1] - y0) * e + dy).toFixed(1)}`).join('L') + 'Z')
          .join(''),
      )
      .join('')
  }, [area])
  return (
    <svg width={tam} height={tam} viewBox="0 0 40 40" aria-hidden>
      <path d={d} fill={cor} fillRule="evenodd" stroke={contorno} strokeWidth={contorno ? 1.2 : 0} strokeLinejoin="round" />
    </svg>
  )
}

export function Faixa({
  foto,
  foco,
  titulo,
  sub,
  numeros,
  children,
}: {
  foto: string
  foco?: string
  titulo: string
  sub?: ReactNode
  numeros?: [ReactNode, string][]
  children?: ReactNode
}) {
  useEffect(() => {
    document.title = `${titulo} | Plantcore`
  }, [titulo])
  return (
    <header className="faixa escuro">
      <div className="cenario" aria-hidden>
        <Foto nome={foto} foco={foco} />
      </div>
      <div className="faixa-corpo">
        <div>
          <h1>{titulo}</h1>
          {sub && <p className="faixa-sub">{sub}</p>}
          {children}
        </div>
        {numeros && (
          <div className="numeros vidro">
            {numeros.map(([v, r]) => (
              <div key={r}>
                <b>{v}</b>
                <span>{r}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </header>
  )
}
/** Painel com título. Listas e tabelas encostam nas bordas; o resto do conteúdo vai dentro de `.miolo`. Com `solta`, fica só o título e quem está dentro traz os próprios cartões. */
export function Secao({
  titulo,
  sub,
  acao,
  children,
  solta,
}: {
  titulo: string
  sub?: ReactNode
  acao?: ReactNode
  children: ReactNode
  solta?: boolean
}) {
  return (
    <section className={solta ? 'secao solta' : 'secao'}>
      <header>
        <div>
          <h2>{titulo}</h2>
          {sub && <p>{sub}</p>}
        </div>
        {acao}
      </header>
      {children}
    </section>
  )
}
/** O que ainda não tem nada: com `foto`, a imagem do assunto acompanha o convite. */
export const Vazio = ({ titulo, children, acao, foto }: { titulo: string; children?: ReactNode; acao?: ReactNode; foto?: string }) =>
  foto ? (
    <div className="vazio com-foto">
      <FotoCartao nome={foto} sizes="(max-width: 720px) 100vw, 620px" />
      <div>
        <b>{titulo}</b>
        <p>{children}</p>
        {acao}
      </div>
    </div>
  ) : (
    <div className="vazio">
      <b>{titulo}</b>
      {children}
      {acao && <div>{acao}</div>}
    </div>
  )

/** Foto de cartão, até 1280 px. Os fundos de página usam `Foto`, que vai até 3840, e também servem aqui. */
export const FotoCartao = ({ nome, sizes = '420px', alt = '' }: { nome: string; sizes?: string; alt?: string }) => {
  const [a, b] = /^(cultura|insumo|maquina)-/.test(nome) ? [640, 1280] : [1280, 2560]
  return (
    <picture className="foto-cartao" style={tomDaFoto(nome)}>
      <source type="image/avif" srcSet={`/fotos/${nome}-${a}.avif ${a}w, /fotos/${nome}-${b}.avif ${b}w`} sizes={sizes} />
      <img
        src={`/fotos/${nome}-${b}.webp`}
        alt={alt}
        loading="lazy"
        decoding="async"
        style={{ objectPosition: focoDaFoto(nome) }}
        onError={semFoto}
      />
    </picture>
  )
}
export const Selo = ({ tipo = '', children }: { tipo?: '' | 'bom' | 'atencao' | 'ruim'; children: ReactNode }) => (
  <span className={`selo ${tipo}`}>{children}</span>
)
export function Opcoes<T extends string>({
  valor,
  mudar,
  itens,
  rotulo,
}: {
  valor: T
  mudar(v: T): void
  itens: [T, string][]
  rotulo: string
}) {
  return (
    <div className="opcoes" role="group" aria-label={rotulo}>
      {itens.map(([v, r]) => (
        <button key={v} type="button" aria-pressed={v === valor} onClick={() => mudar(v)}>
          {r}
        </button>
      ))}
    </div>
  )
}

/** Painel lateral para formulários (sobe da base no celular). */
export function Gaveta({
  titulo,
  sub,
  fechar,
  children,
  travada,
  foto,
}: {
  titulo: string
  sub?: ReactNode
  fechar(): void
  children: ReactNode
  /** Com algo digitado, tocar fora não descarta. */ travada?: boolean
  /** Foto do assunto atrás do título. */ foto?: string
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId()
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])
  // No corpo da página, e não dentro do cartão que a abriu, para seguir o tema e não as cores do cartão.
  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={e => {
        e.preventDefault()
        fechar()
      }}
      onMouseDown={e => {
        if (e.target === ref.current && !travada) fechar()
      }}
    >
      <div className="gaveta">
        <header className={foto ? 'com-foto escuro' : undefined}>
          {foto && <FotoCartao key={foto} nome={foto} sizes="560px" />}
          <div>
            <h2 id={id}>{titulo}</h2>
            {sub && <p className="fraco">{sub}</p>}
          </div>
          <button type="button" className="redondo neutro" onClick={fechar} aria-label="Fechar">
            <X size={19} />
          </button>
        </header>
        {children}
      </div>
    </dialog>,
    document.body,
  )
}

/** Botão para ações que apagam algo: o primeiro toque pede confirmação, o segundo faz. */
export function BotaoSeguro({
  children,
  confirmar,
  fazer,
  className = 'bt perigo',
}: {
  children: ReactNode
  confirmar: string
  fazer(): Promise<unknown> | void
  className?: string
}) {
  const [certeza, setCerteza] = useState(false),
    [ocupado, setOcupado] = useState(false)
  useEffect(() => {
    if (!certeza) return
    const t = setTimeout(() => setCerteza(false), 5000)
    return () => clearTimeout(t)
  }, [certeza])
  return (
    <button
      type="button"
      className={className}
      disabled={ocupado}
      onClick={async () => {
        if (!certeza) return setCerteza(true)
        setOcupado(true)
        try {
          await fazer()
        } finally {
          setOcupado(false)
          setCerteza(false)
        }
      }}
    >
      {certeza ? confirmar : children}
    </button>
  )
}

// ───────────── Dica ao passar o cursor ou tocar ─────────────
const DicaC = createContext<(t: string | null, x?: number, y?: number) => void>(() => {})
export function ComDica({ children }: { children: ReactNode }) {
  const [d, setD] = useState<{ t: string; x: number; y: number } | null>(null)
  return (
    <DicaC value={(t, x = 0, y = 0) => setD(t ? { t, x, y } : null)}>
      {children}
      {d && (
        <div
          className="dica"
          role="status"
          style={{ left: Math.min(d.x + 14, innerWidth - 290), top: d.y > innerHeight - 120 ? d.y - 90 : d.y + 16 }}
        >
          {d.t}
        </div>
      )}
    </DicaC>
  )
}
export function useDica() {
  const m = useContext(DicaC)
  return (t: string) => ({
    onMouseMove: (e: MouseEvent) => m(t, e.clientX, e.clientY),
    onMouseLeave: () => m(null),
    onClick: (e: MouseEvent) => m(t, e.clientX, e.clientY),
  })
}

// ───────────── Gráficos ─────────────
/** Com `partes`, cada coluna é empilhada na ordem recebida. */
export function Colunas({
  itens,
  altura = 190,
  rotulos = true,
}: {
  itens: { nome: string; v: number; txt: string; cor: string; dica?: string; partes?: { nome: string; v: number; cor: string }[] }[]
  altura?: number
  rotulos?: boolean
}) {
  const dica = useDica(),
    max = Math.max(...itens.map(i => i.v), 1)
  // Com muitas colunas, o celular mostra só o valor da maior e o da última; tocar em uma coluna mostra o dela.
  const maior = itens.findIndex(i => i.v === max),
    ultima = itens.findLastIndex(i => i.v > 0)
  return (
    <div className={rotulos ? 'barras' : 'barras sem-rotulo'} data-muitas={itens.length > 8 || undefined} style={{ height: altura }}>
      {itens.map((i, k) => (
        <div key={k} {...dica(i.dica ?? `${i.nome}\n${i.txt}`)}>
          {rotulos && <em data-chave={k === maior || k === ultima || undefined}>{i.txt}</em>}
          <i
            style={
              { '--p': Math.max(i.v / max, i.v ? 0.015 : 0), background: i.partes && i.partes.length > 1 ? 'none' : i.cor } as CSSProperties
            }
          >
            {i.partes && i.partes.length > 1 && i.partes.map(p => <u key={p.nome} style={{ flex: p.v, background: p.cor }} />)}
          </i>
          <span>{i.nome}</span>
        </div>
      ))}
    </div>
  )
}
/** Linha do tempo com cursor. Mostra só o que foi medido, com um ponto em cada medição. */
export function Linha({
  pontos,
  min,
  max,
  fmt,
  cor = 'var(--folha)',
  rotuloData,
}: {
  pontos: { d: string; v: number }[]
  min: number
  max: number
  fmt(v: number): string
  cor?: string
  rotuloData(d: string): string
}) {
  const [i, setI] = useState<number | null>(null),
    W = 640,
    H = 200,
    t = pontos.map(p => Date.parse(p.d)),
    t0 = t[0],
    t1 = t.at(-1)!
  const x = (k: number) => 38 + (t1 === t0 ? 0.5 : (t[k] - t0) / (t1 - t0)) * (W - 58),
    y = (v: number) => 14 + (1 - (v - min) / (max - min)) * (H - 44)
  const mover = (cx: number, el: Element) => {
    const r = el.getBoundingClientRect(),
      px = ((cx - r.left) / r.width) * W
    setI(t.reduce((m, _, k) => (Math.abs(x(k) - px) < Math.abs(x(m) - px) ? k : m), 0))
  }
  const marcas = [min, (min + max) / 2, max],
    ult = pontos.length - 1,
    s = i ?? ult
  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      width="100%"
      role="img"
      aria-label={`De ${fmt(pontos[0].v)} em ${rotuloData(pontos[0].d)} a ${fmt(pontos[ult].v)} em ${rotuloData(pontos[ult].d)}`}
      onPointerMove={e => mover(e.clientX, e.currentTarget)}
      onPointerLeave={() => setI(null)}
      style={{ touchAction: 'pan-y', display: 'block' }}
    >
      {marcas.map(m => (
        <g key={m}>
          <line x1="38" x2={W - 14} y1={y(m)} y2={y(m)} stroke="var(--risco)" />
          <text x="0" y={y(m) + 4} fontSize="13" fill="var(--tinta-2)">
            {fmt(m)}
          </text>
        </g>
      ))}
      <text x="38" y={H - 6} fontSize="13" fill="var(--tinta-2)">
        {rotuloData(pontos[0].d)}
      </text>
      <text x={W - 14} y={H - 6} fontSize="13" textAnchor="end" fill="var(--tinta-2)">
        {rotuloData(pontos[ult].d)}
      </text>
      {i !== null && <line x1={x(i)} x2={x(i)} y1="8" y2={H - 28} stroke="var(--tinta-3)" />}
      <polyline
        points={pontos.map((p, k) => `${x(k)},${y(p.v)}`).join(' ')}
        fill="none"
        stroke={cor}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      {pontos.map((p, k) => (
        <circle key={k} cx={x(k)} cy={y(p.v)} r={k === s ? 6 : 4} fill={cor} stroke="var(--caixa)" strokeWidth="2" />
      ))}
      <text
        x={Math.max(60, Math.min(W - 60, x(s)))}
        y={Math.max(12, y(pontos[s].v) - 14)}
        fontSize="14"
        fontWeight="600"
        textAnchor="middle"
        fill="var(--tinta)"
      >
        {fmt(pontos[s].v)}
        {i !== null ? `, ${rotuloData(pontos[s].d)}` : ''}
      </text>
    </svg>
  )
}
export function Pilha({
  partes,
  fmt,
  legenda = true,
}: {
  partes: { nome: string; v: number; cor: string }[]
  fmt(v: number): string
  legenda?: boolean
}) {
  const dica = useDica(),
    ps = partes.filter(p => p.v > 0),
    t = ps.reduce((s, p) => s + p.v, 0) || 1
  return (
    <>
      <div className="pilha">
        {ps.map(p => (
          <i
            key={p.nome}
            style={{ flex: p.v / t, background: p.cor }}
            {...dica(`${p.nome}\n${fmt(p.v)}, ${Math.round((p.v / t) * 100)} %`)}
          />
        ))}
      </div>
      {legenda && (
        <ul className="legenda" style={{ marginTop: 14 } as CSSProperties}>
          {ps.map(p => (
            <li key={p.nome}>
              <i className="ponto" style={{ background: p.cor }} />
              {p.nome}
              <span>{fmt(p.v)}</span>
            </li>
          ))}
        </ul>
      )}
    </>
  )
}
export function baixar(nome: string, conteudo: string, tipo: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([conteudo], { type: tipo }))
  a.download = nome
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 5000)
}
/** CSV com ponto e vírgula e BOM, para abrir direto no Excel em português. */
export function csv(nome: string, linhas: (string | number | null | undefined)[][]) {
  const cel = (v: unknown) => {
    let s = v == null ? '' : typeof v === 'number' ? String(v).replace('.', ',') : String(v)
    if (typeof v === 'string' && /^[=+\-@\t]/.test(s)) s = `'${s}`
    return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  baixar(`${nome}.csv`, '\ufeff' + linhas.map(l => l.map(cel).join(';')).join('\r\n'), 'text/csv;charset=utf-8')
}
