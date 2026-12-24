// O que precisa de atenção hoje, cada aviso levando ao lugar onde se resolve.
import {
  Bug,
  Check,
  ChevronRight,
  ClipboardCheck,
  Droplets,
  FileClock,
  type LucideIcon,
  PackageX,
  Satellite,
  Wallet,
  Wrench,
} from 'lucide-react'
import { Link } from 'react-router'
import { LIMITE_AGUA } from '../../../shared/agua.ts'
import { diasEntre, revisao, somarDias } from '../../../shared/regras.ts'
import { useDados, useIndice } from '../dados.tsx'
import { n0, plural, quando, reaisCurto } from '../formato.ts'
import { useAgua } from './agua.tsx'
import { nomeOcorrencia } from './ocorrencia.tsx'
import { Cartao } from './vidro.tsx'
import { ndviTxt } from './vigor.ts'

interface Aviso {
  Icone: LucideIcon
  texto: string
  para: string
}
export function useAvisos(): Aviso[] {
  const { r, pode } = useDados(),
    ix = useIndice(),
    agua = useAgua(),
    l: Aviso[] = [],
    limite = somarDias(ix.hoje, 14)
  const cabe = (Icone: LucideIcon, itens: { texto: string; para: string }[], juntos: (n: number) => { texto: string; para: string }) =>
    (itens.length > 2 ? [juntos(itens.length)] : itens).forEach(x => l.push({ Icone, ...x }))

  const graves = r.ocorrencias.filter(o => o.situacao === 'aberta' && o.severidade > 1)
  cabe(
    Bug,
    graves.map(o => ({
      texto: `${nomeOcorrencia(o)} ${o.severidade === 3 ? 'grave' : 'moderada'} em ${ix.area.get(o.areaId)?.nome}, vista ${quando(o.em)}`,
      para: `/?t=${o.areaId}`,
    })),
    n => ({ texto: `${n} ocorrências moderadas ou graves abertas`, para: '/operacoes?ver=ocorrencias' }),
  )
  cabe(
    Satellite,
    ix.vigorBaixo.map(v => ({
      texto: `${ix.area.get(v.areaId)?.nome} está com vigor ${ndviTxt(v.media)}, abaixo dos ${ndviTxt(v.esperado)} de talhões parecidos`,
      para: `/?t=${v.areaId}&ver=vigor`,
    })),
    n => ({ texto: `${n} talhões com vigor abaixo dos parecidos`, para: '/?ver=vigor' }),
  )
  const seca = agua.filter(x => x.a.hoje < LIMITE_AGUA)
  cabe(
    Droplets,
    seca.map(({ t, a }) => ({ texto: `${t.nome} tem ${n0(a.hoje * 100)}% da reserva de água no solo`, para: `/talhao/${t.id}` })),
    n => ({ texto: `${n} talhões com pouca água no solo`, para: '/clima' }),
  )
  if (pode('estoque') || pode('operar')) {
    const falta = ix.necessidade.filter(x => x.faltaEm && x.faltaEm <= limite)
    cabe(
      PackageX,
      falta.map(x => ({
        texto: `${ix.produto.get(x.produtoId)?.nome} não chega para ${x.faltaEm! < ix.hoje ? 'as operações atrasadas' : quando(x.faltaEm!)}`,
        para: '/estoque',
      })),
      n => ({ texto: `${n} insumos acabam nas próximas duas semanas`, para: '/estoque' }),
    )
    const vencidos = r.lotes.filter(x => x.saldo > 0 && x.validade && diasEntre(ix.hoje, x.validade) < 0)
    if (vencidos.length)
      l.push({ Icone: PackageX, texto: `${plural(vencidos.length, 'lote vencido', 'lotes vencidos')} ainda em estoque`, para: '/estoque' })
  }
  if (pode('maquinas')) {
    const vencidas = r.maquinas.filter(m => revisao(m.horimetro, m.revisaoUltima, m.revisaoIntervalo).estado === 'vencida')
    cabe(
      Wrench,
      vencidas.map(m => ({ texto: `Revisão vencida: ${m.nome}`, para: '/maquinas' })),
      n => ({ texto: `${n} máquinas com revisão vencida`, para: '/maquinas' }),
    )
  }
  if (r.veValores) {
    const contas = r.lancamentos.filter(x => x.tipo === 'pagar' && !x.pagoEm && x.vencimento < ix.hoje)
    if (contas.length)
      l.push({
        Icone: Wallet,
        texto: `${plural(contas.length, 'conta vencida', 'contas vencidas')}, ${reaisCurto(contas.reduce((s, x) => s + x.valor, 0))}`,
        para: '/resultado#contas',
      })
  }
  const papeis = r.documentos.filter(d => d.validade && diasEntre(ix.hoje, d.validade) <= 45)
  cabe(
    FileClock,
    papeis.map(d => ({
      texto: `${d.nome} ${d.validade! < ix.hoje ? 'venceu' : 'vence'} ${quando(d.validade!)}`,
      para: `/documentos?d=${d.id}`,
    })),
    n => ({ texto: `${n} documentos vencidos ou perto de vencer`, para: '/documentos' }),
  )
  const validar = r.operacoes.filter(o => o.situacao === 'concluida').length
  if (pode('operar') && validar)
    l.push({
      Icone: ClipboardCheck,
      texto: `${plural(validar, 'operação concluída', 'operações concluídas')} para validar`,
      para: '/operacoes?ver=validar',
    })
  return l
}

