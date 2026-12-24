// Silo de vidro: a foto do grão enche até o nível real, e o fio de cor em cima de cada camada liga com a legenda.
import { useId } from 'react'
import { n0 } from '../formato.ts'
import { fotoGrao } from './vidro.tsx'

const X0 = 22,
  X1 = 178,
  TOPO = 84,
  BASE = 230,
  RY = 15,
  RX = (X1 - X0) / 2
/** Corpo de cilindro entre duas alturas. */
const coluna = (de: number, ate: number) => `M${X0} ${de}V${ate}A${RX} ${RY} 0 0 0 ${X1} ${ate}V${de}A${RX} ${RY} 0 0 1 ${X0} ${de}Z`
const arco = (y: number) => `M${X0} ${y}A${RX} ${RY} 0 0 0 ${X1} ${y}`

export interface Camada {
  nome: string
  cor: string
  kg: number
}
export function DesenhoSilo({ camadas, capacidadeKg, rotulo }: { camadas: Camada[]; capacidadeKg: number; rotulo: string }) {
  const id = useId(),
    total = camadas.reduce((s, c) => s + c.kg, 0),
    escala = (BASE - TOPO) / Math.max(capacidadeKg, total, 1)
  let y = BASE
  const niveis = camadas.map(c => {
    const base = y
    y -= Math.max(c.kg * escala, 3) // um resto de grão ainda aparece no fundo
    return { ...c, base, topo: y }
  })
  return (
    <svg
      className="silo-desenho"
      viewBox="0 0 200 256"
      role="img"
      aria-label={`${rotulo}: ${camadas.length ? camadas.map(c => `${n0(c.kg / 1000)} toneladas de ${c.nome.toLowerCase()}`).join(' e ') : 'vazio'}`}
    >
      <defs>
        <linearGradient id={`${id}luz`}>
          <stop offset="0" stopColor="#04120a" stopOpacity=".62" />
          <stop offset=".22" stopColor="#04120a" stopOpacity=".08" />
          <stop offset=".36" stopColor="#fff" stopOpacity=".16" />
          <stop offset=".58" stopColor="#04120a" stopOpacity=".06" />
          <stop offset="1" stopColor="#04120a" stopOpacity=".68" />
        </linearGradient>
        <linearGradient id={`${id}vidro`}>
          <stop offset="0" stopColor="#fff" stopOpacity=".26" />
          <stop offset=".14" stopColor="#fff" stopOpacity=".07" />
          <stop offset=".72" stopColor="#fff" stopOpacity=".04" />
          <stop offset="1" stopColor="#fff" stopOpacity=".2" />
        </linearGradient>
        <linearGradient id={`${id}metal`}>
          <stop offset="0" stopColor="#8fa596" />
          <stop offset=".34" stopColor="#f6faf5" />
          <stop offset=".6" stopColor="#b4c5b8" />
          <stop offset="1" stopColor="#5f7868" />
        </linearGradient>
        {niveis.map((n, i) => (
          <clipPath key={n.nome} id={`${id}c${i}`}>
            <path d={coluna(n.topo, n.base)} />
          </clipPath>
        ))}
        {niveis.length > 0 && (
          <clipPath id={`${id}topo`}>
            <ellipse cx="100" cy={y} rx={RX} ry={RY} />
          </clipPath>
        )}
      </defs>
      <ellipse cx="100" cy="240" rx="92" ry="12" fill="#020a05" opacity=".42" />
      <path d={coluna(TOPO, BASE)} fill={`url(#${id}vidro)`} />
      {niveis.map((n, i) => (
        <image
          key={n.nome}
          href={fotoGrao(n.nome)}
          x={X0}
          y={TOPO - RY}
          width={X1 - X0}
          height={BASE - TOPO + RY * 2}
          preserveAspectRatio="xMidYMid slice"
          clipPath={`url(#${id}c${i})`}
        />
      ))}
      {niveis.length > 0 && (
        <>
          <image
            href={fotoGrao(niveis.at(-1)!.nome)}
            x={X0}
            y={y - RY}
            width={X1 - X0}
            height={RY * 4}
            preserveAspectRatio="xMidYMid slice"
            clipPath={`url(#${id}topo)`}
          />
          <ellipse cx="100" cy={y} rx={RX} ry={RY} fill="#fff" opacity=".13" />
          <path d={coluna(y, BASE)} fill={`url(#${id}luz)`} />
          <ellipse cx="100" cy={y} rx={RX} ry={RY} fill="none" stroke={niveis.at(-1)!.cor} strokeWidth="2.6" />
        </>
      )}
      {niveis.slice(0, -1).map(n => (
        <path key={n.nome} d={arco(n.topo)} fill="none" stroke={n.cor} strokeWidth="3" />
      ))}
      <g fill="none" stroke="#fff" strokeOpacity=".15">
        {[0.2, 0.4, 0.6, 0.8].map(p => (
          <path key={p} d={arco(TOPO + (BASE - TOPO) * p)} />
        ))}
      </g>
      <path d={coluna(TOPO, BASE)} fill="none" stroke="#fff" strokeOpacity=".34" strokeWidth="1.2" />
      <path d={`M36 ${TOPO + 22}V${BASE - 6}`} stroke="#fff" strokeOpacity=".34" strokeWidth="5" strokeLinecap="round" />
      <g stroke="#dfe9e1" strokeOpacity=".62" strokeWidth="1.3" fill="none">
        <path d={`M150 ${TOPO + 10}V${BASE + 9}M162 ${TOPO + 7}V${BASE + 5}`} />
        {Array.from({ length: 13 }, (_, i) => (
          <path key={i} d={`M150 ${TOPO + 18 + i * 11}L162 ${TOPO + 15 + i * 11}`} />
        ))}
      </g>
      <path d="M12 78 92 26h16l80 52a88 16 0 0 1-176 0Z" fill={`url(#${id}metal)`} />
      <g stroke="#1d3a29" strokeOpacity=".2" fill="none">
        <path d="M94 26 40 88M98 26 78 93M102 26l20 67M106 26l54 62" />
      </g>
      <path d="M12 78a88 16 0 0 0 176 0" fill="none" stroke="#fff" strokeOpacity=".5" />
      <path d="M90 17v9a10 3.500 0 0 0 20 0v-9Z" fill={`url(#${id}metal)`} />
      <ellipse cx="100" cy="17" rx="10" ry="3.500" fill="#eef4ee" />
    </svg>
  )
}
