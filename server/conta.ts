// Levar e apagar todos os dados de um cliente.
import type { Banco, Db, Linha } from './db/banco.ts'

/** Tabelas de um cliente em ordem de dependência: cada uma só aponta para as anteriores. */
const TABELAS = [
  'usuarios',
  'fazendas',
  'areas',
  'areas_historico',
  'analises_solo',
  'chuvas',
  'ndvi',
  'culturas',
  'safras',
  'cultivos',
  'produtos',
  'lotes',
  'maquinas',
  'manutencoes',
  'abastecimentos',
  'operacoes',
  'operacao_insumos',
  'movimentos',
  'fotos',
  'ocorrencias',
  'silos',
  'contratos',
  'cargas',
  'lancamentos',
  'entregas',
  'notas',
  'arquivos',
  'documentos',
  'auditoria',
  'envios',
]
const FORA = new Set(['envios'])

export async function exportarConta(b: Banco, orgId: string) {
  const [org] = await b.q('select id,nome,criado_em from orgs where id=$1', [orgId])
  const dados: Record<string, Linha[]> = {}
  for (const t of TABELAS) {
    if (FORA.has(t)) continue
    const linhas = await b.q(
      `select *${t === 'fotos' || t === 'arquivos' ? ", encode(dados,'base64') conteudo" : ''} from ${t} where org_id=$1`,
      [orgId],
    )
    dados[t] = linhas.map(({ org_id: _, senha_hash: __, ...l }) => ('conteudo' in l ? { ...l, dados: l.conteudo, conteudo: undefined } : l))
  }
  return { exportadoEm: new Date().toISOString(), empresa: org, ...dados }
}

export async function apagarConta(db: Db, orgId: string) {
  await db.q('delete from sessoes where usuario_id in (select id from usuarios where org_id=$1)', [orgId])
  for (const t of [...TABELAS].reverse()) await db.q(`delete from ${t} where org_id=$1`, [orgId])
  await db.q('delete from orgs where id=$1', [orgId])
}
