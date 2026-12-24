// O que precisa de atenção hoje, cada aviso levando ao lugar onde se resolve.
import { Bug, Check, ChevronRight, ClipboardCheck, type LucideIcon, PackageX, Satellite, Wallet, Wrench } from 'lucide-react'
import { Link } from 'react-router'
import { diasEntre, revisao, somarDias } from '../../../shared/regras.ts'
import { useDados, useIndice } from '../dados.tsx'
import { plural, quando, reaisCurto } from '../formato.ts'
import { nomeOcorrencia } from './ocorrencia.tsx'
import { ndviTxt } from './vigor.ts'

interface Aviso {
  Icone: LucideIcon
  texto: string
  para: string
}
function useAvisos(): Aviso[] {
  const { r, pode } = useDados(), ix = useIndice(), l: Aviso[] = [], limite = somarDias(ix.hoje, 14)
  const cabe = (Icone: LucideIcon, itens: { texto: string; para: string }[], juntos: (n: number) => { texto: string; para: string }) =>
    (itens.length > 2 ? [juntos(itens.length)] : itens).forEach((x) => l.push({ Icone, ...x }))

  const graves = r.ocorrencias.filter((o) => o.situacao === 'aberta' && o.severidade > 1)
  cabe(Bug, graves.map((o) => ({ texto: `${nomeOcorrencia(o)} ${o.severidade === 3 ? 'grave' : 'moderada'} em ${ix.area.get(o.areaId)?.nome}, vista ${quando(o.em)}`, para: `/?t=${o.areaId}` })), (n) => ({ texto: `${n} ocorrências moderadas ou graves abertas`, para: '/operacoes?ver=ocorrencias' }))
  cabe(Satellite, ix.vigorBaixo.map((v) => ({ texto: `${ix.area.get(v.areaId)?.nome} está com vigor ${ndviTxt(v.media)}, abaixo dos ${ndviTxt(v.esperado)} de talhões parecidos`, para: `/?t=${v.areaId}&ver=vigor` })), (n) => ({ texto: `${n} talhões com vigor abaixo dos parecidos`, para: '/?ver=vigor' }))
  if (pode('estoque') || pode('operar')) {
    const falta = ix.necessidade.filter((x) => x.faltaEm && x.faltaEm <= limite)
    cabe(PackageX, falta.map((x) => ({ texto: `${ix.produto.get(x.produtoId)?.nome} não chega para ${x.faltaEm! < ix.hoje ? 'as operações atrasadas' : quando(x.faltaEm!)}`, para: '/estoque' })), (n) => ({ texto: `${n} insumos acabam nas próximas duas semanas`, para: '/estoque' }))
    const vencidos = r.lotes.filter((x) => x.saldo > 0 && x.validade && diasEntre(ix.hoje, x.validade) < 0)
    if (vencidos.length) l.push({ Icone: PackageX, texto: `${plural(vencidos.length, 'lote vencido', 'lotes vencidos')} ainda em estoque`, para: '/estoque' })
  }
  if (pode('maquinas')) {
    const vencidas = r.maquinas.filter((m) => revisao(m.horimetro, m.revisaoUltima, m.revisaoIntervalo).estado === 'vencida')
    cabe(Wrench, vencidas.map((m) => ({ texto: `Revisão vencida: ${m.nome}`, para: '/maquinas' })), (n) => ({ texto: `${n} máquinas com revisão vencida`, para: '/maquinas' }))
  }
  if (r.veValores) {
    const contas = r.lancamentos.filter((x) => x.tipo === 'pagar' && !x.pagoEm && x.vencimento < ix.hoje)
    if (contas.length) l.push({ Icone: Wallet, texto: `${plural(contas.length, 'conta vencida', 'contas vencidas')}, ${reaisCurto(contas.reduce((s, x) => s + x.valor, 0))}`, para: '/resultado#contas' })
  }
  const validar = r.operacoes.filter((o) => o.situacao === 'concluida').length
  if (pode('operar') && validar) l.push({ Icone: ClipboardCheck, texto: `${plural(validar, 'operação concluída', 'operações concluídas')} para validar`, para: '/operacoes?ver=validar' })
  return l
}

export function Avisos() {
  const l = useAvisos()
  if (!l.length) return null
  return (
    <>
      <hr />
      <h3>Precisa de atenção</h3>
      <ul className="avisos">
        {l.map(({ Icone, texto, para }) => (
          <li key={texto}>
            <Link to={para}>
              <Icone size={18} strokeWidth={1.7} />
              <span>{texto}</span>
              <ChevronRight size={16} />
            </Link>
          </li>
        ))}
      </ul>
    </>
  )
}

/** Guia de uma conta nova até a primeira operação. Some quando tudo foi feito. */
export function PrimeirosPassos({ desenhar }: { desenhar(): void }) {
  const { r, pode } = useDados(), ix = useIndice()
  const passos = [
    { feito: ix.talhoes.length > 0, texto: 'Desenhe os talhões no mapa', fazer: desenhar },
    { feito: r.safras.length > 0, texto: 'Crie a safra', para: '/safra' },
    { feito: r.historico.length > 0, texto: 'Planeje o que vai plantar', para: '/safra' },
    { feito: r.produtos.length > 0, texto: 'Cadastre os insumos em estoque', para: '/estoque' },
    { feito: r.operacoes.length > 0 || r.historico.some((h) => h.operacoes > 0), texto: 'Planeje a primeira operação', para: '/operacoes' },
  ]
  if (!pode('planejar') || !pode('estoque') || passos.every((p) => p.feito)) return null
  const vez = passos.findIndex((p) => !p.feito)
  return (
    <>
      <h3>Primeiros passos</h3>
      <ol className="passos">
        {passos.map((p, i) => (
          <li key={p.texto} data-feito={p.feito || undefined} aria-current={i === vez ? 'step' : undefined}>
            <i aria-hidden>{p.feito ? <Check size={15} strokeWidth={2.4} /> : i + 1}</i>
            {p.feito ? (
              <span>
                {p.texto}
                <span className="so-leitor">, feito</span>
              </span>
            ) : p.para ? (
              <Link to={p.para}>{p.texto}</Link>
            ) : (
              <button onClick={p.fazer}>{p.texto}</button>
            )}
          </li>
        ))}
      </ol>
      <hr />
    </>
  )
}
