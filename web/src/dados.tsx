import { type QueryClient, useQuery, useQueryClient } from '@tanstack/react-query'
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { NomeAcao } from '../../server/acoes.ts'
import type { Entrada } from '../../shared/esquemas.ts'
import {
  type Acao,
  classificarCarga,
  diasEntre,
  hojeISO,
  necessidadeInsumos,
  pode,
  resultadoCultivo,
  somarDias,
  vigorAbaixo,
} from '../../shared/regras.ts'
import { apagar, ler, mudar } from './aparelho.ts'
import type { Area, Cultivo, Retrato } from './tipos.ts'

// ───────────── Conversa com o servidor ─────────────
export class ErroApi extends Error {
  status: number
  constructor(m: string, s: number) {
    super(m)
    this.status = s
  }
}
export async function api<T = any>(url: string, init?: { corpo?: unknown; chave?: string; espera?: number }): Promise<T> {
  const body = init && JSON.stringify(init.corpo ?? {})
  // Sinal fraco: desiste depois de 20 s, com folga proporcional ao tamanho para fotos.
  const signal = AbortSignal.timeout((init?.espera ?? 20_000) + (body?.length ?? 0) / 20)
  const headers = { 'content-type': 'application/json', ...(init?.chave ? { 'x-envio': init.chave } : {}) }
  const r = await fetch('/api' + url, init ? { method: 'POST', headers, body, signal } : { signal })
  const d = await r.json().catch(() => null)
  if (!r.ok) throw new ErroApi(d?.erro ?? 'O servidor não respondeu.', d ? r.status : 503)
  return d
}
/** Sem resposta do servidor, em vez de uma recusa dele. */
const semResposta = (e: unknown) => !(e instanceof ErroApi) || e.status >= 500
/** randomUUID só existe em HTTPS; no teste pelo celular na rede local usamos o gerador básico. */
export const uuid = () =>
  typeof crypto.randomUUID === 'function'
    ? crypto.randomUUID()
    : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, c =>
        (+c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (+c / 4)))).toString(16),
      )

// ───────────── Fila de envios feitos sem internet ─────────────
export interface Envio {
  chave: string
  usuarioId: string
  acao: NomeAcao
  dados: any
  em: string
  resumo: string
  erro?: string
}
const FILA = 'fila-envios'
const lerFila = async () => (await ler<Envio[]>(FILA)) ?? []
/** Ações que o campo precisa fazer sem sinal. As demais pedem conexão. */
const SEM_SINAL = new Set<NomeAcao>(['iniciarOperacao', 'concluirOperacao', 'ocorrencia', 'chuva', 'abastecimento', 'carga'])

/** Mostra na tela o que ainda está na fila, como se já tivesse sido aceito. */
function aplicarLocal(r: Retrato, e: Envio): Retrato {
  const d = e.dados
  if (e.acao === 'iniciarOperacao')
    return {
      ...r,
      operacoes: r.operacoes.map(o => (o.id === d.id ? { ...o, situacao: 'em_andamento', iniciadaEm: d.em, pendente: true } : o)),
    }
  if (e.acao === 'concluirOperacao')
    return {
      ...r,
      operacoes: r.operacoes.map(o =>
        o.id === d.id
          ? {
              ...o,
              situacao: 'concluida',
              concluidaEm: d.em,
              areaFeitaHa: d.areaFeitaHa,
              horas: d.horas,
              combustivelL: d.combustivelL,
              pendente: true,
            }
          : o,
      ),
      produtos: r.produtos.map(p => {
        const u = d.insumos.find((i: any) => i.produtoId === p.id)
        return u ? { ...p, saldo: p.saldo - u.quantidade } : p
      }),
    }
  if (e.acao === 'ocorrencia' && !r.ocorrencias.some(o => o.id === e.chave))
    return {
      ...r,
      ocorrencias: [
        {
          id: e.chave,
          areaId: d.areaId,
          tipo: d.tipo,
          descricao: d.descricao ?? '',
          severidade: d.severidade,
          lng: d.lng ?? null,
          lat: d.lat ?? null,
          fotoId: null,
          fotoLocal: d.foto ?? undefined,
          situacao: 'aberta',
          em: d.em,
          usuario: r.usuario.nome,
          pendente: true,
        },
        ...r.ocorrencias,
      ],
    }
  if (e.acao === 'chuva')
    return {
      ...r,
      chuvas: [...r.chuvas.filter(c => !(c.data === d.data && c.fazendaId === d.fazendaId)), { ...d }].sort((a, b) =>
        a.data.localeCompare(b.data),
      ),
    }
  if (e.acao === 'abastecimento')
    return { ...r, maquinas: r.maquinas.map(m => (m.id === d.maquinaId ? { ...m, horimetro: Math.max(m.horimetro, d.horimetro) } : m)) }
  if (e.acao === 'carga' && !r.cargas.some(c => c.id === e.chave)) {
    const k = r.cultivos.find(k => k.id === d.cultivoId),
      c = k && r.culturas.find(c => c.id === k.culturaId)
    if (!c || d.tara >= d.pesoBruto) return r
    const p = classificarCarga(d, c.umidadePadrao)
    return {
      ...r,
      cargas: [{ id: e.chave, numero: 0, ...d, pesoLiquido: p.liquido, pesoFinal: p.final, pendente: true }, ...r.cargas],
      cultivos: r.cultivos.map(x => (x === k ? { ...x, producaoKg: x.producaoKg + p.final } : x)),
      silos: r.silos.map(s => {
        if (s.id !== d.siloId) return s
        const tem = s.graos.find(g => g.culturaId === c.id)
        return {
          ...s,
          graos: tem ? s.graos.map(g => (g === tem ? { ...g, kg: g.kg + p.final } : g)) : [...s.graos, { culturaId: c.id, kg: p.final }],
        }
      }),
    }
  }
  return r
}

