import { useQuery, useQueryClient } from '@tanstack/react-query'
import { type FormEvent, useEffect, useState } from 'react'
import { Foto, Marca } from '../comp/base.tsx'
import { api, ErroApi } from '../dados.tsx'

export default function Entrar() {
  const q = useQueryClient()
  const [novo, setNovo] = useState(false),
    [erro, setErro] = useState(''),
    [exemplo, setExemplo] = useState(false),
    [ocupado, setOcupado] = useState<'' | 'form' | 'demo'>('')
  const { data: config } = useQuery({ queryKey: ['config'], queryFn: () => api<{ demo: boolean; exemplo: boolean }>('/config') })
  useEffect(() => {
    document.title = 'Entrar | Plantcore'
  }, [])

  const entrar = async (rota: string, corpo: unknown, oque: 'form' | 'demo') => {
    setErro('')
    setOcupado(oque)
    try {
      // Montar a fazenda de exemplo pode levar meio minuto em um servidor pequeno.
      await api(rota, { corpo, espera: 90_000 })
      sessionStorage.removeItem('safra')
      await q.resetQueries({ queryKey: ['retrato'] })
    } catch (e) {
      setErro(e instanceof ErroApi ? e.message : 'Sem conexão com o servidor.')
      setOcupado('')
    }
  }
  const enviar = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    const dados = Object.fromEntries(new FormData(e.currentTarget))
    void entrar(novo ? '/conta' : '/entrar', novo ? { ...dados, exemplo } : dados, 'form')
  }
  const campo = (nome: string, rotulo: string, tipo: string, completar: string) => (
    <div className="campo">
      <label htmlFor={nome}>{rotulo}</label>
      <input
        id={nome}
        name={nome}
        type={tipo}
        autoComplete={completar}
        className="entrada"
        required
        minLength={nome === 'senha' && novo ? 10 : undefined}
      />
    </div>
  )
  return (
    <div className="porta escuro">
      <Foto nome="entrada" foco="40% 60%" />
      <div className="porta-dentro">
        <Marca />
        <div className="porta-texto">
          <h1>A fazenda inteira, talhão por talhão</h1>
          <p>
            Desenhe suas áreas no mapa e acompanhe plantio, insumos, máquinas, colheita e lucro de cada hectare. Funciona no celular, mesmo
            sem sinal.
          </p>
        </div>
        <form className="vidro porta-caixa" onSubmit={enviar} key={String(novo)}>
          <h2>{novo ? 'Criar conta da fazenda' : 'Entrar'}</h2>
          <div className="campos">
            {novo && campo('empresa', 'Nome da fazenda ou empresa', 'text', 'organization')}
            {novo && campo('nome', 'Seu nome', 'text', 'name')}
            {campo('email', 'E-mail', 'email', 'email')}
            {campo('senha', novo ? 'Senha, com 10 caracteres ou mais' : 'Senha', 'password', novo ? 'new-password' : 'current-password')}
          </div>
          {novo && config?.exemplo && (
            <label className="porta-exemplo">
              <input type="checkbox" checked={exemplo} onChange={e => setExemplo(e.target.checked)} />
              <span>
                Começar com uma fazenda de exemplo
                <small>Talhões, estoque, máquinas, colheita e contas já preenchidos. Leva cerca de meio minuto.</small>
              </span>
            </label>
          )}
          <div role="alert">{erro && <p className="recado erro">{erro}</p>}</div>
          <button className="bt canola" disabled={!!ocupado}>
            {ocupado === 'form' ? (novo && exemplo ? 'Preparando a fazenda' : 'Aguarde') : novo ? 'Criar conta' : 'Entrar'}
          </button>
          {config?.demo && !novo && (
            <button type="button" className="bt vidrado" disabled={!!ocupado} onClick={() => entrar('/demonstracao', {}, 'demo')}>
              {ocupado === 'demo' ? 'Preparando a fazenda' : 'Ver fazenda de demonstração'}
            </button>
          )}
          <p className="porta-troca">
            <button
              type="button"
              className="link"
              onClick={() => {
                setNovo(!novo)
                setErro('')
              }}
            >
              {novo ? 'Já tenho conta' : 'Criar conta da fazenda'}
            </button>
          </p>
          {!novo && <p className="fraco">Esqueceu a senha? O proprietário da conta define uma nova em Cadastros e equipe.</p>}
        </form>
      </div>
    </div>
  )
}
