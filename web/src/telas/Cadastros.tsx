import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, Plus } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { NOMES_ACAO, NOMES_PAPEL } from '../../../shared/esquemas.ts'
import { type Papel, PAPEIS } from '../../../shared/regras.ts'
import { Faixa, Gaveta, Secao, Selo, Vazio } from '../comp/base.tsx'
import { FormFazenda, FormSafra } from '../comp/cadastro.tsx'
import { Formulario } from '../comp/formulario.tsx'
import { api, limparAparelho, useDados } from '../dados.tsx'
import { data, n0, n1, quando, reais } from '../formato.ts'
import type { Cultura, Retrato } from '../tipos.ts'

type Pessoa = Retrato['equipe'][number]
type Abrir = { que: 'fazenda'; x?: Retrato['fazendas'][number] } | { que: 'safra'; x?: Retrato['safras'][number] } | { que: 'cultura'; x?: Cultura } | { que: 'pessoa'; x?: Pessoa } | { que: 'senha' | 'excluir' } | null
/** O que cada perfil faz, em uma frase. */
const PAPEL_FAZ: Record<Papel, string> = {
  proprietario: 'Vê e altera tudo, incluindo equipe e valores.',
  gerente: 'Cuida de toda a operação e dos valores. Não mexe na equipe.',
  agronomo: 'Desenha áreas, planeja cultivos e operações. Não vê valores.',
  almoxarife: 'Controla o estoque e registra ocorrências.',
  operador: 'Executa as operações e registra ocorrências, chuva e abastecimento.',
  financeiro: 'Cuida de contas, contratos e resultado.',
}

