import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Download, FileText, KeyRound, Plus, Trash2 } from 'lucide-react'
import { type FormEvent, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { NOMES_ACAO, NOMES_PAPEL, TIPOS_AREA } from '../../../shared/nomes.ts'
import { type Papel, PAPEIS } from '../../../shared/regras.ts'
import { Faixa, Gaveta, Pilha, Secao, Selo, Vazio } from '../comp/base.tsx'
import { FormFazenda, FormSafra } from '../comp/cadastro.tsx'
import { DesenhoFazenda } from '../comp/desenho.tsx'
import { Formulario } from '../comp/formulario.tsx'
import { foiFeita } from '../comp/operacao.tsx'
import { CartaoFoto, fotoCultura } from '../comp/vidro.tsx'
import { api, COR_TIPO, corArea, limparAparelho, useDados, useIndice } from '../dados.tsx'
import { dataAno, fino, ha as txtHa, iniciais, n0, n1, plural, quando, reais } from '../formato.ts'
import type { Cultura, Retrato } from '../tipos.ts'

type Pessoa = Retrato['equipe'][number]
type Abrir =
  | { que: 'fazenda'; x?: Retrato['fazendas'][number] }
  | { que: 'safra'; x?: Retrato['safras'][number] }
  | { que: 'cultura'; x?: Cultura }
  | { que: 'pessoa'; x?: Pessoa }
  | { que: 'senha' | 'excluir' }
  | null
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
  const { r, pode } = useDados(),
    ix = useIndice(),
    ir = useNavigate(),
    [abrir, setAbrir] = useState<Abrir>(null),
    fechar = () => setAbrir(null)
  const dono = r.usuario.papel === 'proprietario',
    ativos = r.equipe.filter(p => p.ativo).length,
    total = r.areas.reduce((s, a) => s + a.areaHa, 0)
  const botao = (texto: string, abre: Abrir) => (
    <button className="bt claro" onClick={() => setAbrir(abre)}>
      <Plus size={16} />
      {texto}
    </button>
  )
  const editaCultura = (pode('planejar') || pode('financeiro')) && r.veValores
  return (
    <>
      <Faixa
        foto="cadastros"
        foco="center 60%"
        titulo="Cadastros e equipe"
        sub={r.org.nome}
        numeros={[
          [
            <>
              {n1(total)}
              <small>ha</small>
            </>,
            'desenhados no mapa',
          ],
          [n0(ix.talhoes.length), ix.talhoes.length === 1 ? 'talhão' : 'talhões'],
          [n0(r.culturas.length), r.culturas.length === 1 ? 'cultura' : 'culturas'],
          ...(pode('equipe') ? [[n0(ativos), ativos === 1 ? 'pessoa com acesso' : 'pessoas com acesso'] as [string, string]] : []),
        ]}
      />
      <div className="conteudo">
        <Secao
          titulo="Fazendas"
          sub="O desenho mostra cada área no lugar certo. Toque em um talhão para abrir."
          acao={pode('areas') && botao('Cadastrar fazenda', { que: 'fazenda' })}
        >
          {r.fazendas.length ? (
            r.fazendas.map(f => (
              <FichaFazenda
                key={f.id}
                f={f}
                editar={pode('areas') ? () => setAbrir({ que: 'fazenda', x: f }) : undefined}
                abrir={id => ir(`/talhao/${id}`)}
              />
            ))
          ) : (
            <Vazio foto="entrada" titulo="Nenhuma fazenda cadastrada">
              Comece pelo nome e pelo município. Depois desenhe os talhões no mapa ou importe o arquivo do CAR.
            </Vazio>
          )}
        </Secao>

        {pode('equipe') && (
          <Secao
            solta
            titulo="Equipe"
            sub="Cada pessoa entra com o próprio e-mail e vê só o que o perfil permite."
            acao={botao('Adicionar pessoa', { que: 'pessoa' })}
          >
            <ul className="pessoas">
              {r.equipe.map(p => {
                const feitas = r.operacoes.filter(o => o.operadorId === p.id && foiFeita(o)),
                  ha = feitas.reduce((s, o) => s + (o.areaFeitaHa ?? 0), 0)
                return (
                  <li key={p.id} className="pessoa" data-inativo={!p.ativo || undefined}>
                    <div className="linha">
                      <span className="iniciais" aria-hidden>
                        {iniciais(p.nome)}
                      </span>
                      <div className="cresce">
                        <b>{p.nome}</b>
                        <span>{NOMES_PAPEL[p.papel]}</span>
                      </div>
                      {!p.ativo && <Selo>sem acesso</Selo>}
                    </div>
                    <p>{PAPEL_FAZ[p.papel]}</p>
                    <div className="entre">
                      <small>{feitas.length ? `${plural(feitas.length, 'operação', 'operações')}, ${txtHa(ha)} ha` : p.email}</small>
                      <button className="bt claro p" onClick={() => setAbrir({ que: 'pessoa', x: p })}>
                        Editar
                      </button>
                    </div>
                  </li>
                )
              })}
              <li>
                <button className="pessoa nova" onClick={() => setAbrir({ que: 'pessoa' })}>
                  <span className="iniciais">
                    <Plus size={20} />
                  </span>
                  Adicionar pessoa
                  <small>Operador, agrônomo, almoxarife, financeiro ou gerente</small>
                </button>
              </li>
            </ul>
          </Secao>
        )}

        <Secao
          solta
          titulo="Culturas"
          sub="O peso da saca e a umidade padrão valem na balança. O preço vale enquanto não há contrato."
          acao={pode('planejar') && botao('Cadastrar cultura', { que: 'cultura' })}
        >
          <div className="grade-culturas">
            {r.culturas.map(c => {
              const ha = r.cultivos.filter(k => k.culturaId === c.id).reduce((s, k) => s + k.areaHa, 0)
              return (
                <CartaoFoto
                  key={c.id}
                  foto={fotoCultura(c.nome)}
                  tocar={editaCultura ? () => setAbrir({ que: 'cultura', x: c }) : undefined}
                  rotulo={editaCultura ? `Editar ${c.nome.toLowerCase()}` : undefined}
                >
                  <span className="cultura-nome">
                    <i className="ponto" style={{ background: c.cor }} />
                    {c.nome}
                  </span>
                  <span className="cultura-pe">
                    <b>{c.precoRef ? `${reais(c.precoRef, 2)}/sc` : 'sem preço'}</b>
                    <span>
                      saca de {n0(c.kgSaca)} kg, {n1(c.umidadePadrao)}% de umidade
                    </span>
                    <span>{ha ? `${txtHa(ha)} ha nesta safra` : 'fora desta safra'}</span>
                  </span>
                </CartaoFoto>
              )
            })}
          </div>
        </Secao>

        <div className="duas iguais">
          <Secao titulo="Safras" acao={pode('planejar') && botao('Criar safra', { que: 'safra' })}>
            {r.safras.length ? (
              <ul className="lista">
                {r.safras.map(s => {
                  const h = r.historico.filter(x => x.safra === s.nome),
                    kg = h.reduce((t, x) => t + x.producaoKg, 0),
                    atual = s.id === r.safraId
                  return (
                    <li key={s.id}>
                      <div className="cresce">
                        <b>{s.nome}</b> {atual && <Selo tipo="bom">aberta</Selo>}
                        <div className="fraco">
                          {dataAno(s.inicio)} a {dataAno(s.fim)}
                        </div>
                      </div>
                      {h.length > 0 && (
                        <div className="fraco direita">
                          {plural(h.length, 'cultivo', 'cultivos')}
                          <div>{kg ? `${n0(kg / 1000)} t colhidas` : `${txtHa(h.reduce((t, x) => t + x.areaHa, 0))} ha`}</div>
                        </div>
                      )}
                      {pode('planejar') && (
                        <button className="bt claro p" onClick={() => setAbrir({ que: 'safra', x: s })}>
                          Editar
                        </button>
                      )}
                    </li>
                  )
                })}
              </ul>
            ) : (
              <Vazio titulo="Nenhuma safra criada" />
            )}
          </Secao>
          <Secao titulo="Seu acesso e seus dados" sub={`${r.usuario.nome}, ${NOMES_PAPEL[r.usuario.papel].toLowerCase()}`}>
            <ul className="lista">
              <li>
                <KeyRound size={20} strokeWidth={1.6} aria-hidden />
                <div className="cresce">
                  <b>Senha</b>
                  <div className="fraco quebra-texto">{r.usuario.email}</div>
                </div>
                <button className="bt claro p" onClick={() => setAbrir({ que: 'senha' })}>
                  Trocar senha
                </button>
              </li>
              {dono && (
                <>
                  <li>
                    <Download size={20} strokeWidth={1.6} aria-hidden />
                    <div className="cresce">
                      <b>Tudo o que foi registrado é da fazenda</b>
                      <div className="fraco">Baixe quando quiser, em formato aberto.</div>
                    </div>
                    <a className="bt claro p" href="/api/exportar" download>
                      Baixar dados
                    </a>
                  </li>
                  <li>
                    <Trash2 size={20} strokeWidth={1.6} aria-hidden />
                    <div className="cresce">
                      <b>Encerrar o uso</b>
                      <div className="fraco">Apaga a conta e tudo o que foi registrado.</div>
                    </div>
                    <button className="bt perigo p" onClick={() => setAbrir({ que: 'excluir' })}>
                      Excluir conta
                    </button>
                  </li>
                </>
              )}
            </ul>
          </Secao>
        </div>
        {pode('equipe') && <Atividades />}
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

const TIPO_USO = [
  ['talhao', 'Lavoura', 'var(--folha)'],
  ['preservacao', 'Preservação', COR_TIPO.preservacao],
  ['agua', 'Água', COR_TIPO.agua],
  ['instalacao', 'Instalações', COR_TIPO.instalacao],
] as const
/** A fazenda inteira em uma ficha: desenho, uso da terra e diferença para o documento. */
function FichaFazenda({ f, editar, abrir }: { f: Retrato['fazendas'][number]; editar?(): void; abrir(id: string): void }) {
  const { r, pode } = useDados(),
    ix = useIndice(),
    areas = r.areas.filter(a => a.fazendaId === f.id),
    ha = (t?: string) => areas.filter(a => !t || a.tipo === t).reduce((s, a) => s + a.areaHa, 0)
  const mapa = ha(),
    doc = f.areaDocumentoHa,
    dif = doc ? mapa - doc : 0,
    culturas = [...new Set(areas.map(a => ix.cultura.get(ix.atual.get(a.id)?.culturaId ?? '')).filter(c => !!c))]
  return (
    <div className="ficha-fazenda">
      {areas.length > 0 && (
        <div>
          <DesenhoFazenda
            areas={areas}
            cor={a => (a.tipo === 'talhao' && !ix.atual.has(a.id) ? 'var(--folha)' : corArea(a, ix))}
            detalhe={a =>
              a.tipo === 'talhao' ? (ix.cultura.get(ix.atual.get(a.id)?.culturaId ?? '')?.nome ?? 'sem cultivo') : TIPOS_AREA[a.tipo]
            }
            tocar={a => abrir(a.id)}
          />
          <ul className="legenda deitada">
            {culturas.map(c => (
              <li key={c.id}>
                <i className="ponto" style={{ background: c.cor }} />
                {c.nome}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div>
        <div className="entre">
          <div>
            <h3>{f.nome}</h3>
            <p className="fraco">{[f.municipio, f.uf].filter(Boolean).join(', ') || 'Sem município'}</p>
          </div>
          {editar && (
            <button className="bt claro" onClick={editar}>
              Editar
            </button>
          )}
        </div>
        <dl className="pares quatro-pares">
          <div>
            <dt>No mapa</dt>
            <dd>{fino(mapa)} ha</dd>
          </div>
          <div>
            <dt>No documento</dt>
            <dd>{doc ? `${fino(doc)} ha` : 'não informado'}</dd>
          </div>
          <div>
            <dt>Lavoura</dt>
            <dd>{fino(ha('talhao'))} ha</dd>
          </div>
          <div>
            <dt>Preservação</dt>
            <dd>{mapa ? `${n1((ha('preservacao') / (doc ?? mapa)) * 100)}%` : ''}</dd>
          </div>
        </dl>
        {mapa > 0 && (
          <div className="uso-terra">
            <h4>Uso da terra</h4>
            <Pilha
              partes={[
                ...TIPO_USO.map(([t, nome, cor]) => ({ nome, cor, v: ha(t) })),
                { nome: 'Sem desenho no mapa', cor: 'var(--tinta-3)', v: Math.max(0, -dif) },
              ]}
              fmt={v => `${fino(v)} ha`}
            />
          </div>
        )}
        {doc && Math.abs(dif) / doc > 0.02 && (
          <p className="recado atencao">
            O mapa tem {fino(Math.abs(dif))} ha {dif > 0 ? 'a mais' : 'a menos'} que o documento.{' '}
            {dif > 0 ? 'Confira os contornos antes de usar no custeio.' : 'Pode ser estrada, baixada ou área que ainda não foi desenhada.'}
          </p>
        )}
        <p className="fraco quebra-texto">
          {[f.car ? `CAR ${f.car}` : 'CAR não informado', f.matriculas ? `matrícula ${f.matriculas}` : 'matrícula não informada'].join(
            ', ',
          )}
        </p>
        {pode('documentos') && (
          <Link className="bt claro" to="/documentos">
            <FileText size={16} />
            Ver documentos
          </Link>
        )}
      </div>
    </div>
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
      montar={v => ({ ...v, precoRef: v.precoRef ?? 0 })}
      campos={[
        { k: 'nome', rotulo: 'Nome', meia: true },
        { k: 'cor', rotulo: 'Cor no mapa', tipo: 'cor', meia: true },
        { k: 'kgSaca', rotulo: 'Peso da saca', tipo: 'numero', sufixo: 'kg', meia: true },
        { k: 'umidadePadrao', rotulo: 'Umidade padrão', tipo: 'numero', sufixo: '%', meia: true },
        {
          k: 'precoRef',
          rotulo: 'Preço de referência por saca',
          tipo: 'numero',
          sufixo: 'R$',
          opcional: true,
          dica: 'Atualize com a cotação da sua região.',
        },
      ]}
    />
  )
}

function FormPessoa({ p, fechar }: { p?: Pessoa; fechar(): void }) {
  const { r } = useDados(),
    eu = p?.id === r.usuario.id
  return (
    <Formulario
      acao={p ? 'pessoaEditar' : 'pessoa'}
      titulo={p ? `Editar ${p.nome}` : 'Adicionar pessoa'}
      sub={p?.email}
      botao={p ? 'Salvar' : 'Adicionar pessoa'}
      feito={p ? 'Dados salvos.' : 'Pessoa adicionada. Entregue a senha e peça para trocar no primeiro acesso.'}
      fechar={fechar}
      inicial={p ? { id: p.id, nome: p.nome, papel: p.papel, custoHora: p.custoHora, ativo: p.ativo } : { papel: 'operador' }}
      montar={v => ({ ...v, custoHora: v.custoHora ?? 0, ...(p ? { senha: v.senha || null } : {}) })}
      campos={[
        { k: 'nome', rotulo: 'Nome' },
        ...(p ? [] : [{ k: 'email', rotulo: 'E-mail', tipo: 'email' as const }]),
        ...(eu
          ? []
          : [{ k: 'papel', rotulo: 'Perfil', tipo: 'escolha' as const, opcoes: PAPEIS.map((x): [string, string] => [x, NOMES_PAPEL[x]]) }]),
        {
          k: 'custoHora',
          rotulo: 'Custo por hora',
          tipo: 'numero',
          sufixo: 'R$',
          opcional: true,
          dica: 'Salário e encargos divididos pelas horas do mês. Entra no custo das operações.',
        },
        ...(eu
          ? []
          : [
              {
                k: 'senha',
                rotulo: p ? 'Nova senha' : 'Senha inicial',
                tipo: 'senha' as const,
                opcional: !!p,
                dica: p ? 'Preencha só para trocar. A pessoa sai de todos os aparelhos.' : '10 caracteres ou mais.',
              },
            ]),
        ...(p && !eu
          ? [
              {
                k: 'ativo',
                rotulo: 'Pode entrar no sistema',
                tipo: 'sim' as const,
                dica: 'Sem acesso, o histórico da pessoa continua guardado.',
              },
            ]
          : []),
      ]}
      previa={v => (v.papel && !eu ? <p className="recado">{PAPEL_FAZ[v.papel as Papel]}</p> : null)}
    />
  )
}

function Atividades() {
  const [mostrar, setMostrar] = useState(8),
    { data: l, error } = useQuery({
      queryKey: ['auditoria'],
      queryFn: () => api<{ id: number; acao: string; em: string; usuario: string | null; oque: string | null }[]>('/auditoria'),
      staleTime: 15_000,
    })
  return (
    <Secao titulo="Últimas atividades" sub="Quem fez o quê. O registro guarda também o valor anterior de cada alteração.">
      {l?.length ? (
        <>
          <ul className="lista atividades">
            {l.slice(0, mostrar).map(x => (
              <li key={x.id}>
                <span className="iniciais" aria-hidden>
                  {iniciais(x.usuario ?? '?')}
                </span>
                <span className="cresce">
                  <b>{x.usuario ?? 'Alguém'}</b> {NOMES_ACAO[x.acao] ?? x.acao}
                  {x.oque && <small>{x.oque}</small>}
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
function FormSimples({
  titulo,
  sub,
  botao,
  perigo,
  fechar,
  enviar,
  children,
}: {
  titulo: string
  sub?: string
  botao: string
  perigo?: boolean
  fechar(): void
  enviar(v: Record<string, string>): Promise<void>
  children: React.ReactNode
}) {
  const [erro, setErro] = useState(''),
    [ocupado, setOcupado] = useState(false)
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
      enviar={async v => {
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
  const { r } = useDados(),
    q = useQueryClient()
  return (
    <FormSimples
      titulo="Excluir conta"
      sub="Apaga mapa, safras, estoque, contas, fotos e acessos de toda a equipe. Não dá para desfazer."
      botao="Excluir tudo"
      perigo
      fechar={fechar}
      enviar={async v => {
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