/** Com mais de uma propriedade, mostra só a escolhida. Estoque, máquinas e contas são da empresa toda. */
function soFazenda(r: Retrato, fazendaId: string): Retrato {
  if (r.fazendas.length < 2 || !r.fazendas.some(f => f.id === fazendaId)) return r
  const areas = r.areas.filter(a => a.fazendaId === fazendaId),
    ids = new Set(areas.map(a => a.id))
  const daqui = <T extends { areaId: string }>(l: T[]) => l.filter(x => ids.has(x.areaId))
  const cultivos = daqui(r.cultivos),
    ks = new Set(cultivos.map(k => k.id))
  return {
    ...r,
    areas,
    cultivos,
    solo: daqui(r.solo),
    historico: daqui(r.historico),
    operacoes: daqui(r.operacoes),
    ocorrencias: daqui(r.ocorrencias),
    ndvi: daqui(r.ndvi),
    chuvas: r.chuvas.filter(c => c.fazendaId === fazendaId),
    cargas: r.cargas.filter(c => ks.has(c.cultivoId)),
  }
}

// ───────────── Estado compartilhado ─────────────
type MapaEntrada = {
  cultivos: Entrada<'cultivos'>
  operacao: Entrada<'operacao'>
  concluirOperacao: Entrada<'concluir'>
  areas: Entrada<'areas'>
  areaEditar: Entrada<'areaEditar'>
  ocorrencia: Entrada<'ocorrencia'>
}
interface Ctx {
  /** Dados da safra e da fazenda escolhidas. */
  r: Retrato
  /** Dados da safra em todas as fazendas. */
  tudo: Retrato
  safra: Retrato['safras'][number] | undefined
  mudarSafra(id: string): void
  /** Fazenda escolhida, ou a única. Fica vazia quando o filtro está em "todas". */
  fazenda: Retrato['fazendas'][number] | undefined
  mudarFazenda(id: string): void
  online: boolean
  fila: Envio[]
  aviso: string | null
  avisar(m: string): void
  enviar<K extends NomeAcao>(
    acao: K,
    dados: K extends keyof MapaEntrada ? MapaEntrada[K] : any,
    resumo: string,
    chave?: string,
  ): Promise<any>
  sincronizar(): Promise<void>
  descartar(chave: string): Promise<void>
  pode(a: Acao): boolean
  recarregar(): Promise<unknown>
}
const C = createContext<Ctx>(null!)
const I = createContext<Indice>(null!)
export const useDados = () => useContext(C)
/** Leituras derivadas do retrato, calculadas uma vez para o aplicativo todo. */
export const useIndice = () => useContext(I)

/** Reenviar o mesmo conteúdo depois de uma falha usa a mesma chave, e o servidor não duplica. */
export function useChave() {
  const ultimo = useRef({ corpo: '', chave: '' })
  return (dados: unknown) => {
    const corpo = JSON.stringify(dados)
    if (ultimo.current.corpo !== corpo) ultimo.current = { corpo, chave: uuid() }
    return ultimo.current.chave
  }
}
/** Ações de um toque: envia, avisa o resultado e trava o botão enquanto espera. */
export function useAgir() {
  const { enviar, avisar } = useDados(),
    [ocupado, setOcupado] = useState(false)
  const agir = async (acao: NomeAcao, dados: any, resumo: string, feito: string) => {
    setOcupado(true)
    try {
      const x = await enviar(acao, dados, resumo)
      if (!x?.naFila) avisar(feito)
      return true
    } catch (e) {
      avisar((e as Error).message)
      return false
    } finally {
      setOcupado(false)
    }
  }
  return { agir, ocupado }
}

