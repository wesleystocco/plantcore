import { TIPOS_OCORRENCIA } from '../../../shared/nomes.ts'
import { useDados, useIndice } from '../dados.tsx'
import { quando } from '../formato.ts'
import type { Ocorrencia } from '../tipos.ts'
import { Gaveta, Selo, Silhueta } from './base.tsx'
import { Formulario } from './formulario.tsx'

export const nomeOcorrencia = (o: Ocorrencia) => TIPOS_OCORRENCIA[o.tipo as keyof typeof TIPOS_OCORRENCIA] ?? 'Ocorrência'
const GRAVIDADE = ['', 'leve', 'moderada', 'grave']
export const SeloOcorrencia = ({ o }: { o: Ocorrencia }) =>
  o.situacao === 'resolvida' ? (
    <Selo tipo="bom">resolvida</Selo>
  ) : (
    <Selo tipo={o.severidade === 3 ? 'ruim' : o.severidade === 2 ? 'atencao' : ''}>{GRAVIDADE[o.severidade]}</Selo>
  )

export function NovaOcorrencia({
  areaId,
  vista,
  fechar,
}: {
  areaId?: string
  /** O que a pessoa encontrou seguindo o roteiro da fase. */ vista?: { tipo: string; nome: string }
  fechar(): void
}) {
  const ix = useIndice()
  return (
    <Formulario
      acao="ocorrencia"
      titulo="Registrar ocorrência"
      sub={areaId ? `Talhão ${ix.area.get(areaId)?.nome}` : 'O que você encontrou andando na lavoura.'}
      botao="Registrar ocorrência"
      feito="Ocorrência registrada no mapa."
      fechar={fechar}
      inicial={{ areaId: areaId ?? '', severidade: '2', tipo: vista?.tipo ?? 'praga', descricao: vista ? `${vista.nome}: ` : '' }}
      montar={v => ({ ...v, severidade: Number(v.severidade), foto: v.foto || null, em: new Date().toISOString() })}
      campos={[
        { k: 'areaId', rotulo: 'Talhão', tipo: 'escolha', opcoes: ix.talhoes.map(t => [t.id, t.nome]), quando: () => !areaId },
        { k: 'tipo', rotulo: 'O que foi encontrado', tipo: 'escolha', opcoes: Object.entries(TIPOS_OCORRENCIA), meia: true },
        {
          k: 'severidade',
          rotulo: 'Gravidade',
          tipo: 'escolha',
          opcoes: [
            ['1', 'Leve'],
            ['2', 'Moderada'],
            ['3', 'Grave'],
          ],
          meia: true,
        },
        { k: 'descricao', rotulo: 'Descrição', tipo: 'longo', opcional: true, dica: 'Quantidade, estágio e tamanho da área afetada.' },
        { k: 'foto', rotulo: 'Foto', tipo: 'foto', opcional: true },
        { k: 'local', rotulo: 'Local', tipo: 'local', opcional: true },
      ]}
    />
  )
}

export function VerOcorrencia({ o, fechar }: { o: Ocorrencia; fechar(): void }) {
  const { enviar, avisar, pode } = useDados(),
    ix = useIndice(),
    foto = o.fotoLocal ?? (o.fotoId && `/api/fotos/${o.fotoId}`)
  const resolver = async () => {
    try {
      await enviar('resolverOcorrencia', { id: o.id }, 'Ocorrência')
      avisar('Ocorrência resolvida.')
      fechar()
    } catch (e) {
      avisar((e as Error).message)
    }
  }
  return (
    <Gaveta
      foto={foto ? undefined : 'talhao'}
      titulo={nomeOcorrencia(o)}
      sub={`${ix.area.get(o.areaId)?.nome ?? 'Área arquivada'}, ${quando(o.em)}${o.usuario ? `, por ${o.usuario}` : ''}`}
      fechar={fechar}
    >
      <div className="meio pilha-v">
        <div>
          <SeloOcorrencia o={o} />
        </div>
        {o.descricao && <p className="texto">{o.descricao}</p>}
        {foto && (
          <a href={foto} target="_blank" rel="noreferrer" title="Abrir em tamanho real">
            <img src={foto} alt="Foto da ocorrência" className="foto-oc" />
          </a>
        )}
        {o.pendente && <p className="recado">Guardada neste aparelho. Será enviada quando a internet voltar.</p>}
      </div>
      {o.situacao === 'aberta' && !o.pendente && pode('monitorar') && (
        <footer>
          <button className="bt" onClick={resolver}>
            Marcar como resolvida
          </button>
        </footer>
      )}
    </Gaveta>
  )
}

export function LinhaOcorrencia({ o, abrir, semTalhao }: { o: Ocorrencia; abrir(): void; semTalhao?: boolean }) {
  const ix = useIndice(),
    a = ix.area.get(o.areaId)
  return (
    <li>
      {!semTalhao && <Silhueta area={a} cor="var(--tinta-3)" tam={32} />}
      <button className="cresce" onClick={abrir}>
        <b>{nomeOcorrencia(o)}</b>
        <div className="fraco">
          {!semTalhao && `${a?.nome}: `}
          {o.descricao || 'Sem descrição'}
        </div>
      </button>
      <span className="fraco">{quando(o.em)}</span>
      <SeloOcorrencia o={o} />
    </li>
  )
}
