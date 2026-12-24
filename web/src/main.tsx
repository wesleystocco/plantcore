import '@fontsource-variable/geologica/wght.css'
import './estilo.css'
import { QueryClient } from '@tanstack/react-query'
import { type PersistedClient, PersistQueryClientProvider } from '@tanstack/react-query-persist-client'
import { del, get, set } from 'idb-keyval'
import { BarChart3, CalendarRange, ClipboardList, CloudSun, LogOut, Map as IconeMapa, Menu, Package, RefreshCw, Settings, Tractor, Wheat, WifiOff, X } from 'lucide-react'
import { Component, lazy, type ReactNode, StrictMode, Suspense, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, NavLink, Route, Routes, useLocation } from 'react-router'
import { NOMES_PAPEL } from '../../shared/esquemas.ts'
import { ComDica, Foto, Marca } from './comp/base.tsx'
import { api, Dados, limparAparelho, useDados } from './dados.tsx'
import { data } from './formato.ts'
import Entrar from './telas/Entrar.tsx'

const TELAS = [
  { para: '/', nome: 'Fazenda', Icone: IconeMapa, Tela: lazy(() => import('./telas/Fazenda.tsx')), aba: true },
  { para: '/safra', nome: 'Safra', Icone: CalendarRange, Tela: lazy(() => import('./telas/Safra.tsx')) },
  { para: '/operacoes', nome: 'Operações', Icone: ClipboardList, Tela: lazy(() => import('./telas/Operacoes.tsx')), aba: true },
  { para: '/estoque', nome: 'Estoque', Icone: Package, Tela: lazy(() => import('./telas/Estoque.tsx')), aba: true },
  { para: '/maquinas', nome: 'Máquinas', Icone: Tractor, Tela: lazy(() => import('./telas/Maquinas.tsx')) },
  { para: '/colheita', nome: 'Colheita', Icone: Wheat, Tela: lazy(() => import('./telas/Colheita.tsx')), aba: true },
  { para: '/resultado', nome: 'Resultado', Icone: BarChart3, Tela: lazy(() => import('./telas/Resultado.tsx')) },
  { para: '/clima', nome: 'Clima', Icone: CloudSun, Tela: lazy(() => import('./telas/Clima.tsx')) },
]
const Talhao = lazy(() => import('./telas/Talhao.tsx'))
const Caderno = lazy(() => import('./telas/Caderno.tsx'))
const Cadastros = lazy(() => import('./telas/Cadastros.tsx'))

// ───────────── Dados guardados no aparelho ─────────────
const DUAS_SEMANAS = 14 * 86_400_000
const cliente = new QueryClient({ defaultOptions: { queries: { gcTime: DUAS_SEMANAS, networkMode: 'offlineFirst' } } })
let espera: ReturnType<typeof setTimeout> | undefined
const guardar = {
  persistClient: (c: PersistedClient) => {
    clearTimeout(espera)
    espera = setTimeout(() => void set('cache-plantcore', c), 800)
  },
  restoreClient: () => get<PersistedClient>('cache-plantcore'),
  removeClient: () => del('cache-plantcore'),
}
const GUARDADOS = new Set(['retrato', 'clima'])
const opcoesGuardar = {
  persister: guardar,
  maxAge: DUAS_SEMANAS,
  buster: 'v1',
  dehydrateOptions: { shouldDehydrateQuery: (q: { state: { status: string }; queryKey: readonly unknown[] }) => q.state.status === 'success' && GUARDADOS.has(q.queryKey[0] as string) },
}