export default function Cadastros() {
  const { r, pode } = useDados(), [abrir, setAbrir] = useState<Abrir>(null), fechar = () => setAbrir(null)
  const mapa = (id: string) => r.areas.filter((a) => a.fazendaId === id).reduce((s, a) => s + a.areaHa, 0), dono = r.usuario.papel === 'proprietario'
  const botao = (texto: string, abre: Abrir) => (
    <button className="bt claro" onClick={() => setAbrir(abre)}>
      <Plus size={16} />
      {texto}
    </button>
  )
  return (
    <>
      <Faixa foto="talhao" foco="center 70%" titulo="Cadastros e equipe" sub={r.org.nome} />
      <div className="conteudo">
        <div className="duas iguais">
          <div>
            <Secao titulo="Fazendas" acao={pode('areas') && botao('Cadastrar fazenda', { que: 'fazenda' })}>
              {r.fazendas.length ? (
                <ul className="lista">
                  {r.fazendas.map((f) => {
                    const m = mapa(f.id), dif = f.areaDocumentoHa ? m - f.areaDocumentoHa : 0
                    return (
                      <li key={f.id}>
                        <div className="cresce">
                          <b>{f.nome}</b>
                          <div className="fraco">{[f.municipio, f.uf].filter(Boolean).join(', ') || 'Sem município'}</div>
                          <div className="fraco">
                            {n1(m)} ha no mapa{f.areaDocumentoHa ? `, ${n1(f.areaDocumentoHa)} ha no documento` : ''}
                            {f.areaDocumentoHa && Math.abs(dif) / f.areaDocumentoHa > 0.02 && ` (${dif > 0 ? 'sobram' : 'faltam'} ${n1(Math.abs(dif))} ha)`}
                          </div>
                          {(f.car || f.matriculas) && <div className="fraco quebra-texto">{[f.car && `CAR ${f.car}`, f.matriculas && `matrícula ${f.matriculas}`].filter(Boolean).join(', ')}</div>}
                        </div>
                        {pode('areas') && (
                          <button className="bt claro p" onClick={() => setAbrir({ que: 'fazenda', x: f })}>
                            Editar
                          </button>
                        )}
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <Vazio titulo="Nenhuma fazenda cadastrada" />
              )}
            </Secao>

            <Secao titulo="Culturas" sub="O peso da saca e o padrão de umidade valem na balança. O preço vale enquanto não há contrato." acao={pode('planejar') && botao('Cadastrar cultura', { que: 'cultura' })}>
              <ul className="lista">
                {r.culturas.map((c) => (
                  <li key={c.id}>
                    <i className="ponto" style={{ background: c.cor }} />
                    <div className="cresce">
                      <b>{c.nome}</b>
                      <div className="fraco">
                        Saca de {n0(c.kgSaca)} kg, {n1(c.umidadePadrao)} % de umidade
                        {c.precoRef ? `, ${reais(c.precoRef, 2)}` : ''}
                      </div>
                    </div>
                    {(pode('planejar') || pode('financeiro')) && r.veValores && (
                      <button className="bt claro p" onClick={() => setAbrir({ que: 'cultura', x: c })}>
                        Editar
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            </Secao>

            <Secao titulo="Safras" acao={pode('planejar') && botao('Criar safra', { que: 'safra' })}>
              {r.safras.length ? (
                <ul className="lista">
                  {r.safras.map((s) => (
                    <li key={s.id}>
                      <div className="cresce">
                        <b>{s.nome}</b>
                        <div className="fraco">
                          {data(s.inicio)} de {s.inicio.slice(0, 4)} a {data(s.fim)} de {s.fim.slice(0, 4)}
                        </div>
                      </div>
                      {pode('planejar') && (
                        <button className="bt claro p" onClick={() => setAbrir({ que: 'safra', x: s })}>
                          Editar
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              ) : (
                <Vazio titulo="Nenhuma safra criada" />
              )}
            </Secao>
          </div>

          <div>
            {pode('equipe') && (
              <Secao titulo="Equipe" sub="Cada pessoa entra com o próprio e-mail e vê só o que o perfil permite." acao={botao('Adicionar pessoa', { que: 'pessoa' })}>
                <ul className="lista">
                  {r.equipe.map((p) => (
                    <li key={p.id} data-inativo={!p.ativo || undefined}>
                      <div className="cresce">
                        <b>{p.nome}</b> {!p.ativo && <Selo>sem acesso</Selo>}
                        <div className="fraco">{NOMES_PAPEL[p.papel]}</div>
                        <div className="fraco quebra-texto">{p.email}</div>
                      </div>
                      <button className="bt claro p" onClick={() => setAbrir({ que: 'pessoa', x: p })}>
                        Editar
                      </button>
                    </li>
                  ))}
                </ul>
              </Secao>
            )}
            <Secao titulo="Seu acesso">
              <ul className="lista">
                <li>
                  <div className="cresce">
                    <b>{r.usuario.nome}</b>
                    <div className="fraco">{NOMES_PAPEL[r.usuario.papel]}</div>
                    <div className="fraco quebra-texto">{r.usuario.email}</div>
                  </div>
                  <button className="bt claro p" onClick={() => setAbrir({ que: 'senha' })}>
                    Trocar senha
                  </button>
                </li>
              </ul>
            </Secao>
            {pode('equipe') && <Atividades />}
            {dono && (
              <Secao titulo="Seus dados" sub="Tudo o que foi registrado é da fazenda. Baixe quando quiser, em formato aberto.">
                <div className="folha linha quebra">
                  <a className="bt claro" href="/api/exportar" download>
                    <Download size={16} />
                    Baixar todos os dados
                  </a>
                  <button className="bt perigo" onClick={() => setAbrir({ que: 'excluir' })}>
                    Excluir conta
                  </button>
                </div>
              </Secao>
            )}
          </div>
        </div>
      </div>
      {abrir?.que === 'fazenda' && <FormFazenda f={abrir.x} fechar={fechar} />}
      {abrir?.que === 'safra' && <FormSafra s={abrir.x} fechar={fechar} />}
      {abrir?.que === 'cultura' && <FormCultura c={abrir.x} fechar={fechar} />}
      {abrir?.que === 'pessoa' && <FormPessoa p={abrir.x} fechar={fechar} />}
      {abrir?.que === 'senha' && <TrocarSenha fechar={fechar} />}
      {abrir?.que === 'excluir' && <ExcluirConta fechar={fechar} />}
    </>
  )
}

function FormCultura({ c, fechar }: { c?: Cultura; fechar(): void }) {
  return (
    <Formulario
      acao={c ? 'culturaEditar' : 'cultura'}
      titulo={c ? `Editar ${c.nome.toLowerCase()}` : 'Cadastrar cultura'}
      botao={c ? 'Salvar' : 'Cadastrar cultura'}
      feito={c ? 'Cultura salva.' : 'Cultura cadastrada.'}
      fechar={fechar}
      inicial={c ?? { cor: '#7a8f3c', kgSaca: 60, umidadePadrao: 14 }}
      montar={(v) => ({ ...v, precoRef: v.precoRef ?? 0 })}
      campos={[
        { k: 'nome', rotulo: 'Nome', meia: true },
        { k: 'cor', rotulo: 'Cor no mapa', tipo: 'cor', meia: true },
        { k: 'kgSaca', rotulo: 'Peso da saca', tipo: 'numero', sufixo: 'kg', meia: true },
        { k: 'umidadePadrao', rotulo: 'Umidade padrão', tipo: 'numero', sufixo: '%', meia: true },
        { k: 'precoRef', rotulo: 'Preço de referência por saca', tipo: 'numero', sufixo: 'R$', opcional: true, dica: 'Atualize com a cotação da sua região.' },
      ]}
    />
  )
}

function FormPessoa({ p, fechar }: { p?: Pessoa; fechar(): void }) {
  const { r } = useDados(), eu = p?.id === r.usuario.id
  return (
    <Formulario
      acao={p ? 'pessoaEditar' : 'pessoa'}
      titulo={p ? `Editar ${p.nome}` : 'Adicionar pessoa'}
      sub={p?.email}
      botao={p ? 'Salvar' : 'Adicionar pessoa'}
      feito={p ? 'Dados salvos.' : 'Pessoa adicionada. Entregue a senha e peça para trocar no primeiro acesso.'}
      fechar={fechar}
      inicial={p ? { id: p.id, nome: p.nome, papel: p.papel, custoHora: p.custoHora, ativo: p.ativo } : { papel: 'operador' }}
      montar={(v) => ({ ...v, custoHora: v.custoHora ?? 0, ...(p ? { senha: v.senha || null } : {}) })}
      campos={[
        { k: 'nome', rotulo: 'Nome' },
        ...(p ? [] : [{ k: 'email', rotulo: 'E-mail', tipo: 'email' as const }]),
        ...(eu ? [] : [{ k: 'papel', rotulo: 'Perfil', tipo: 'escolha' as const, opcoes: PAPEIS.map((x): [string, string] => [x, NOMES_PAPEL[x]]) }]),
        { k: 'custoHora', rotulo: 'Custo por hora', tipo: 'numero', sufixo: 'R$', opcional: true, dica: 'Salário e encargos divididos pelas horas do mês. Entra no custo das operações.' },
        ...(eu ? [] : [{ k: 'senha', rotulo: p ? 'Nova senha' : 'Senha inicial', tipo: 'senha' as const, opcional: !!p, dica: p ? 'Preencha só para trocar. A pessoa sai de todos os aparelhos.' : '10 caracteres ou mais.' }]),
        ...(p && !eu ? [{ k: 'ativo', rotulo: 'Pode entrar no sistema', tipo: 'sim' as const, dica: 'Sem acesso, o histórico da pessoa continua guardado.' }] : []),
      ]}
      previa={(v) => (v.papel && !eu ? <p className="recado">{PAPEL_FAZ[v.papel as Papel]}</p> : null)}
    />
  )
}

function Atividades() {
  const [mostrar, setMostrar] = useState(8), { data: l, error } = useQuery({ queryKey: ['auditoria'], queryFn: () => api<{ id: number; acao: string; em: string; usuario: string | null }[]>('/auditoria'), staleTime: 15_000 })
  return (
    <Secao titulo="Últimas atividades" sub="Quem fez o quê. O registro guarda também o valor anterior de cada alteração.">
      {l?.length ? (
        <>
          <ul className="lista">
            {l.slice(0, mostrar).map((x) => (
              <li key={x.id}>
                <span className="cresce">
                  <b>{x.usuario ?? 'Alguém'}</b> {NOMES_ACAO[x.acao] ?? x.acao}
                </span>
                <span className="fraco">
                  {quando(x.em)}, {new Date(x.em).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                </span>
              </li>
            ))}
          </ul>
          {l.length > mostrar && (
            <button className="bt claro mais-itens" onClick={() => setMostrar(100)}>
              Mostrar as últimas {l.length}
            </button>
          )}
        </>
      ) : (
        <Vazio titulo={error ? 'Conecte à internet para ver as atividades' : l ? 'Nenhuma atividade ainda' : 'Carregando'} />
      )}
    </Secao>
  )
}

// ───────────── Acesso e conta ─────────────
function FormSimples({ titulo, sub, botao, perigo, fechar, enviar, children }: { titulo: string; sub?: string; botao: string; perigo?: boolean; fechar(): void; enviar(v: Record<string, string>): Promise<void>; children: React.ReactNode }) {
  const [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(false)
  const mandar = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setErro('')
    setOcupado(true)
    try {
      await enviar(Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>)
    } catch (x) {
      setErro((x as Error).message)
      setOcupado(false)
    }
  }
  return (
    <Gaveta titulo={titulo} sub={sub} fechar={fechar}>
      <form className="sem-caixa" onSubmit={mandar}>
        <div className="meio">
          <div className="campos">
            {children}
            <div role="alert" className="largura-toda">
              {erro && <p className="recado erro">{erro}</p>}
            </div>
          </div>
        </div>
        <footer>
          <button className={`bt ${perigo ? 'perigo' : ''}`} disabled={ocupado}>
            {ocupado ? 'Aguarde' : botao}
          </button>
          <button type="button" className="bt claro" onClick={fechar}>
            Cancelar
          </button>
        </footer>
      </form>
    </Gaveta>
  )
}
const Entrada = ({ nome, rotulo, ...p }: { nome: string; rotulo: string } & React.InputHTMLAttributes<HTMLInputElement>) => (
  <div className="campo">
    <label htmlFor={nome}>{rotulo}</label>
    <input id={nome} name={nome} className="entrada" required {...p} />
  </div>
)
function TrocarSenha({ fechar }: { fechar(): void }) {
  const { avisar } = useDados()
  return (
    <FormSimples
      titulo="Trocar senha"
      sub="Os outros aparelhos onde você entrou serão desconectados."
      botao="Trocar senha"
      fechar={fechar}
      enviar={async (v) => {
        await api('/senha', { corpo: v })
        avisar('Senha trocada.')
        fechar()
      }}
    >
      <Entrada nome="atual" rotulo="Senha atual" type="password" autoComplete="current-password" />
      <Entrada nome="nova" rotulo="Nova senha, com 10 caracteres ou mais" type="password" autoComplete="new-password" minLength={10} />
    </FormSimples>
  )
}
function ExcluirConta({ fechar }: { fechar(): void }) {
  const { r } = useDados(), q = useQueryClient()
  return (
    <FormSimples
      titulo="Excluir conta"
      sub="Apaga mapa, safras, estoque, contas, fotos e acessos de toda a equipe. Não dá para desfazer."
      botao="Excluir tudo"
      perigo
      fechar={fechar}
      enviar={async (v) => {
        await api('/conta/excluir', { corpo: v })
        await limparAparelho(q)
        location.href = '/'
      }}
    >
      <p className="recado atencao">Baixe uma cópia dos dados antes de continuar.</p>
      <Entrada nome="empresa" rotulo={`Escreva "${r.org.nome}" para confirmar`} autoComplete="off" />
      <Entrada nome="senha" rotulo="Sua senha" type="password" autoComplete="current-password" />
    </FormSimples>
  )
}
