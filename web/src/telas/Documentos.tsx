// Papéis da propriedade em um lugar só: o que não pode faltar, o que está para vencer e o arquivo de cada um.
import {
  BadgeCheck,
  Download,
  Droplets,
  ExternalLink,
  FileText,
  FilePlus2,
  FlaskConical,
  Handshake,
  Landmark,
  Leaf,
  type LucideIcon,
  MapPinned,
  Plus,
  Receipt,
  ScrollText,
  ShieldCheck,
  Sprout,
} from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { TIPOS_DOCUMENTO } from '../../../shared/nomes.ts'
import { diasEntre } from '../../../shared/regras.ts'
import { Faixa, Gaveta, Opcoes, Secao, Selo, useAbrirPorLink, Vazio } from '../comp/base.tsx'
import { Formulario } from '../comp/formulario.tsx'
import { useDados, useIndice } from '../dados.tsx'
import { dataAno, n0, n1, plural, quando, reais } from '../formato.ts'
import type { Documento } from '../tipos.ts'

type Tipo = keyof typeof TIPOS_DOCUMENTO
const ICONES: Record<Tipo, LucideIcon> = {
  car: Leaf,
  matricula: ScrollText,
  ccir: Landmark,
  itr: Receipt,
  georreferenciamento: MapPinned,
  arrendamento: Handshake,
  licenca: BadgeCheck,
  outorga: Droplets,
  receituario: Sprout,
  laudo: FlaskConical,
  seguro: ShieldCheck,
  contrato: Handshake,
  nota: Receipt,
  outro: FileText,
}
export const iconeDocumento = (t: string) => ICONES[t as Tipo] ?? FileText
const GRUPOS = [
  ['todos', 'Todos', null],
  ['terra', 'Terra e água', ['car', 'matricula', 'ccir', 'itr', 'georreferenciamento', 'arrendamento', 'licenca', 'outorga']],
  ['lavoura', 'Lavoura', ['receituario', 'laudo', 'seguro']],
  ['comercial', 'Comercial e outros', ['contrato', 'nota', 'outro']],
] as const
/** O que banco, cartório e fiscalização costumam pedir primeiro. */
const ESSENCIAIS: [Tipo, string][] = [
  ['car', 'Cadastro Ambiental Rural, pedido em crédito e licença.'],
  ['matricula', 'Registro do cartório que mostra quem é dono da terra.'],
  ['ccir', 'Certificado do Incra, emitido todo ano.'],
  ['itr', 'Imposto da terra, com declaração todo ano.'],
]
export const DIAS_AVISO = 60

/** Situação do vencimento, sempre escrita por extenso. */
export function SeloValidade({ v }: { v: string | null }) {
  const ix = useIndice()
  if (!v) return <Selo>sem vencimento</Selo>
  const d = diasEntre(ix.hoje, v)
  return d < 0 ? (
    <Selo tipo="ruim">venceu {dataAno(v)}</Selo>
  ) : d <= DIAS_AVISO ? (
    <Selo tipo="atencao">vence {quando(v)}</Selo>
  ) : (
    <Selo tipo="bom">vale até {dataAno(v)}</Selo>
  )
}