// ───────────── Moldura ─────────────
function Moldura() {
  const { r, fazenda, mudarFazenda, safra, mudarSafra, online, fila, aviso, sincronizar, descartar } = useDados()
  const [menu, setMenu] = useState(false), [mais, setMais] = useState(false), caixa = useRef<HTMLDivElement>(null), lugar = useLocation()
  const telas = TELAS.filter((t) => t.para !== '/resultado' || r.veValores), recusados = fila.filter((e) => e.erro), aEnviar = fila.length - recusados.length

  useEffect(() => {
    setMenu(false)
    setMais(false)
    scrollTo(0, 0)
  }, [lugar.pathname])
  useEffect(() => {
    if (!menu) return
    const fechar = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !caixa.current?.contains(e.target as Node)) setMenu(false)
    }
    addEventListener('pointerdown', fechar)
    addEventListener('keydown', fechar)
    return () => {
      removeEventListener('pointerdown', fechar)
      removeEventListener('keydown', fechar)
    }
  }, [menu])

  const sair = async () => {
    if (aEnviar && !confirm(`Há ${aEnviar} registros que ainda não foram enviados. Se sair agora, eles serão perdidos. Sair mesmo assim?`)) return
    await api('/sair', {}).catch(() => {})
    await limparAparelho(cliente)
    location.href = '/'
  }
  const escolherFazenda = r.fazendas.length > 1 && (
    <select className="pilula vidro" aria-label="Fazenda" value={fazenda?.id ?? ''} onChange={(e) => mudarFazenda(e.target.value)}>
      <option value="">Todas as fazendas</option>
      {r.fazendas.map((f) => (
        <option key={f.id} value={f.id}>
          {f.nome}
        </option>
      ))}
    </select>
  )
  return (
    <>
      <a className="pular" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="topo escuro">
        <Marca />
        <nav className="nav vidro" aria-label="Principal">
          {telas.map((t) => (
            <NavLink key={t.para} to={t.para} end={t.para === '/'}>
              {t.nome}
            </NavLink>
          ))}
        </nav>
        <div className="topo-fim">
          {(!online || aEnviar > 0) && (
            <button className="pilula vidro" onClick={() => void sincronizar()} title="Tentar enviar agora">
              {online ? <RefreshCw size={16} /> : <WifiOff size={16} />}
              {aEnviar ? `${aEnviar} a enviar` : 'Sem sinal'}
            </button>
          )}
          <span className="so-largo">{escolherFazenda}</span>
          {r.safras.length > 0 && (
            <select className="pilula vidro" aria-label="Safra" value={safra?.id ?? ''} onChange={(e) => mudarSafra(e.target.value)}>
              {r.safras.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.nome}
                </option>
              ))}
            </select>
          )}
          <div className="menu" ref={caixa}>
            <button className="redondo vidro" aria-expanded={menu} aria-label="Sua conta" onClick={() => setMenu(!menu)}>
              {r.usuario.nome
                .split(' ')
                .map((p) => p[0])
                .slice(0, 2)
                .join('')}
            </button>
            {menu && (
              <div className="menu-caixa">
                <div className="menu-quem">
                  <b>{r.usuario.nome}</b>
                  <p>
                    {NOMES_PAPEL[r.usuario.papel]}, {r.org.nome}
                  </p>
                </div>
                <NavLink to="/cadastros">
                  <Settings size={18} />
                  Cadastros e equipe
                </NavLink>
                <button onClick={sair}>
                  <LogOut size={18} />
                  Sair
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      <main id="conteudo" tabIndex={-1}>
        <Protecao key={lugar.pathname}>
          <Suspense fallback={<div className="espera" />}>
            <Routes>
              {telas.map((t) => (
                <Route key={t.para} path={t.para} element={<t.Tela />} />
              ))}
              <Route path="talhao/:id" element={<Talhao />} />
              <Route path="cadastros" element={<Cadastros />} />
              <Route path="*" element={<TelaCheia titulo="Página não encontrada" texto="O endereço pode ter mudado." botao="Voltar ao mapa" fazer={() => location.assign('/')} />} />
            </Routes>
          </Suspense>
        </Protecao>
      </main>

      <nav className="abas" aria-label="Principal no celular">
        {telas
          .filter((t) => t.aba)
          .map(({ para, nome, Icone }) => (
            <NavLink key={para} to={para} end={para === '/'}>
              <Icone size={21} strokeWidth={1.7} />
              {nome}
            </NavLink>
          ))}
        <button aria-expanded={mais} onClick={() => setMais(!mais)}>
          {mais ? <X size={21} /> : <Menu size={21} strokeWidth={1.7} />}
          Mais
        </button>
      </nav>
      {mais && (
        <div className="menu-caixa menu-mais">
          {escolherFazenda && <div className="menu-fazenda">{escolherFazenda}</div>}
          {telas
            .filter((t) => !t.aba)
            .map(({ para, nome, Icone }) => (
              <NavLink key={para} to={para}>
                <Icone size={19} strokeWidth={1.7} />
                {nome}
              </NavLink>
            ))}
          <NavLink to="/cadastros">
            <Settings size={19} strokeWidth={1.7} />
            Cadastros e equipe
          </NavLink>
        </div>
      )}

      {recusados.length > 0 ? (
        <div className="torrada ruim" role="alert">
          {recusados.map((e) => (
            <div key={e.chave} className="linha">
              <span className="cresce">
                {e.resumo}, registrado em {data(e.em)}, não foi aceito: {e.erro}
              </span>
              <button className="bt vidrado p" onClick={() => void descartar(e.chave)}>
                Descartar
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div role="status">{aviso && <div className="torrada">{aviso}</div>}</div>
      )}
    </>
  )
}

// ───────────── Quando algo não abre ─────────────
function TelaCheia({ titulo, texto, botao, fazer }: { titulo: string; texto: string; botao: string; fazer(): void }) {
  return (
    <div className="porta escuro">
      <Foto nome="talhao" />
      <div className="porta-aviso">
        <h1>{titulo}</h1>
        <p>{texto}</p>
        <button className="bt canola" onClick={fazer}>
          {botao}
        </button>
      </div>
    </div>
  )
}
class Protecao extends Component<{ children: ReactNode }, { quebrou: boolean }> {
  state = { quebrou: false }
  static getDerivedStateFromError() {
    return { quebrou: true }
  }
  render() {
    if (!this.state.quebrou) return this.props.children
    return <TelaCheia titulo="Esta tela não abriu" texto="Seus registros estão guardados. Recarregue para continuar." botao="Recarregar" fazer={() => location.reload()} />
  }
}
const Carregando = (
  <div className="porta porta-espera">
    <RefreshCw className="girando" aria-label="Carregando a fazenda" />
  </div>
)

createRoot(document.getElementById('raiz')!).render(
  <StrictMode>
    <PersistQueryClientProvider client={cliente} persistOptions={opcoesGuardar}>
      <BrowserRouter>
        <Protecao>
          <ComDica>
            <Dados
              carregando={Carregando}
              semSessao={<Entrar />}
              semConexao={(tentar) => <TelaCheia titulo="Sem conexão com o servidor" texto="Este aparelho ainda não tem os dados da fazenda guardados. Conecte à internet uma vez e depois ele abre mesmo sem sinal." botao="Tentar de novo" fazer={tentar} />}
            >
              <Routes>
                <Route
                  path="talhao/:id/caderno"
                  element={
                    <Suspense fallback={Carregando}>
                      <Caderno />
                    </Suspense>
                  }
                />
                <Route path="*" element={<Moldura />} />
              </Routes>
            </Dados>
          </ComDica>
        </Protecao>
      </BrowserRouter>
    </PersistQueryClientProvider>
  </StrictMode>,
)
