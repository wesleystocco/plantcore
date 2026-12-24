// Formulários de cadastro usados em mais de uma tela.
import { POSSES, TIPOS_AREA } from '../../../shared/esquemas.ts'
import { useDados } from '../dados.tsx'
import type { Area, Retrato } from '../tipos.ts'
import { type Campo, Formulario } from './formulario.tsx'

const ESTADOS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ').map((u): [string, string] => [u, u])

export function FormFazenda({ f, fechar }: { f?: Retrato['fazendas'][number]; fechar(): void }) {
  const { mudarFazenda, r } = useDados()
  return (
    <Formulario
      acao={f ? 'fazendaEditar' : 'fazenda'}
      titulo={f ? `Editar ${f.nome}` : 'Cadastrar fazenda'}
      botao={f ? 'Salvar' : 'Cadastrar fazenda'}
      feito={f ? 'Dados da fazenda salvos.' : 'Fazenda cadastrada. Agora desenhe os talhões.'}
      fechar={fechar}
      inicial={f}
      apos={(x) => !f && r.fazendas.length > 0 && mudarFazenda(x.id)}
      campos={[
        { k: 'nome', rotulo: 'Nome da fazenda' },
        { k: 'municipio', rotulo: 'Município', meia: true },
        { k: 'uf', rotulo: 'Estado', tipo: 'escolha', opcoes: ESTADOS, meia: true },
        { k: 'areaDocumentoHa', rotulo: 'Área total no documento', tipo: 'numero', sufixo: 'ha', opcional: true, dica: 'Serve para comparar com a área medida no mapa.' },
        { k: 'car', rotulo: 'Número do CAR', opcional: true },
        { k: 'matriculas', rotulo: 'Matrículas do imóvel', opcional: true },
      ]}
    />
  )
}

export const CAMPOS_AREA: Campo[] = [
  { k: 'nome', rotulo: 'Nome', dica: 'Use o nome que a equipe conhece.' },
  { k: 'tipo', rotulo: 'Tipo', tipo: 'escolha', opcoes: Object.entries(TIPOS_AREA), meia: true },
  { k: 'posse', rotulo: 'Posse', tipo: 'escolha', opcoes: Object.entries(POSSES), meia: true },
]
export function FormArea({ a, fechar }: { a: Area; fechar(): void }) {
  return (
    <Formulario
      acao="areaEditar"
      titulo={`Editar ${a.nome}`}
      botao="Salvar"
      feito="Dados salvos."
      fechar={fechar}
      inicial={{ id: a.id, nome: a.nome, tipo: a.tipo, posse: a.posse }}
      campos={CAMPOS_AREA}
      perigo={{ acao: 'areaArquivar', rotulo: 'Arquivar área', confirmar: 'Tocar de novo para arquivar', feito: `${a.nome} foi arquivada. O histórico continua guardado.` }}
    />
  )
}

export function FormSafra({ s, fechar }: { s?: Retrato['safras'][number]; fechar(): void }) {
  const { mudarSafra } = useDados(), hoje = new Date(), ano = hoje.getFullYear() - (hoje.getMonth() < 4 ? 1 : 0)
  return (
    <Formulario
      acao={s ? 'safraEditar' : 'safra'}
      titulo={s ? `Editar safra ${s.nome}` : 'Criar safra'}
      sub={s ? undefined : 'O ano agrícola agrupa cultivos, custos e colheita.'}
      botao={s ? 'Salvar' : 'Criar safra'}
      feito={s ? 'Safra salva.' : 'Safra criada.'}
      fechar={fechar}
      apos={(x) => !s && x?.id && mudarSafra(x.id)}
      inicial={s ?? { nome: `${ano}/${String(ano + 1).slice(2)}`, inicio: `${ano}-05-01`, fim: `${ano + 1}-04-30` }}
      campos={[
        { k: 'nome', rotulo: 'Nome' },
        { k: 'inicio', rotulo: 'Início', tipo: 'data', meia: true },
        { k: 'fim', rotulo: 'Fim', tipo: 'data', meia: true },
      ]}
      perigo={s && { acao: 'safraExcluir', rotulo: 'Excluir safra', confirmar: 'Tocar de novo para excluir', feito: 'Safra excluída.' }}
    />
  )
}
