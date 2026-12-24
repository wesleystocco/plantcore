// Busca geral: talhões, operações, produtos, máquinas, documentos e telas. Abre com Ctrl+K, com "/" ou pelo botão.
import { ClipboardList, FileText, type LucideIcon, Package, Search, Tractor, UserRound } from 'lucide-react'
import { type KeyboardEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { NOMES_PAPEL, TIPOS_DOCUMENTO } from '../../../shared/nomes.ts'
import { corArea, useDados, useIndice } from '../dados.tsx'
import { fino, qtd, quando } from '../formato.ts'
import { Silhueta } from './base.tsx'

interface Achado {
  id: string
  grupo: string
  nome: string
  sub: string
  para: string
  marca: ReactNode
}
const limpo = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()

export function Busca({ telas, fechar }: { telas: { para: string; nome: string; Icone: LucideIcon }[]; fechar(): void }) {
  const { r } = useDados(),
    ix = useIndice(),
    ir = useNavigate(),
    ref = useRef<HTMLDialogElement>(null),
    lista = useRef<HTMLUListElement>(null)
  const [texto, setTexto] = useState(''),
    [vez, setVez] = useState(0)
  useEffect(() => {
    const d = ref.current!
    d.showModal()
    return () => d.close()
  }, [])

  const tudo = useMemo<Achado[]>(() => {
    const icone = (Icone: LucideIcon) => <Icone size={19} strokeWidth={1.7} />
    return [
      ...ix.talhoes.map(a => {
        const k = ix.atual.get(a.id)
        return {
          id: a.id,
          grupo: 'Talhões',
          nome: a.nome,
          sub: [k && ix.cultura.get(k.culturaId)?.nome, `${fino(a.areaHa)} ha`].filter(Boolean).join(', '),
          para: `/talhao/${a.id}`,
          marca: <Silhueta area={a} cor={corArea(a, ix)} tam={28} />,
        }
      }),
      ...telas.map(t => ({ id: t.para, grupo: 'Telas', nome: t.nome, sub: 'abrir tela', para: t.para, marca: icone(t.Icone) })),
      ...ix.abertas.map(o => ({
        id: o.id,
        grupo: 'Operações em aberto',
        nome: o.titulo,
        sub: `${ix.area.get(o.areaId)?.nome}, ${quando(o.dataPrevista)}`,
        para: `/operacoes?op=${o.id}`,
        marca: icone(ClipboardList),
      })),
      ...r.produtos.map(p => ({
        id: p.id,
        grupo: 'Insumos',
        nome: p.nome,
        sub: `${qtd(p.saldo, p.unidade)} em estoque`,
        para: `/estoque?p=${p.id}`,
        marca: icone(Package),
      })),
      ...r.maquinas.map(m => ({
        id: m.id,
        grupo: 'Máquinas',
        nome: m.nome,
        sub: m.modelo || m.tipo,
        para: `/maquinas?m=${m.id}`,
        marca: icone(Tractor),
      })),
      ...r.documentos.map(d => ({
        id: d.id,
        grupo: 'Documentos',
        nome: d.nome,
        sub: TIPOS_DOCUMENTO[d.tipo as keyof typeof TIPOS_DOCUMENTO] ?? '',
        para: `/documentos?d=${d.id}`,
        marca: icone(FileText),
      })),
      ...r.equipe
        .filter(p => p.ativo)
        .map(p => ({ id: p.id, grupo: 'Equipe', nome: p.nome, sub: NOMES_PAPEL[p.papel], para: '/cadastros', marca: icone(UserRound) })),
    ]
  }, [r, ix, telas])
  const palavras = limpo(texto).split(/\s+/).filter(Boolean)
  // Sem nada digitado, mostra os talhões. Quem começa pelo que foi digitado vem antes.
  const achados = palavras.length
    ? tudo
        .map(a => ({ a, alvo: limpo(`${a.nome} ${a.sub}`), nome: limpo(a.nome) }))
        .filter(x => palavras.every(p => x.alvo.includes(p)))
        .sort((x, y) => Number(y.nome.startsWith(palavras[0])) - Number(x.nome.startsWith(palavras[0])))
        .slice(0, 24)
        .map(x => x.a)
    : tudo.filter(a => a.grupo === 'Talhões').slice(0, 12)
  const grupos = [...new Set(achados.map(a => a.grupo))],
    ordem = grupos.flatMap(g => achados.filter(a => a.grupo === g))

  const abrir = (a?: Achado) => {
    if (!a) return
    fechar()
    ir(a.para)
  }
  const teclas = (e: KeyboardEvent) => {
    if (e.key === 'Enter') return abrir(ordem[vez])
    const passo = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0
    if (!passo || !ordem.length) return
    e.preventDefault()
    const n = (vez + passo + ordem.length) % ordem.length
    setVez(n)
    lista.current?.querySelectorAll('[role=option]')[n]?.scrollIntoView({ block: 'nearest' })
  }
  let i = -1
  return (
    <dialog
      ref={ref}
      className="busca"
      aria-label="Buscar"
      onCancel={e => {
        e.preventDefault()
        fechar()
      }}
      onMouseDown={e => {
        if (e.target === ref.current) fechar()
      }}
    >
      <label className="busca-campo">
        <Search size={20} strokeWidth={1.7} aria-hidden />
        <input
          autoFocus
          type="search"
          role="combobox"
          aria-expanded
          aria-controls="busca-lista"
          aria-activedescendant={ordem[vez] && `busca-${vez}`}
          aria-label="Buscar talhão, operação, insumo ou máquina"
          placeholder="Talhão, operação, insumo, máquina"
          value={texto}
          onChange={e => {
            setTexto(e.target.value)
            setVez(0)
          }}
          onKeyDown={teclas}
        />
      </label>
      <ul id="busca-lista" ref={lista} role="listbox" aria-label="Resultados">
        {grupos.map(g => (
          <li key={g} role="presentation">
            <h3>{g}</h3>
            {ordem
              .filter(a => a.grupo === g)
              .map(a => {
                i++
                const n = i
                return (
                  <button
                    key={a.id}
                    id={`busca-${n}`}
                    role="option"
                    aria-selected={n === vez}
                    tabIndex={-1}
                    onMouseMove={() => setVez(n)}
                    onClick={() => abrir(a)}
                  >
                    {a.marca}
                    <span>
                      <b>{a.nome}</b>
                      <small>{a.sub}</small>
                    </span>
                  </button>
                )
              })}
          </li>
        ))}
        {!ordem.length && <li className="busca-nada">Nada encontrado para "{texto}".</li>}
      </ul>
    </dialog>
  )
}