/** Ao sair, nada da fazenda fica no aparelho. */
export async function limparAparelho(q: QueryClient) {
  q.clear()
  sessionStorage.clear()
  localStorage.removeItem('fazenda')
  await Promise.all([apagar(FILA), apagar('cache-plantcore'), globalThis.caches?.delete('dados-externos')])
}

let enviando = false
export function Dados({
  children,
  carregando,
  semSessao,
  semConexao,
}: {
  children: ReactNode
  carregando: ReactNode
  semSessao: ReactNode
  semConexao(tentar: () => void): ReactNode
}) {
  const q = useQueryClient()
  const [safraId, setSafraId] = useState<string | undefined>(() => sessionStorage.getItem('safra') ?? undefined)
  const [fazendaId, setFazendaId] = useState(() => localStorage.getItem('fazenda') ?? '')
  const [rede, setRede] = useState(navigator.onLine),
    [fila, setFila] = useState<Envio[]>([]),
    [aviso, setAviso] = useState<string | null>(null)

  const chave = ['retrato', safraId ?? 'atual']
  const { data, error, fetchStatus, refetch } = useQuery<Retrato>({
    queryKey: chave,
    queryFn: async () => {
      const antes = q.getQueryData<Retrato>(chave),
        p = new URLSearchParams()
      if (safraId) p.set('safra', safraId)
      if (antes?.versao) p.set('versao', antes.versao)
      const x = await api<Retrato | { igual: true }>(`/retrato?${p}`)
      return 'igual' in x ? antes! : x
    },
    staleTime: 30_000,
    // Ao abrir o aplicativo, sempre confere com o servidor: a sessão pode ter vencido e o que está guardado, mudado.
    refetchOnMount: 'always',
    // Na demonstração recém-criada o vigor chega do satélite nos primeiros segundos; confere mais vezes no primeiro minuto.
    refetchInterval: q => (q.state.data?.org.demo && q.state.dataUpdateCount < 12 ? 5_000 : 120_000),
    placeholderData: p => p,
    retry: (n, e) => semResposta(e) && n < 2,
  })
  const semAcesso = error instanceof ErroApi && error.status === 401
  // Quem perdeu o acesso não deve continuar com os dados da fazenda guardados no aparelho.
  useEffect(() => {
    if (semAcesso) void apagar('cache-plantcore')
  }, [semAcesso])

  const usuarioId = data?.usuario.id,
    dono = useRef(usuarioId)
  dono.current = usuarioId
  const relerFila = useCallback(async () => setFila((await lerFila()).filter(e => e.usuarioId === dono.current)), [])
  const avisar = useCallback((m: string) => setAviso(m), [])
  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(null), 5500)
    return () => clearTimeout(t)
  }, [aviso])
  const recarregar = useCallback(() => q.invalidateQueries({ queryKey: ['retrato'] }), [q])

  const sincronizar = useCallback(async () => {
    if (enviando || !dono.current) return
    enviando = true
    try {
      let enviados = 0
      const vistos = new Set<string>()
      for (;;) {
        const e = (await lerFila()).find(x => x.usuarioId === dono.current && !x.erro && !vistos.has(x.chave))
        if (!e) break
        vistos.add(e.chave)
        try {
          await api(`/acao/${e.acao}`, { corpo: e.dados, chave: e.chave })
          await mudar<Envio[]>(FILA, (f = []) => f.filter(x => x.chave !== e.chave))
          enviados++
        } catch (x) {
          if (semResposta(x) || [401, 429].includes((x as ErroApi).status)) break // tenta de novo depois
          await mudar<Envio[]>(FILA, (f = []) => f.map(y => (y.chave === e.chave ? { ...y, erro: (x as Error).message } : y)))
        }
      }
      if (enviados) {
        await recarregar()
        avisar(enviados === 1 ? '1 registro enviado.' : `${enviados} registros enviados.`)
      }
    } finally {
      enviando = false
      await relerFila()
    }
  }, [avisar, recarregar, relerFila])

  useEffect(() => {
    if (!usuarioId) return
    void relerFila().then(sincronizar)
    const on = () => {
        setRede(true)
        void sincronizar()
      },
      off = () => setRede(false)
    addEventListener('online', on)
    addEventListener('offline', off)
    const t = setInterval(
      () =>
        void lerFila().then(f => {
          if (f.length && navigator.onLine) void sincronizar()
        }),
      30_000,
    )
    return () => {
      removeEventListener('online', on)
      removeEventListener('offline', off)
      clearInterval(t)
    }
  }, [usuarioId, relerFila, sincronizar])

  const enviar = useCallback(
    async (acao: NomeAcao, dados: any, resumo: string, chave = uuid()) => {
      const enfileirar = async () => {
        try {
          await mudar<Envio[]>(FILA, (f = []) => [
            ...f,
            { chave, usuarioId: dono.current!, acao, dados, em: new Date().toISOString(), resumo },
          ])
        } catch {
          throw new Error('Sem sinal, e não deu para guardar no aparelho. Confira se ele tem espaço livre e tente de novo.')
        }
        await relerFila()
        avisar('Sem sinal. O registro ficou no aparelho e será enviado quando a internet voltar.')
        return { naFila: true }
      }
      if (!navigator.onLine) {
        if (SEM_SINAL.has(acao)) return enfileirar()
        throw new Error('Esta ação precisa de internet. Tente quando o sinal voltar.')
      }
      let r: any
      try {
        r = await api(`/acao/${acao}`, { corpo: dados, chave })
      } catch (x) {
        if (!semResposta(x)) throw x
        if (SEM_SINAL.has(acao)) return enfileirar()
        throw new Error('O servidor não respondeu. Tente de novo em instantes.')
      }
      await recarregar()
      return r
    },
    [avisar, recarregar, relerFila],
  )

  const tudo = useMemo(() => (data ? fila.filter(e => !e.erro).reduce(aplicarLocal, data) : undefined), [data, fila])
  const r = useMemo(() => tudo && soFazenda(tudo, fazendaId), [tudo, fazendaId])
  const ix = useMemo(() => (r && tudo ? indexar(r, tudo) : undefined), [r, tudo])

  if (semAcesso) return semSessao
  if (!r || !tudo || !ix) return error || fetchStatus === 'paused' ? semConexao(() => void refetch()) : carregando
  const valor: Ctx = {
    r,
    tudo,
    fila,
    aviso,
    avisar,
    sincronizar,
    recarregar,
    enviar: enviar as Ctx['enviar'],
    safra: r.safras.find(s => s.id === r.safraId),
    fazenda: r.fazendas.length === 1 ? r.fazendas[0] : r.fazendas.find(f => f.id === fazendaId),
    online: rede && !(error && semResposta(error)),
    descartar: async k => {
      await mudar<Envio[]>(FILA, (f = []) => f.filter(e => e.chave !== k))
      await relerFila()
    },
    pode: a => pode(r.usuario.papel, a),
    mudarSafra: id => {
      sessionStorage.setItem('safra', id)
      setSafraId(id)
    },
    mudarFazenda: id => {
      localStorage.setItem('fazenda', id)
      setFazendaId(id)
    },
  }
  return (
    <C value={valor}>
      <I value={ix}>{children}</I>
    </C>
  )
}