export default function Documentos() {
  const { r, tudo, fazenda, pode } = useDados(),
    ix = useIndice()
  const [abrir, setAbrir] = useState<{ novo: Tipo | '' } | null>(null),
    [ver, setVer] = useState<string | null>(null),
    [editar, setEditar] = useState<Documento | null>(null),
    [grupo, setGrupo] = useState<string>('todos'),
    [busca, setBusca] = useState('')
  useAbrirPorLink('d', setVer)
  // Com uma fazenda escolhida, mostra os papéis dela e os da empresa toda.
  const docs = r.documentos.filter(d => !fazenda || !d.fazendaId || d.fazendaId === fazenda.id)
  const vencidos = docs.filter(d => d.validade && d.validade < ix.hoje),
    vencendo = docs.filter(d => d.validade && d.validade >= ix.hoje && diasEntre(ix.hoje, d.validade) <= DIAS_AVISO)
  const tipos = GRUPOS.find(([g]) => g === grupo)?.[2] as readonly string[] | null | undefined,
    alvo = busca.trim().toLowerCase()
  const lista = docs.filter(
    d =>
      (!tipos || tipos.includes(d.tipo)) &&
      (!alvo ||
        `${d.nome} ${d.numero ?? ''} ${TIPOS_DOCUMENTO[d.tipo as Tipo] ?? ''} ${ix.area.get(d.areaId ?? '')?.nome ?? ''}`
          .toLowerCase()
          .includes(alvo)),
  )
  const essenciais: [Tipo, string][] = [
    ...ESSENCIAIS,
    ...(r.areas.some(a => a.posse !== 'propria')
      ? [['arrendamento', 'Contrato das áreas que são de outra pessoa.'] as [Tipo, string]]
      : []),
    ...(r.areas.some(a => a.tipo === 'agua') ? [['outorga', 'Autorização para usar a água do açude ou do rio.'] as [Tipo, string]] : []),
  ]
  /** O documento mais atual de cada tipo é o que vale. */
  const atual = (t: Tipo) => docs.filter(d => d.tipo === t).sort((a, b) => (b.validade ?? '9999').localeCompare(a.validade ?? '9999'))[0]
  const guardados = essenciais.filter(([t]) => atual(t)).length,
    escolhido = tudo.documentos.find(d => d.id === ver)
  const proximos = docs
    .filter(d => d.validade)
    .sort((a, b) => a.validade!.localeCompare(b.validade!))
    .slice(0, 6)

  return (
    <>
      <Faixa
        foto="documentos"
        titulo="Documentos"
        sub="Matrícula, CAR, contratos e receituários guardados com segurança e com aviso antes de vencer."
        numeros={[
          [`${guardados} de ${essenciais.length}`, 'essenciais guardados'],
          [n0(docs.length), docs.length === 1 ? 'documento' : 'documentos'],
          [n0(vencendo.length), vencendo.length === 1 ? `vence em ${DIAS_AVISO} dias` : `vencem em ${DIAS_AVISO} dias`],
          [n0(vencidos.length), vencidos.length === 1 ? 'vencido' : 'vencidos'],
        ]}
      />
      <div className="conteudo">
        <div className="essenciais">
          {essenciais.map(([t, texto]) => {
            const d = atual(t),
              Icone = ICONES[t],
              dias = d?.validade ? diasEntre(ix.hoje, d.validade) : null
            const estado = !d || (dias !== null && dias < 0) ? 'ruim' : dias !== null && dias <= DIAS_AVISO ? 'atencao' : 'bom'
            return (
              <button
                key={t}
                className="cartao essencial"
                data-brilho={estado === 'bom' ? 'verde' : estado === 'atencao' ? 'dourado' : 'vermelho'}
                onClick={() => (d ? setVer(d.id) : setAbrir({ novo: t }))}
              >
                <Icone size={26} strokeWidth={1.4} aria-hidden />
                <b>{TIPOS_DOCUMENTO[t]}</b>
                <small>{texto}</small>
                {d ? <SeloValidade v={d.validade} /> : <Selo tipo="ruim">falta guardar</Selo>}
              </button>
            )
          })}
        </div>

        <div className="barra">
          <Opcoes rotulo="Assunto" valor={grupo} mudar={setGrupo} itens={GRUPOS.map(([g, n]) => [g, n] as [string, string])} />
          <div className="linha quebra">
            <input
              className="filtro"
              type="search"
              placeholder="Buscar"
              aria-label="Buscar documento"
              value={busca}
              onChange={e => setBusca(e.target.value)}
            />
            {pode('documentos') && (
              <button className="bt" onClick={() => setAbrir({ novo: '' })}>
                <FilePlus2 size={17} />
                Guardar documento
              </button>
            )}
          </div>
        </div>

        <div className="duas">
          <Secao
            titulo={GRUPOS.find(([g]) => g === grupo)![1] === 'Todos' ? 'Arquivo' : GRUPOS.find(([g]) => g === grupo)![1]}
            sub={plural(lista.length, 'documento', 'documentos')}
          >
            {lista.length ? (
              <ul className="docs">
                {lista.map(d => (
                  <li key={d.id}>
                    <button onClick={() => setVer(d.id)}>
                      <Miniatura d={d} />
                      <span className="docs-texto">
                        <b>{d.nome}</b>
                        <small>{[TIPOS_DOCUMENTO[d.tipo as Tipo], ix.area.get(d.areaId ?? '')?.nome].filter(Boolean).join(', ')}</small>
                        <SeloValidade v={d.validade} />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <Vazio
                foto={docs.length ? undefined : 'safras'}
                titulo={docs.length ? 'Nenhum documento aqui' : 'Nenhum documento guardado'}
                acao={
                  <button className="bt" onClick={() => setAbrir({ novo: '' })}>
                    <Plus size={16} />
                    Guardar documento
                  </button>
                }
              >
                {docs.length
                  ? 'Confira a busca ou escolha outro assunto.'
                  : 'Tire uma foto ou envie o PDF. O sistema avisa antes de vencer.'}
              </Vazio>
            )}
          </Secao>
          <div>
            <Secao titulo="Vencimentos" sub="Do mais próximo para o mais distante.">
              {proximos.length ? (
                <ul className="lista vencem">
                  {proximos.map(d => {
                    const Icone = iconeDocumento(d.tipo)
                    return (
                      <li key={d.id}>
                        <span className="bolinha">
                          <Icone size={18} strokeWidth={1.7} />
                        </span>
                        <div className="cresce">
                          <button onClick={() => setVer(d.id)}>
                            <b>{d.nome}</b>
                          </button>
                          <small>{TIPOS_DOCUMENTO[d.tipo as Tipo]}</small>
                        </div>
                        <SeloValidade v={d.validade} />
                      </li>
                    )
                  })}
                </ul>
              ) : (
                <Vazio titulo="Nada com vencimento">Informe a validade ao guardar um documento para receber o aviso.</Vazio>
              )}
            </Secao>
            {r.notas.length > 0 && (
              <Secao titulo="Notas de compra lançadas" sub="Entraram no estoque pela leitura do XML.">
                <ul className="lista">
                  {r.notas.slice(0, 6).map(n => (
                    <li key={n.id}>
                      <span className="bolinha">
                        <Receipt size={18} strokeWidth={1.7} />
                      </span>
                      <div className="cresce">
                        <b>Nota {n.numero}</b>
                        <small>
                          {n.fornecedor}, {dataAno(n.emitida)}
                        </small>
                      </div>
                      <b>{reais(n.valor)}</b>
                    </li>
                  ))}
                </ul>
              </Secao>
            )}
          </div>
        </div>
      </div>
      {abrir && <FormDocumento tipo={abrir.novo} fechar={() => setAbrir(null)} />}
      {editar && <FormDocumento d={editar} fechar={() => setEditar(null)} />}
      {escolhido && !editar && (
        <VerDocumento
          d={escolhido}
          fechar={() => setVer(null)}
          editar={() => {
            setVer(null)
            setEditar(escolhido)
          }}
        />
      )}
    </>
  )
}

/** A própria foto quando o documento é uma imagem; para PDF, uma folha com o símbolo do tipo. */
function Miniatura({ d }: { d: Documento }) {
  const Icone = iconeDocumento(d.tipo)
  return d.arquivoTipo?.startsWith('image/') ? (
    <span className="doc-mini">
      <img src={`/api/arquivos/${d.arquivoId}`} alt="" loading="lazy" decoding="async" />
    </span>
  ) : (
    <span className="doc-mini doc-papel" data-sem={!d.arquivoId || undefined}>
      <Icone size={26} strokeWidth={1.3} aria-hidden />
      <em>{d.arquivoId ? 'PDF' : 'sem arquivo'}</em>
    </span>
  )
}

export function VerDocumento({ d, fechar, editar }: { d: Documento; fechar(): void; editar?(): void }) {
  const ix = useIndice(),
    { r, pode } = useDados(),
    url = d.arquivoId && `/api/arquivos/${d.arquivoId}`,
    area = ix.area.get(d.areaId ?? ''),
    fazenda = r.fazendas.find(f => f.id === d.fazendaId)
  return (
    <Gaveta titulo={d.nome} sub={TIPOS_DOCUMENTO[d.tipo as Tipo]} fechar={fechar}>
      <div className="meio pilha-v">
        {url ? (
          d.arquivoTipo?.startsWith('image/') ? (
            <img className="doc-previa" src={url} alt={d.nome} />
          ) : (
            <iframe className="doc-previa" src={`${url}#toolbar=0&view=FitH`} title={d.nome} />
          )
        ) : (
          <p className="recado atencao">Este registro está sem arquivo. Edite para anexar o PDF ou a foto.</p>
        )}
        <dl className="pares">
          <div>
            <dt>Validade</dt>
            <dd>
              <SeloValidade v={d.validade} />
            </dd>
          </div>
          {d.numero && (
            <div>
              <dt>Número</dt>
              <dd className="quebra-texto">{d.numero}</dd>
            </div>
          )}
          {(area || fazenda) && (
            <div>
              <dt>{area ? 'Talhão' : 'Fazenda'}</dt>
              <dd>{area ? <Link to={`/talhao/${area.id}`}>{area.nome}</Link> : fazenda!.nome}</dd>
            </div>
          )}
          <div>
            <dt>Guardado</dt>
            <dd>
              {quando(d.em)}
              {d.usuario && `, ${d.usuario}`}
            </dd>
          </div>
          {d.arquivoTamanho && (
            <div>
              <dt>Arquivo</dt>
              <dd>
                {d.arquivoTipo === 'application/pdf' ? 'PDF' : 'Foto'},{' '}
                {d.arquivoTamanho > 1e6 ? `${n1(d.arquivoTamanho / 1e6)} MB` : `${n0(Math.max(1, d.arquivoTamanho / 1000))} KB`}
              </dd>
            </div>
          )}
        </dl>
        {d.obs && <p className="texto">{d.obs}</p>}
        {url && (
          <div className="linha quebra">
            <a className="bt claro" href={url} target="_blank" rel="noreferrer">
              <ExternalLink size={16} />
              Abrir em tela cheia
            </a>
            <a className="bt claro" href={`${url}?baixar=1`} download={d.arquivoNome ?? undefined}>
              <Download size={16} />
              Baixar
            </a>
          </div>
        )}
      </div>
      <footer>
        {editar && pode('documentos') && (
          <button className="bt" onClick={editar}>
            Editar documento
          </button>
        )}
        <button className="bt claro" onClick={fechar}>
          Fechar
        </button>
      </footer>
    </Gaveta>
  )
}

export function FormDocumento({ d, tipo = '', areaId, fechar }: { d?: Documento; tipo?: Tipo | ''; areaId?: string; fechar(): void }) {
  const { r } = useDados(),
    ix = useIndice(),
    nomeTipo = tipo && !['outro', 'nota', 'contrato', 'laudo', 'receituario'].includes(tipo) ? TIPOS_DOCUMENTO[tipo] : ''
  return (
    <Formulario
      acao={d ? 'documentoEditar' : 'documento'}
      titulo={d ? 'Editar documento' : 'Guardar documento'}
      botao={d ? 'Salvar' : 'Guardar documento'}
      feito={d ? 'Documento salvo.' : 'Documento guardado.'}
      fechar={fechar}
      inicial={
        d ?? {
          tipo,
          nome: nomeTipo,
          areaId: areaId ?? '',
          fazendaId: areaId ? ix.area.get(areaId)?.fazendaId : r.fazendas.length === 1 ? r.fazendas[0].id : '',
        }
      }
      campos={[
        { k: 'arquivo', rotulo: d?.arquivoId ? 'Trocar arquivo' : 'Arquivo', tipo: 'arquivo', opcional: true },
        { k: 'tipo', rotulo: 'Tipo', tipo: 'escolha', opcoes: Object.entries(TIPOS_DOCUMENTO) },
        { k: 'nome', rotulo: 'Nome para achar depois', dica: 'Exemplo: Matrícula da área da várzea.' },
        { k: 'numero', rotulo: 'Número', meia: true, opcional: true },
        { k: 'validade', rotulo: 'Vence em', tipo: 'data', meia: true, opcional: true, dica: `O aviso aparece ${DIAS_AVISO} dias antes.` },
        ...(r.fazendas.length > 1
          ? [
              {
                k: 'fazendaId',
                rotulo: 'Fazenda',
                tipo: 'escolha' as const,
                opcional: true,
                opcoes: r.fazendas.map((f): [string, string] => [f.id, f.nome]),
              },
            ]
          : []),
        { k: 'areaId', rotulo: 'Talhão ou área', tipo: 'escolha', opcional: true, opcoes: r.areas.map(a => [a.id, a.nome]) },
        { k: 'obs', rotulo: 'Observação', tipo: 'longo', opcional: true },
      ]}
      perigo={
        d && {
          acao: 'documentoExcluir',
          rotulo: 'Excluir documento',
          confirmar: 'Tocar de novo para excluir',
          feito: 'Documento excluído.',
        }
      }
    />
  )
}
