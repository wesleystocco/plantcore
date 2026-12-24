// O começo de uma tela: no lugar de um aviso vazio, fotos que já abrem o cadastro certo.
import { ArrowUpRight, Plus } from 'lucide-react'
import type { ReactNode } from 'react'
import { CartaoFoto } from './vidro.tsx'

export interface Entrada {
  foto: string
  titulo: string
  texto: string
  tocar?(): void
  para?: string
}

/** Vaga na fila de cartões: convida para o próximo cadastro sem deixar buraco na tela. */
export const Convite = ({ foto, titulo, texto, tocar }: { foto: string; titulo: string; texto: string; tocar(): void }) => (
  <CartaoFoto foto={foto} tocar={tocar} className="convite" sizes="(max-width: 720px) 100vw, 440px">
    <span className="comeco-sinal" aria-hidden>
      <Plus size={18} strokeWidth={1.8} />
    </span>
    <span className="comeco-legenda">
      <b>{titulo}</b>
      {texto}
    </span>
  </CartaoFoto>
)

export function Comeco({ titulo, texto, itens, acao }: { titulo: string; texto: ReactNode; itens: Entrada[]; acao?: ReactNode }) {
  return (
    <section className="comeco">
      <header>
        <div>
          <h2>{titulo}</h2>
          <p>{texto}</p>
        </div>
        {acao}
      </header>
      <ul>
        {itens.map(i => (
          <li key={i.titulo}>
            <CartaoFoto foto={i.foto} tocar={i.tocar} para={i.para} sizes="(max-width: 720px) 50vw, 440px">
              {(i.tocar || i.para) && (
                <span className="comeco-sinal" aria-hidden>
                  {i.para ? <ArrowUpRight size={18} strokeWidth={1.8} /> : <Plus size={18} strokeWidth={1.8} />}
                </span>
              )}
              <span className="comeco-legenda">
                <b>{i.titulo}</b>
                {i.texto}
              </span>
            </CartaoFoto>
          </li>
        ))}
      </ul>
    </section>
  )
}