// ───────────── Leituras derivadas ─────────────
/** O orçamento por hectare cobre só as operações. Arrendamento e outras contas do cultivo entram por fora. */
export const custoOperacoes = (k: Cultivo) =>
  (k.custoInsumos ?? 0) + (k.custoMaquinas ?? 0) + (k.custoCombustivel ?? 0) + (k.custoMaoObra ?? 0)
export const custoDireto = (k: Cultivo) => custoOperacoes(k) + (k.custoOutros ?? 0)

function indexar(r: Retrato, tudo: Retrato) {
  const por = <T extends { id: string }>(l: T[]) => new Map(l.map(x => [x.id, x])),
    hoje = hojeISO()
  const area = por(r.areas),
    cultura = por(r.culturas),
    cultivo = por(r.cultivos),
    produto = por(r.produtos),
    maquina = por(r.maquinas),
    pessoa = por(r.equipe)
  const talhoes = r.areas.filter(a => a.tipo === 'talhao')

  // Cultivo que representa o talhão hoje: o que está em campo, senão o próximo, senão o último.
  const atual = new Map<string, Cultivo>(),
    ciclos = new Map<string, Cultivo[]>()
  for (const k of r.cultivos) ciclos.set(k.areaId, [...(ciclos.get(k.areaId) ?? []), k])
  for (const [id, ks] of ciclos)
    atual.set(id, ks.find(k => k.situacao === 'em_campo') ?? ks.find(k => k.situacao === 'planejado') ?? ks.at(-1)!)

  /** Preço por saca: média dos contratos da safra ou, sem contratos, o preço de referência da cultura. */
  const preco = (culturaId: string) => {
    const c = r.contratos.filter(c => c.culturaId === culturaId),
      sc = c.reduce((s, x) => s + x.sacas, 0)
    return sc ? c.reduce((s, x) => s + x.sacas * x.precoSc, 0) / sc : (cultura.get(culturaId)?.precoRef ?? 0)
  }
  /** Resultado do cultivo. Antes da colheita vale a meta e o maior entre o orçado e o já gasto. */
  const resultado = (k: Cultivo, ajuste = { preco: 1, producao: 1 }) => {
    const fim = k.situacao === 'colhido' || k.situacao === 'perdido',
      gasto = custoOperacoes(k)
    return resultadoCultivo({
      areaHa: k.areaHa,
      producaoKg: k.producaoKg,
      metaScHa: k.metaScHa * ajuste.producao,
      kgSaca: cultura.get(k.culturaId)!.kgSaca,
      preco: preco(k.culturaId) * ajuste.preco,
      colhido: fim,
      rateioHa: r.rateioHa ?? 0,
      custoDireto: (fim ? gasto : Math.max(gasto, (k.orcamentoHa ?? 0) * k.areaHa)) + (k.custoOutros ?? 0),
    })
  }
  const abertas = r.operacoes
    .filter(o => o.situacao === 'planejada' || o.situacao === 'em_andamento')
    .sort((a, b) => a.dataPrevista.localeCompare(b.dataPrevista))
  const atrasadas = abertas.filter(o => o.situacao === 'planejada' && o.dataPrevista < hoje)
  const progresso = (k: Cultivo) => {
    const i = k.plantioReal ?? k.plantioPrevisto,
      total = diasEntre(i, k.colheitaPrevista),
      dia = diasEntre(i, k.colheitaFinal ?? hoje)
    return { dia, total, p: Math.max(0, Math.min(1, dia / total)) }
  }
  const ndvi = new Map<string, Retrato['ndvi']>()
  for (const n of r.ndvi) ndvi.set(n.areaId, [...(ndvi.get(n.areaId) ?? []), n])

  const vigorBaixo = vigorAbaixo(
    [...atual.values()].flatMap(k => {
      const n = ndvi.get(k.areaId)?.at(-1)
      return n && k.situacao === 'em_campo' && diasEntre(n.data, hoje) <= 25
        ? [{ areaId: k.areaId, culturaId: k.culturaId, plantio: k.plantioReal ?? k.plantioPrevisto, data: n.data, media: n.media }]
        : []
    }),
  )

  // Carência: até que dia o talhão não pode ser colhido por causa do que já foi aplicado.
  const carencia = new Map<string, { ate: string; produto: string }>()
  for (const o of r.operacoes)
    if (o.concluidaEm)
      for (const i of o.insumos) {
        const p = produto.get(i.produtoId)
        if (!p?.carenciaDias || i.usado === 0) continue
        const ate = somarDias(hojeISO(new Date(o.concluidaEm)), p.carenciaDias)
        if (ate > (carencia.get(o.areaId)?.ate ?? hoje)) carencia.set(o.areaId, { ate, produto: p.nome })
      }
  const necessidade = necessidadeInsumos(
    tudo.operacoes
      .filter(o => o.situacao === 'planejada' || o.situacao === 'em_andamento')
      .map(o => ({ data: o.dataPrevista, areaHa: o.areaPrevistaHa, insumos: o.insumos })),
    new Map(r.produtos.map(p => [p.id, p.saldo])),
  )
  return {
    hoje,
    area,
    cultura,
    cultivo,
    produto,
    maquina,
    pessoa,
    talhoes,
    atual,
    ciclos,
    preco,
    resultado,
    abertas,
    atrasadas,
    progresso,
    ndvi,
    vigorBaixo,
    carencia,
    necessidade,
    haLavoura: talhoes.reduce((s, t) => s + t.areaHa, 0),
  }
}
export type Indice = ReturnType<typeof indexar>
export const COR_NEUTRA = '#9aa79c'
export const COR_TIPO = { preservacao: '#2f7a63', agua: '#4489c9', instalacao: '#b9a37c' }
export const corArea = (a: Area | undefined, ix: Indice) =>
  !a ? COR_NEUTRA : a.tipo === 'talhao' ? (ix.cultura.get(ix.atual.get(a.id)?.culturaId ?? '')?.cor ?? COR_NEUTRA) : COR_TIPO[a.tipo]