/** O que foi conferido e está certo. Completa o cartão de atenção quando há poucos avisos. */
export function useEmDia(): string[] {
  const { r, pode } = useDados(),
    ix = useIndice(),
    agua = useAgua(),
    l: string[] = [],
    limite = somarDias(ix.hoje, 14)
  if (!r.ocorrencias.some(o => o.situacao === 'aberta' && o.severidade > 1)) l.push('Nenhuma praga ou doença grave em aberto')
  if (r.operacoes.length && !ix.atrasadas.length) l.push('Nenhum serviço atrasado')
  if ((pode('estoque') || pode('operar')) && r.produtos.length && !ix.necessidade.some(x => x.faltaEm && x.faltaEm <= limite))
    l.push('Insumos bastam para as próximas duas semanas')
  if (agua.length && !agua.some(x => x.a.hoje < LIMITE_AGUA)) l.push('Solo com água para a lavoura')
  if (r.veValores && r.lancamentos.length && !r.lancamentos.some(x => x.tipo === 'pagar' && !x.pagoEm && x.vencimento < ix.hoje))
    l.push('Nenhuma conta vencida')
  if (
    pode('maquinas') &&
    r.maquinas.length &&
    !r.maquinas.some(m => revisao(m.horimetro, m.revisaoUltima, m.revisaoIntervalo).estado === 'vencida')
  )
    l.push('Revisões das máquinas em dia')
  if (r.documentos.some(d => d.validade) && !r.documentos.some(d => d.validade && diasEntre(ix.hoje, d.validade) <= 45))
    l.push('Documentos dentro da validade')
  return l
}

export const ListaAvisos = ({ l }: { l: Aviso[] }) => (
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
)

/** Guia de uma conta nova até a primeira operação. Some quando tudo foi feito. */
export function PrimeirosPassos({ desenhar, cartao }: { desenhar(): void; /** Em um cartão próprio, com título. */ cartao?: boolean }) {
  const { r, pode } = useDados(),
    ix = useIndice()
  const passos = [
    { feito: ix.talhoes.length > 0, texto: 'Desenhe os talhões no mapa', porque: 'Os hectares saem do próprio desenho.', fazer: desenhar },
    { feito: r.safras.length > 0, texto: 'Crie a safra', porque: 'O ano agrícola que junta plantio, custo e colheita.', para: '/safra' },
    { feito: r.historico.length > 0, texto: 'Planeje o que vai plantar', porque: 'Cultura, datas e meta de cada talhão.', para: '/safra' },
    {
      feito: r.produtos.length > 0,
      texto: 'Cadastre os insumos em estoque',
      porque: 'À mão ou lendo o XML da nota de compra.',
      para: '/estoque',
    },
    {
      feito: r.operacoes.length > 0 || r.historico.some(h => h.operacoes > 0),
      texto: 'Planeje a primeira operação',
      porque: 'Com máquina, insumos e responsável.',
      para: '/operacoes',
    },
  ]
  if (!pode('planejar') || !pode('estoque') || passos.every(p => p.feito)) return null
  const vez = passos.findIndex(p => !p.feito)
  const lista = (
    <ol className="passos">
      {passos.map((p, i) => (
        <li key={p.texto} data-feito={p.feito || undefined} aria-current={i === vez ? 'step' : undefined}>
          <i aria-hidden>{p.feito ? <Check size={15} strokeWidth={2.4} /> : i + 1}</i>
          <div>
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
            {cartao && <small>{p.porque}</small>}
          </div>
        </li>
      ))}
    </ol>
  )
  return cartao ? (
    <Cartao titulo="Primeiros passos" brilho="dourado" className="passos-cartao">
      {lista}
    </Cartao>
  ) : (
    lista
  )
}
