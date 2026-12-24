import type { z } from 'zod'
import { type Acao, areaHa, baixarLotes, classificarCarga, FUSO, type Papel, somarDias } from '../shared/regras.ts'
import { E } from '../shared/esquemas.ts'
import type { Db, Linha } from './db/banco.ts'
import { gerarHash } from './senha.ts'

export class Recusa extends Error {
  status: 403 | 404 | 409 | 422
  constructor(m: string, status: 403 | 404 | 409 | 422 = 422) {
    super(m)
    this.status = status
  }
}
export interface Ctx {
  orgId: string
  usuarioId: string
  papel: Papel
}
type D<K extends keyof typeof E> = z.output<(typeof E)[K]>

async function achar(db: Db, tabela: string, c: Ctx, id: string, travar = false): Promise<Linha> {
  const [l] = await db.q(`select * from ${tabela} where org_id=$1 and id=$2 ${travar ? 'for update' : ''}`, [c.orgId, id])
  if (!l) throw new Recusa('Registro não encontrado.', 404)
  return l
}
async function inserir(db: Db, tabela: string, v: Linha): Promise<string> {
  const k = Object.keys(v)
  const [l] = await db.q(
    `insert into ${tabela} (${k.join(',')}) values (${k.map((_, i) => `$${i + 1}`).join(',')}) returning id`,
    Object.values(v),
  )
  return l.id
}
const snake = (k: string) => k.replace(/[A-Z]/g, l => '_' + l.toLowerCase())
/** Altera um cadastro simples. As colunas vêm do esquema validado, nunca de campos extras enviados. O valor anterior vai para a auditoria. */
const editar =
  (tabela: string) =>
  async (db: Db, c: Ctx, { id, ...d }: { id: string } & Linha) => {
    const antes = await achar(db, tabela, c, id, true)
    await db.q(
      `update ${tabela} set ${Object.keys(d)
        .map((k, i) => `${snake(k)}=$${i + 3}`)
        .join(',')} where org_id=$1 and id=$2`,
      [c.orgId, id, ...Object.values(d)],
    )
    return { id, antes }
  }
async function apagar(db: Db, tabela: string, c: Ctx, id: string) {
  try {
    await db.q(`delete from ${tabela} where org_id=$1 and id=$2`, [c.orgId, id])
  } catch (e) {
    if ((e as { code?: string }).code === '23503') throw new Recusa('Este registro já é usado em outro lugar e não pode ser excluído.', 409)
    throw e
  }
}
const excluir =
  (tabela: string) =>
  async (db: Db, c: Ctx, { id }: { id: string }) => {
    const antes = await achar(db, tabela, c, id, true)
    await apagar(db, tabela, c, id)
    return { id, antes }
  }
/** Quilos de uma cultura guardados em um silo: o que entrou pela balança menos o que foi entregue. */
async function saldoSilo(db: Db, c: Ctx, siloId: string, culturaId: string): Promise<number> {
  const [{ kg }] = await db.q(
    `select coalesce((select sum(g.peso_final) from cargas g join cultivos x on x.id=g.cultivo_id where g.org_id=$1 and g.silo_id=$2 and x.cultura_id=$3),0)
      - coalesce((select sum(e.sacas*u.kg_saca) from entregas e join contratos t on t.id=e.contrato_id join culturas u on u.id=t.cultura_id where e.org_id=$1 and e.silo_id=$2 and t.cultura_id=$3),0) kg`,
    [c.orgId, siloId, culturaId],
  )
  return kg
}
/** Dois cultivos não podem ocupar o mesmo talhão ao mesmo tempo. */
async function conferirPeriodo(db: Db, c: Ctx, areaId: string, nomeArea: string, de: string, ate: string, exceto: string | null = null) {
  const [conflito] = await db.q(
    `select k.nome from cultivos x join culturas k on k.id=x.cultura_id where x.org_id=$1 and x.area_id=$2 and x.situacao<>'perdido' and x.id is distinct from $5::uuid
     and coalesce(x.plantio_real,x.plantio_previsto) < $4::date and coalesce(x.colheita_final,x.colheita_prevista) > $3::date limit 1`,
    [c.orgId, areaId, de, ate, exceto],
  )
  if (conflito) throw new Recusa(`O talhão ${nomeArea} já tem ${conflito.nome.toLowerCase()} nesse período.`, 409)
}
/** O cultivo segue os plantios concluídos: data do primeiro, soma das áreas e situação. Sem nenhum, volta a planejado. */
async function atualizarPlantio(db: Db, c: Ctx, cultivoId: string) {
  await db.q(
    `update cultivos k set situacao=case when p.ha is null then 'planejado' when k.situacao='planejado' then 'em_campo' else k.situacao end,
       plantio_real=p.dia, area_ha=least(coalesce(p.ha,a.area_ha),a.area_ha)
     from areas a, (select sum(area_feita_ha) ha, min((concluida_em at time zone '${FUSO}')::date) dia from operacoes where org_id=$1 and cultivo_id=$2 and tipo='plantio' and situacao in ('concluida','validada')) p
     where k.org_id=$1 and k.id=$2 and a.id=k.area_id and k.situacao in ('planejado','em_campo')`,
    [c.orgId, cultivoId],
  )
}
const diesel = async (db: Db, c: Ctx) =>
  (
    await db.q(
      'select coalesce(sum(custo_total)/nullif(sum(litros),0),0) p from (select * from abastecimentos where org_id=$1 order by data desc limit 20) a',
      [c.orgId],
    )
  )[0].p as number

export const acoes = {
  // ── Território ──
  async fazenda(db: Db, c: Ctx, d: D<'fazenda'>) {
    return {
      id: await inserir(db, 'fazendas', {
        org_id: c.orgId,
        nome: d.nome,
        municipio: d.municipio,
        uf: d.uf,
        car: d.car,
        matriculas: d.matriculas,
        area_documento_ha: d.areaDocumentoHa,
      }),
    }
  },
  fazendaEditar: editar('fazendas'),
  async areas(db: Db, c: Ctx, d: D<'areas'>) {
    await achar(db, 'fazendas', c, d.fazendaId)
    const ids: string[] = []
    for (const a of d.areas) {
      const ha = areaHa(a.geometria as GeoJSON.Polygon)
      if (ha < 0.01) throw new Recusa(`O contorno de "${a.nome}" não tem área suficiente.`)
      const id = await inserir(db, 'areas', {
        org_id: c.orgId,
        fazenda_id: d.fazendaId,
        nome: a.nome,
        tipo: a.tipo,
        posse: a.posse,
        geometria: JSON.stringify(a.geometria),
        area_ha: ha,
      })
      await inserir(db, 'areas_historico', {
        org_id: c.orgId,
        area_id: id,
        nome: a.nome,
        geometria: JSON.stringify(a.geometria),
        area_ha: ha,
        usuario_id: c.usuarioId,
      })
      ids.push(id)
    }
    return { ids }
  },
  async areaEditar(db: Db, c: Ctx, d: D<'areaEditar'>) {
    const a = await achar(db, 'areas', c, d.id, true)
    const geo = d.geometria ?? a.geometria,
      ha = d.geometria ? areaHa(d.geometria as GeoJSON.Polygon) : a.area_ha
    if (ha < 0.01) throw new Recusa('O contorno não tem área suficiente.')
    await db.q('update areas set nome=$3,tipo=$4,posse=$5,geometria=$6,area_ha=$7 where org_id=$1 and id=$2', [
      c.orgId,
      d.id,
      d.nome,
      d.tipo,
      d.posse,
      JSON.stringify(geo),
      ha,
    ])
    if (d.geometria)
      await inserir(db, 'areas_historico', {
        org_id: c.orgId,
        area_id: d.id,
        nome: d.nome,
        geometria: JSON.stringify(geo),
        area_ha: ha,
        usuario_id: c.usuarioId,
      })
    return { id: d.id, areaHa: ha, antes: { nome: a.nome, tipo: a.tipo, posse: a.posse, area_ha: a.area_ha } }
  },
  async areaArquivar(db: Db, c: Ctx, d: D<'porId'>) {
    await achar(db, 'areas', c, d.id)
    const [{ n }] = await db.q("select count(*) n from cultivos where org_id=$1 and area_id=$2 and situacao in ('planejado','em_campo')", [
      c.orgId,
      d.id,
    ])
    if (n > 0) throw new Recusa('Este talhão tem cultivo em andamento. Encerre o cultivo antes de arquivar.', 409)
    await db.q('update areas set arquivada=true where org_id=$1 and id=$2', [c.orgId, d.id])
    return { id: d.id }
  },
  async solo(db: Db, c: Ctx, d: D<'solo'>) {
    return {
      id: await inserir(db, 'analises_solo', {
        org_id: c.orgId,
        area_id: d.areaId,
        data: d.data,
        ph: d.ph,
        fosforo: d.fosforo,
        potassio: d.potassio,
        materia_organica: d.materiaOrganica,
        argila: d.argila,
        ctc: d.ctc,
        v_bases: d.vBases,
      }),
    }
  },
  soloExcluir: excluir('analises_solo'),
  async chuva(db: Db, c: Ctx, d: D<'chuva'>) {
    await db.q(
      'insert into chuvas (org_id,fazenda_id,data,mm) values ($1,$2,$3,$4) on conflict (org_id,fazenda_id,data) do update set mm=excluded.mm',
      [c.orgId, d.fazendaId, d.data, d.mm],
    )
    return { ok: true }
  },
  // ── Safra ──
  async safra(db: Db, c: Ctx, d: D<'safra'>) {
    return { id: await inserir(db, 'safras', { org_id: c.orgId, nome: d.nome, inicio: d.inicio, fim: d.fim }) }
  },
  safraEditar: editar('safras'),
  safraExcluir: excluir('safras'),
  async cultura(db: Db, c: Ctx, d: D<'cultura'>) {
    return {
      id: await inserir(db, 'culturas', {
        org_id: c.orgId,
        nome: d.nome,
        cor: d.cor,
        kg_saca: d.kgSaca,
        umidade_padrao: d.umidadePadrao,
        preco_ref: d.precoRef,
      }),
    }
  },
  culturaEditar: editar('culturas'),
  async cultivos(db: Db, c: Ctx, d: D<'cultivos'>) {
    const ids: string[] = [],
      origem = d.copiarDe ? await achar(db, 'cultivos', c, d.copiarDe) : null
    for (const areaId of d.areaIds) {
      const a = await achar(db, 'areas', c, areaId, true)
      if (a.tipo !== 'talhao') throw new Recusa(`"${a.nome}" não é um talhão de cultivo.`)
      await conferirPeriodo(db, c, areaId, a.nome, d.plantioPrevisto, d.colheitaPrevista)
      const id = await inserir(db, 'cultivos', {
        org_id: c.orgId,
        safra_id: d.safraId,
        area_id: areaId,
        cultura_id: d.culturaId,
        variedade: d.variedade,
        area_ha: a.area_ha,
        plantio_previsto: d.plantioPrevisto,
        colheita_prevista: d.colheitaPrevista,
        meta_sc_ha: d.metaScHa,
        orcamento_ha: d.orcamentoHa,
      })
      if (origem) await copiarManejo(db, c, origem, { id, areaId, ha: a.area_ha, plantio: d.plantioPrevisto, colheita: d.colheitaPrevista })
      ids.push(id)
    }
    return { ids }
  },
  async cultivoEditar(db: Db, c: Ctx, d: D<'cultivoEditar'>) {
    const k = await achar(db, 'cultivos', c, d.id, true),
      a = await achar(db, 'areas', c, k.area_id, true)
    if (!['planejado', 'em_campo'].includes(k.situacao)) throw new Recusa('Este cultivo já foi encerrado.', 409)
    if (k.situacao !== 'planejado' && d.culturaId !== k.cultura_id) throw new Recusa('A cultura não pode mudar depois do plantio.', 409)
    await conferirPeriodo(db, c, k.area_id, a.nome, k.plantio_real ?? d.plantioPrevisto, d.colheitaPrevista, d.id)
    await db.q(
      'update cultivos set cultura_id=$3,variedade=$4,plantio_previsto=$5,colheita_prevista=$6,meta_sc_ha=$7,orcamento_ha=$8 where org_id=$1 and id=$2',
      [c.orgId, d.id, d.culturaId, d.variedade, d.plantioPrevisto, d.colheitaPrevista, d.metaScHa, d.orcamentoHa],
    )
    return { id: d.id, antes: k }
  },
  /** Desfaz um planejamento: some o cultivo e as operações que ainda não foram feitas. */
  async cultivoExcluir(db: Db, c: Ctx, d: D<'porId'>) {
    const k = await achar(db, 'cultivos', c, d.id, true)
    if (k.situacao !== 'planejado') throw new Recusa('Só um cultivo que ainda não foi plantado pode ser excluído.', 409)
    const [{ n }] = await db.q(
      "select count(*) n from operacoes where org_id=$1 and cultivo_id=$2 and situacao in ('em_andamento','concluida','validada')",
      [c.orgId, d.id],
    )
    if (n > 0) throw new Recusa('Este cultivo já tem operações feitas. Troque a cultura em vez de excluir.', 409)
    await db.q('delete from operacoes where org_id=$1 and cultivo_id=$2', [c.orgId, d.id])
    await apagar(db, 'cultivos', c, d.id)
    return { id: d.id, antes: k }
  },
  async encerrarCultivo(db: Db, c: Ctx, d: D<'encerrar'>) {
    const k = await achar(db, 'cultivos', c, d.id, true)
    if (k.situacao !== 'em_campo') throw new Recusa('Só é possível encerrar um cultivo que está em campo.', 409)
    if (d.data < (k.plantio_real ?? k.plantio_previsto)) throw new Recusa('O fim da colheita não pode ser antes do plantio.')
    const [{ n }] = await db.q('select count(*) n from cargas where org_id=$1 and cultivo_id=$2', [c.orgId, d.id])
    if (d.perdido && n > 0) throw new Recusa('Este cultivo já tem cargas pesadas. Encerre como colheita.', 409)
    if (!d.perdido && !n) throw new Recusa('Nenhuma carga foi pesada. Registre as cargas ou marque a lavoura como perdida.', 409)
    await db.q('update cultivos set situacao=$4, colheita_final=$3 where org_id=$1 and id=$2', [
      c.orgId,
      d.id,
      d.data,
      d.perdido ? 'perdido' : 'colhido',
    ])
    return { id: d.id }
  },
  // ── Operações ──
  async operacao(db: Db, c: Ctx, d: D<'operacao'>) {
    const ids: string[] = []
    for (const areaId of d.areaIds) {
      const a = await achar(db, 'areas', c, areaId)
      const [k] = await db.q(
        `select id from cultivos where org_id=$1 and area_id=$2 and safra_id=$3 and situacao in ('planejado','em_campo')
         order by abs(coalesce(plantio_real,plantio_previsto) - $4::date) limit 1`,
        [c.orgId, areaId, d.safraId, d.dataPrevista],
      )
      const id = await inserir(db, 'operacoes', {
        org_id: c.orgId,
        area_id: areaId,
        cultivo_id: k?.id ?? null,
        tipo: d.tipo,
        titulo: d.titulo,
        data_prevista: d.dataPrevista,
        prioridade: d.prioridade,
        area_prevista_ha: a.area_ha,
        maquina_id: d.maquinaId,
        operador_id: d.operadorId,
        obs: d.obs,
      })
      for (const i of d.insumos)
        await inserir(db, 'operacao_insumos', { org_id: c.orgId, operacao_id: id, produto_id: i.produtoId, dose_ha: i.doseHa })
      ids.push(id)
    }
    return { ids }
  },
  async operacaoEditar(db: Db, c: Ctx, d: D<'operacaoEditar'>) {
    const o = await achar(db, 'operacoes', c, d.id, true)
    if (o.situacao !== 'planejada') throw new Recusa('Só operações que ainda não começaram podem ser alteradas.', 409)
    await db.q(
      'update operacoes set titulo=$3,data_prevista=$4,prioridade=$5,maquina_id=$6,operador_id=$7,obs=$8 where org_id=$1 and id=$2',
      [c.orgId, d.id, d.titulo, d.dataPrevista, d.prioridade, d.maquinaId, d.operadorId, d.obs],
    )
    await db.q('delete from operacao_insumos where org_id=$1 and operacao_id=$2', [c.orgId, d.id])
    for (const i of d.insumos)
      await inserir(db, 'operacao_insumos', { org_id: c.orgId, operacao_id: d.id, produto_id: i.produtoId, dose_ha: i.doseHa })
    return { id: d.id }
  },
  async iniciarOperacao(db: Db, c: Ctx, d: D<'iniciar'>) {
    const o = await achar(db, 'operacoes', c, d.id, true)
    conferirOperador(c, o)
    if (o.situacao !== 'planejada') throw new Recusa('Esta operação já foi iniciada ou cancelada.', 409)
    await db.q(
      "update operacoes set situacao='em_andamento', iniciada_em=$3, operador_id=coalesce(operador_id,$4) where org_id=$1 and id=$2",
      [c.orgId, d.id, d.em, c.papel === 'operador' ? c.usuarioId : null],
    )
    return { id: d.id }
  },
  /** Concluir baixa o estoque, soma horas à máquina, calcula o custo e atualiza o talhão, tudo na mesma transação. */
  async concluirOperacao(db: Db, c: Ctx, d: D<'concluir'>) {
    const o = await achar(db, 'operacoes', c, d.id, true)
    conferirOperador(c, o)
    // Um dia de folga cobre relógio errado e fuso do aparelho.
    if (Date.parse(d.em) > Date.now() + 86_400_000) throw new Recusa('A data de conclusão não pode ser no futuro.')
    if (!['planejada', 'em_andamento'].includes(o.situacao)) throw new Recusa('Esta operação já foi concluída ou cancelada.', 409)
    if (d.areaFeitaHa > o.area_prevista_ha * 1.1) throw new Recusa(`A área feita passa dos ${o.area_prevista_ha} ha do talhão.`)
    const planejados = new Set(
      (await db.q('select produto_id from operacao_insumos where org_id=$1 and operacao_id=$2', [c.orgId, d.id])).map(l => l.produto_id),
    )
    let custoInsumos = 0
    const semSaldo: string[] = []
    for (const i of [...d.insumos].sort((a, b) => a.produtoId.localeCompare(b.produtoId))) {
      if (!i.quantidade) {
        await db.q('update operacao_insumos set quantidade_usada=0, custo=0 where org_id=$1 and operacao_id=$2 and produto_id=$3', [
          c.orgId,
          d.id,
          i.produtoId,
        ])
        continue
      }
      const p = await achar(db, 'produtos', c, i.produtoId, true)
      const lotes = await db.q(
        `select l.id, l.validade, l.custo_unit "custoUnit", coalesce(sum(m.quantidade),0) saldo from lotes l left join movimentos m on m.lote_id=l.id
         where l.org_id=$1 and l.produto_id=$2 group by l.id
         order by l.validade nulls last, min(m.em) filter (where m.motivo='entrada') nulls last, l.codigo`,
        [c.orgId, i.produtoId],
      )
      let custo = 0
      for (const b of baixarLotes(lotes as any, i.quantidade)) {
        custo += b.quantidade * b.custoUnit
        if (!b.loteId) semSaldo.push(p.nome)
        await inserir(db, 'movimentos', {
          org_id: c.orgId,
          produto_id: i.produtoId,
          lote_id: b.loteId,
          quantidade: -b.quantidade,
          custo_unit: b.custoUnit,
          motivo: 'aplicacao',
          operacao_id: d.id,
          usuario_id: c.usuarioId,
          em: d.em,
        })
      }
      if (planejados.has(i.produtoId))
        await db.q('update operacao_insumos set quantidade_usada=$4, custo=$5 where org_id=$1 and operacao_id=$2 and produto_id=$3', [
          c.orgId,
          d.id,
          i.produtoId,
          i.quantidade,
          custo.toFixed(2),
        ])
      else
        await inserir(db, 'operacao_insumos', {
          org_id: c.orgId,
          operacao_id: d.id,
          produto_id: i.produtoId,
          dose_ha: i.quantidade / d.areaFeitaHa,
          quantidade_usada: i.quantidade,
          custo: custo.toFixed(2),
        })
      custoInsumos += custo
    }
    let custoMaquina = 0
    if (o.maquina_id) {
      const m = await achar(db, 'maquinas', c, o.maquina_id, true)
      custoMaquina = d.horas * m.custo_hora
      await db.q('update maquinas set horimetro=horimetro+$3 where org_id=$1 and id=$2', [c.orgId, o.maquina_id, d.horas])
    }
    const operadorId = o.operador_id ?? c.usuarioId
    const custoHora = (await achar(db, 'usuarios', c, operadorId)).custo_hora
    await db.q(
      `update operacoes set situacao='concluida', iniciada_em=coalesce(iniciada_em,$3), concluida_em=$3, area_feita_ha=$4, horas=$5, combustivel_l=$6, operador_id=$7,
       custo_insumos=$8, custo_maquina=$9, custo_combustivel=$10, custo_mao_obra=$11, obs=$12 where org_id=$1 and id=$2`,
      [
        c.orgId,
        d.id,
        d.em,
        d.areaFeitaHa,
        d.horas,
        d.combustivelL,
        operadorId,
        custoInsumos.toFixed(2),
        custoMaquina.toFixed(2),
        (d.combustivelL * (await diesel(db, c))).toFixed(2),
        (d.horas * custoHora).toFixed(2),
        d.obs || o.obs,
      ],
    )
    if (o.tipo === 'plantio' && o.cultivo_id) await atualizarPlantio(db, c, o.cultivo_id)
    return { id: d.id, semSaldo: [...new Set(semSaldo)] }
  },
  /** Corrige uma conclusão errada: devolve o estoque e as horas da máquina e zera os custos. */
  async reabrirOperacao(db: Db, c: Ctx, d: D<'porId'>) {
    const o = await achar(db, 'operacoes', c, d.id, true)
    if (o.situacao !== 'concluida') throw new Recusa('Só uma operação concluída e ainda não validada pode ser reaberta.', 409)
    if (o.tipo === 'plantio' && o.cultivo_id) {
      const [{ n }] = await db.q('select count(*) n from cargas where org_id=$1 and cultivo_id=$2', [c.orgId, o.cultivo_id])
      if (n > 0) throw new Recusa('Já há colheita registrada para este plantio.', 409)
    }
    await db.q('delete from movimentos where org_id=$1 and operacao_id=$2', [c.orgId, d.id])
    await db.q('update operacao_insumos set quantidade_usada=null, custo=null where org_id=$1 and operacao_id=$2', [c.orgId, d.id])
    if (o.maquina_id)
      await db.q('update maquinas set horimetro=greatest(0,horimetro-$3) where org_id=$1 and id=$2', [c.orgId, o.maquina_id, o.horas])
    await db.q(
      `update operacoes set situacao='em_andamento', concluida_em=null, area_feita_ha=null, horas=null, combustivel_l=null,
       custo_insumos=0, custo_maquina=0, custo_combustivel=0, custo_mao_obra=0 where org_id=$1 and id=$2`,
      [c.orgId, d.id],
    )
    if (o.tipo === 'plantio' && o.cultivo_id) await atualizarPlantio(db, c, o.cultivo_id)
    return { id: d.id, antes: o }
  },
  async validarOperacao(db: Db, c: Ctx, d: D<'porId'>) {
    const r = await db.q(
      "update operacoes set situacao='validada', validada_por=$3 where org_id=$1 and id=$2 and situacao='concluida' returning id",
      [c.orgId, d.id, c.usuarioId],
    )
    if (!r.length) throw new Recusa('Só operações concluídas podem ser validadas.', 409)
    return { id: d.id }
  },
  async cancelarOperacao(db: Db, c: Ctx, d: D<'porId'>) {
    const r = await db.q(
      "update operacoes set situacao='cancelada' where org_id=$1 and id=$2 and situacao in ('planejada','em_andamento') returning id",
      [c.orgId, d.id],
    )
    if (!r.length) throw new Recusa('Operações concluídas não podem ser canceladas.', 409)
    return { id: d.id }
  },
  // ── Estoque de insumos ──
  async produto(db: Db, c: Ctx, d: D<'produto'>) {
    return {
      id: await inserir(db, 'produtos', {
        org_id: c.orgId,
        nome: d.nome,
        categoria: d.categoria,
        unidade: d.unidade,
        principio_ativo: d.principioAtivo,
        estoque_minimo: d.estoqueMinimo,
        carencia_dias: d.carenciaDias,
      }),
    }
  },
  produtoEditar: editar('produtos'),
  produtoExcluir: excluir('produtos'),
  async entrada(db: Db, c: Ctx, d: D<'entrada'>, em?: string) {
    const p = await achar(db, 'produtos', c, d.produtoId, true)
    const loteId = await inserir(db, 'lotes', {
      org_id: c.orgId,
      produto_id: d.produtoId,
      codigo: d.codigo,
      validade: d.validade,
      local: d.local,
      fornecedor: d.fornecedor,
      nota: d.nota,
      custo_unit: d.custoUnit,
    })
    await inserir(db, 'movimentos', {
      org_id: c.orgId,
      produto_id: d.produtoId,
      lote_id: loteId,
      quantidade: d.quantidade,
      custo_unit: d.custoUnit,
      motivo: 'entrada',
      usuario_id: c.usuarioId,
      em: em ?? new Date().toISOString(),
    })
    const valor = d.quantidade * d.custoUnit
    if (d.pagarEm && valor > 0)
      await inserir(db, 'lancamentos', {
        org_id: c.orgId,
        tipo: 'pagar',
        categoria: 'Insumos',
        descricao: `${p.nome}${d.fornecedor ? `, ${d.fornecedor}` : ''}`,
        valor: valor.toFixed(2),
        vencimento: d.pagarEm,
      })
    return { loteId }
  },
  /** Nota de compra inteira: cria os produtos que faltam, dá entrada em cada lote e lança as parcelas a pagar. */
  async nota(db: Db, c: Ctx, d: D<'nota'>) {
    const [ja] = d.chave ? await db.q('select 1 from notas where org_id=$1 and chave=$2', [c.orgId, d.chave]) : []
    if (ja) throw new Recusa(`A nota ${d.numero} já foi lançada. O estoque não mudou.`, 409)
    const id = await inserir(db, 'notas', {
      org_id: c.orgId,
      chave: d.chave,
      numero: d.numero,
      fornecedor: d.fornecedor,
      documento: d.documento,
      emitida: d.emitida,
      valor: d.valor.toFixed(2),
      usuario_id: c.usuarioId,
    })
    const novos = new Map<string, string>() // o mesmo produto novo em dois lotes é cadastrado uma vez só
    for (const i of d.itens) {
      const k = i.novo?.nome.toLowerCase() ?? ''
      const produtoId =
        i.produtoId ??
        novos.get(k) ??
        (await acoes.produto(db, c, { ...i.novo!, principioAtivo: null, estoqueMinimo: 0, carenciaDias: null })).id
      if (!i.produtoId) novos.set(k, produtoId)
      await acoes.entrada(db, c, {
        produtoId,
        quantidade: i.quantidade,
        custoUnit: i.custoUnit,
        codigo: i.codigo,
        validade: i.validade,
        local: d.local,
        fornecedor: d.fornecedor,
        nota: d.numero,
        pagarEm: null,
      })
    }
    for (const [n, p] of d.parcelas.entries())
      await inserir(db, 'lancamentos', {
        org_id: c.orgId,
        tipo: 'pagar',
        categoria: 'Insumos',
        descricao: `Nota ${d.numero}, ${d.fornecedor}${d.parcelas.length > 1 ? `, parcela ${n + 1} de ${d.parcelas.length}` : ''}`,
        valor: p.valor.toFixed(2),
        vencimento: p.vencimento,
      })
    return { id, novos: novos.size }
  },
  async ajuste(db: Db, c: Ctx, d: D<'ajuste'>) {
    await achar(db, 'produtos', c, d.produtoId, true)
    if (d.loteId && (await achar(db, 'lotes', c, d.loteId)).produto_id !== d.produtoId) throw new Recusa('Este lote é de outro produto.')
    const [s] = await db.q(
      'select coalesce(sum(quantidade),0) saldo from movimentos where org_id=$1 and produto_id=$2 and lote_id is not distinct from $3::uuid',
      [c.orgId, d.produtoId, d.loteId],
    )
    const dif = d.contado - s.saldo
    if (Math.abs(dif) < 1e-9) throw new Recusa('A contagem é igual ao saldo. Nada para ajustar.')
    return {
      id: await inserir(db, 'movimentos', {
        org_id: c.orgId,
        produto_id: d.produtoId,
        lote_id: d.loteId,
        quantidade: dif,
        motivo: 'ajuste',
        usuario_id: c.usuarioId,
        obs: d.obs,
      }),
    }
  },
  // ── Máquinas ──
  async maquina(db: Db, c: Ctx, d: D<'maquina'>) {
    return {
      id: await inserir(db, 'maquinas', {
        org_id: c.orgId,
        nome: d.nome,
        tipo: d.tipo,
        modelo: d.modelo,
        ano: d.ano,
        horimetro: d.horimetro,
        custo_hora: d.custoHora,
        revisao_intervalo: d.revisaoIntervalo,
        revisao_ultima: d.revisaoUltima,
      }),
    }
  },
  maquinaEditar: editar('maquinas'),
  maquinaExcluir: excluir('maquinas'),
  manutencaoExcluir: excluir('manutencoes'),
  abastecimentoExcluir: excluir('abastecimentos'),
  async manutencao(db: Db, c: Ctx, d: D<'manutencao'>) {
    await achar(db, 'maquinas', c, d.maquinaId, true)
    const id = await inserir(db, 'manutencoes', {
      org_id: c.orgId,
      maquina_id: d.maquinaId,
      tipo: d.tipo,
      data: d.data,
      horimetro: d.horimetro,
      descricao: d.descricao,
      custo: d.custo,
    })
    await db.q(
      `update maquinas set horimetro=greatest(horimetro,$3) ${d.tipo === 'revisao' ? ', revisao_ultima=greatest(revisao_ultima,$3)' : ''} where org_id=$1 and id=$2`,
      [c.orgId, d.maquinaId, d.horimetro],
    )
    return { id }
  },
  async abastecimento(db: Db, c: Ctx, d: D<'abastecimento'>) {
    await achar(db, 'maquinas', c, d.maquinaId, true)
    const id = await inserir(db, 'abastecimentos', {
      org_id: c.orgId,
      maquina_id: d.maquinaId,
      data: d.data,
      litros: d.litros,
      custo_total: d.custoTotal,
      horimetro: d.horimetro,
    })
    await db.q('update maquinas set horimetro=greatest(horimetro,$3) where org_id=$1 and id=$2', [c.orgId, d.maquinaId, d.horimetro])
    return { id }
  },
  // ── Colheita e venda ──
  async silo(db: Db, c: Ctx, d: D<'silo'>) {
    return { id: await inserir(db, 'silos', { org_id: c.orgId, nome: d.nome, capacidade_t: d.capacidadeT }) }
  },
  siloEditar: editar('silos'),
  siloExcluir: excluir('silos'),
  async carga(db: Db, c: Ctx, d: D<'carga'>) {
    const k = await achar(db, 'cultivos', c, d.cultivoId)
    if (k.situacao === 'planejado') throw new Recusa('Este cultivo ainda não foi plantado.', 409)
    if (d.tara >= d.pesoBruto) throw new Recusa('O peso bruto precisa ser maior que a tara.')
    const cult = await achar(db, 'culturas', c, k.cultura_id)
    const p = classificarCarga(d, cult.umidade_padrao)
    const [{ n }] = await db.q('update orgs set proxima_carga=proxima_carga+1 where id=$1 returning proxima_carga-1 n', [c.orgId])
    const id = await inserir(db, 'cargas', {
      org_id: c.orgId,
      numero: n,
      cultivo_id: d.cultivoId,
      silo_id: d.siloId,
      data: d.data,
      placa: d.placa.toUpperCase(),
      motorista: d.motorista,
      peso_bruto: d.pesoBruto,
      tara: d.tara,
      umidade: d.umidade,
      impureza: d.impureza,
      peso_liquido: p.liquido,
      peso_final: p.final,
    })
    return { id, numero: n, ...p }
  },
  async cargaExcluir(db: Db, c: Ctx, d: D<'porId'>) {
    const g = await achar(db, 'cargas', c, d.id, true),
      k = await achar(db, 'cultivos', c, g.cultivo_id)
    await achar(db, 'silos', c, g.silo_id, true)
    if ((await saldoSilo(db, c, g.silo_id, k.cultura_id)) - g.peso_final < -1)
      throw new Recusa('Parte desta carga já foi entregue. Exclua a entrega antes.', 409)
    await apagar(db, 'cargas', c, d.id)
    return { id: d.id, antes: g }
  },
  async contrato(db: Db, c: Ctx, d: D<'contrato'>) {
    return {
      id: await inserir(db, 'contratos', {
        org_id: c.orgId,
        safra_id: d.safraId,
        cultura_id: d.culturaId,
        comprador: d.comprador,
        sacas: d.sacas,
        preco_sc: d.precoSc,
        entrega_ate: d.entregaAte,
      }),
    }
  },
  async contratoEditar(db: Db, c: Ctx, d: D<'contratoEditar'>) {
    const [{ entregue }] = await db.q('select coalesce(sum(sacas),0) entregue from entregas where org_id=$1 and contrato_id=$2', [
      c.orgId,
      d.id,
    ])
    if (d.sacas < entregue - 0.01) throw new Recusa(`Já foram entregues ${Math.round(entregue)} sacas neste contrato.`)
    return editar('contratos')(db, c, d)
  },
  contratoExcluir: excluir('contratos'),
  async entrega(db: Db, c: Ctx, d: D<'entrega'>) {
    const k = await achar(db, 'contratos', c, d.contratoId, true)
    await achar(db, 'silos', c, d.siloId, true)
    const cult = await achar(db, 'culturas', c, k.cultura_id)
    const [{ entregue }] = await db.q('select coalesce(sum(sacas),0) entregue from entregas where org_id=$1 and contrato_id=$2', [
      c.orgId,
      d.contratoId,
    ])
    if (entregue + d.sacas > k.sacas + 0.01) throw new Recusa(`Faltam ${Math.round(k.sacas - entregue)} sacas neste contrato.`)
    const kg = await saldoSilo(db, c, d.siloId, k.cultura_id)
    if (d.sacas * cult.kg_saca > kg + 1)
      throw new Recusa(`Este silo tem ${Math.floor(kg / cult.kg_saca)} sacas de ${cult.nome.toLowerCase()}.`)
    const conta = await inserir(db, 'lancamentos', {
      org_id: c.orgId,
      tipo: 'receber',
      categoria: 'Venda de grãos',
      descricao: `${cult.nome}, ${k.comprador}`,
      valor: (d.sacas * k.preco_sc).toFixed(2),
      vencimento: d.receberEm,
      safra_id: k.safra_id,
    })
    return {
      id: await inserir(db, 'entregas', {
        org_id: c.orgId,
        contrato_id: d.contratoId,
        silo_id: d.siloId,
        data: d.data,
        sacas: d.sacas,
        lancamento_id: conta,
      }),
    }
  },
  async entregaExcluir(db: Db, c: Ctx, d: D<'porId'>) {
    const e = await achar(db, 'entregas', c, d.id, true)
    if (e.lancamento_id && (await achar(db, 'lancamentos', c, e.lancamento_id, true)).pago_em)
      throw new Recusa('O recebimento desta entrega já foi baixado. Desfaça a baixa antes.', 409)
    await apagar(db, 'entregas', c, d.id)
    if (e.lancamento_id) await apagar(db, 'lancamentos', c, e.lancamento_id)
    return { id: d.id, antes: e }
  },
  // ── Financeiro ──
  async lancamento(db: Db, c: Ctx, d: D<'lancamento'>) {
    return {
      id: await inserir(db, 'lancamentos', {
        org_id: c.orgId,
        tipo: d.tipo,
        categoria: d.categoria,
        descricao: d.descricao,
        valor: d.valor,
        vencimento: d.vencimento,
        safra_id: d.safraId,
        cultivo_id: d.cultivoId,
        no_custo: d.tipo === 'pagar' && d.noCusto,
      }),
    }
  },
  async lancamentoEditar(db: Db, c: Ctx, d: D<'lancamentoEditar'>) {
    return editar('lancamentos')(db, c, { ...d, noCusto: d.tipo === 'pagar' && d.noCusto })
  },
  lancamentoExcluir: excluir('lancamentos'),
  /** Com data dá baixa; sem data, desfaz a baixa. */
  async pagarLancamento(db: Db, c: Ctx, d: D<'pagar'>) {
    const l = await achar(db, 'lancamentos', c, d.id, true)
    if (d.em && l.pago_em) throw new Recusa('Este lançamento já foi baixado.', 409)
    await db.q('update lancamentos set pago_em=$3 where org_id=$1 and id=$2', [c.orgId, d.id, d.em])
    return { id: d.id, antes: { pago_em: l.pago_em } }
  },
  // ── Monitoramento ──
  async ocorrencia(db: Db, c: Ctx, d: D<'ocorrencia'>) {
    let fotoId: string | null = null
    if (d.foto) {
      const m = /^data:(image\/(?:webp|jpeg|png));base64,([A-Za-z0-9+/=]+)$/.exec(d.foto)
      if (!m) throw new Recusa('A foto precisa ser JPEG, PNG ou WebP.')
      fotoId = await inserir(db, 'fotos', { org_id: c.orgId, tipo: m[1], dados: Buffer.from(m[2], 'base64') })
    }
    return {
      id: await inserir(db, 'ocorrencias', {
        org_id: c.orgId,
        area_id: d.areaId,
        tipo: d.tipo,
        descricao: d.descricao,
        severidade: d.severidade,
        lng: d.lng,
        lat: d.lat,
        foto_id: fotoId,
        usuario_id: c.usuarioId,
        em: d.em,
      }),
    }
  },
  async resolverOcorrencia(db: Db, c: Ctx, d: D<'porId'>) {
    await achar(db, 'ocorrencias', c, d.id)
    await db.q("update ocorrencias set situacao='resolvida' where org_id=$1 and id=$2", [c.orgId, d.id])
    return { id: d.id }
  },
  // ── Documentos ──
  async documento(db: Db, c: Ctx, d: D<'documento'>) {
    return {
      id: await inserir(db, 'documentos', {
        org_id: c.orgId,
        tipo: d.tipo,
        nome: d.nome,
        numero: d.numero,
        validade: d.validade,
        fazenda_id: d.fazendaId,
        area_id: d.areaId,
        obs: d.obs,
        arquivo_id: d.arquivo && (await guardarArquivo(db, c, d.arquivo)),
        usuario_id: c.usuarioId,
      }),
    }
  },
  async documentoEditar(db: Db, c: Ctx, d: D<'documentoEditar'>) {
    const antes = await achar(db, 'documentos', c, d.id, true),
      novo = d.arquivo ? await guardarArquivo(db, c, d.arquivo) : antes.arquivo_id
    await db.q(
      'update documentos set tipo=$3,nome=$4,numero=$5,validade=$6,fazenda_id=$7,area_id=$8,obs=$9,arquivo_id=$10 where org_id=$1 and id=$2',
      [c.orgId, d.id, d.tipo, d.nome, d.numero, d.validade, d.fazendaId, d.areaId, d.obs, novo],
    )
    if (antes.arquivo_id && antes.arquivo_id !== novo) await apagar(db, 'arquivos', c, antes.arquivo_id)
    return { id: d.id, antes }
  },
  async documentoExcluir(db: Db, c: Ctx, d: D<'porId'>) {
    const antes = await achar(db, 'documentos', c, d.id, true)
    await apagar(db, 'documentos', c, d.id)
    if (antes.arquivo_id) await apagar(db, 'arquivos', c, antes.arquivo_id)
    return { id: d.id, antes }
  },
  // ── Equipe ──
  async pessoaEditar(db: Db, c: Ctx, d: D<'pessoaEditar'>) {
    const u = await achar(db, 'usuarios', c, d.id, true)
    // Ninguém tira o próprio acesso: assim sempre resta um proprietário.
    if (d.id === c.usuarioId && (d.papel !== u.papel || !d.ativo))
      throw new Recusa('Você não pode mudar o próprio perfil nem se desativar.', 409)
    await db.q('update usuarios set nome=$3,papel=$4,custo_hora=$5,ativo=$6 where org_id=$1 and id=$2', [
      c.orgId,
      d.id,
      d.nome,
      d.papel,
      d.custoHora,
      d.ativo,
    ])
    if (d.senha) await db.q('update usuarios set senha_hash=$3 where org_id=$1 and id=$2', [c.orgId, d.id, await gerarHash(d.senha)])
    if (d.id !== c.usuarioId && (!d.ativo || d.senha)) await db.q('delete from sessoes where usuario_id=$1', [d.id])
    return { id: d.id, antes: { nome: u.nome, papel: u.papel, custo_hora: u.custo_hora, ativo: u.ativo } }
  },
  async pessoa(db: Db, c: Ctx, d: D<'pessoa'>) {
    return {
      id: await inserir(db, 'usuarios', {
        org_id: c.orgId,
        nome: d.nome,
        email: d.email.toLowerCase(),
        papel: d.papel,
        custo_hora: d.custoHora,
        senha_hash: await gerarHash(d.senha),
      }),
    }
  },
}
/** Tipos aceitos, reconhecidos pelo conteúdo do arquivo e nunca pelo nome. */
const FORMATOS: [string, (b: Buffer) => boolean][] = [
  ['application/pdf', b => b.subarray(0, 1024).includes('%PDF-')],
  ['image/jpeg', b => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff],
  ['image/png', b => b.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))],
  ['image/webp', b => b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP'],
]
async function guardarArquivo(db: Db, c: Ctx, a: { nome: string; dados: string }): Promise<string> {
  const b = Buffer.from(a.dados.slice(a.dados.indexOf(',') + 1), 'base64'),
    tipo = FORMATOS.find(([, f]) => f(b))?.[0]
  if (!tipo) throw new Recusa('Guarde o documento em PDF, JPEG, PNG ou WebP.')
  if (b.length > 10 * 1024 * 1024) throw new Recusa('O arquivo passa de 10 MB.')
  return inserir(db, 'arquivos', { org_id: c.orgId, nome: a.nome, tipo, tamanho: b.length, dados: b })
}
/** Repete o manejo de um cultivo anterior, mantendo a distância de cada operação até o plantio. */
async function copiarManejo(
  db: Db,
  c: Ctx,
  origem: Linha,
  novo: { id: string; areaId: string; ha: number; plantio: string; colheita: string },
) {
  const ops = await db.q(
    "select *, (data_prevista - $3::date) dias from operacoes where org_id=$1 and cultivo_id=$2 and situacao<>'cancelada' order by data_prevista",
    [c.orgId, origem.id, origem.plantio_previsto],
  )
  for (const o of ops) {
    const id = await inserir(db, 'operacoes', {
      org_id: c.orgId,
      area_id: novo.areaId,
      cultivo_id: novo.id,
      tipo: o.tipo,
      titulo: o.titulo,
      data_prevista: o.tipo === 'colheita' ? novo.colheita : somarDias(novo.plantio, o.dias),
      prioridade: o.prioridade,
      area_prevista_ha: novo.ha,
      maquina_id: o.maquina_id,
      operador_id: o.operador_id,
    })
    await db.q(
      'insert into operacao_insumos (org_id,operacao_id,produto_id,dose_ha) select org_id,$3,produto_id,dose_ha from operacao_insumos where org_id=$1 and operacao_id=$2',
      [c.orgId, o.id, id],
    )
  }
}
function conferirOperador(c: Ctx, o: Linha) {
  if (c.papel === 'operador' && o.operador_id && o.operador_id !== c.usuarioId) throw new Recusa('Esta operação é de outro operador.', 403)
}

export type NomeAcao = keyof typeof acoes
/** Contrato público: cada ação com sua permissão e o esquema que valida a entrada. */
export const CONTRATO: Record<NomeAcao, [Acao | Acao[], z.ZodType]> = {
  fazenda: ['areas', E.fazenda],
  fazendaEditar: ['areas', E.fazendaEditar],
  areas: ['areas', E.areas],
  areaEditar: ['areas', E.areaEditar],
  areaArquivar: ['areas', E.porId],
  solo: ['monitorar', E.solo],
  soloExcluir: ['operar', E.porId],
  chuva: ['monitorar', E.chuva],
  safra: ['planejar', E.safra],
  safraEditar: ['planejar', E.safraEditar],
  safraExcluir: ['planejar', E.porId],
  cultura: ['planejar', E.cultura],
  culturaEditar: [['planejar', 'financeiro'], E.culturaEditar],
  cultivos: ['planejar', E.cultivos],
  cultivoEditar: ['planejar', E.cultivoEditar],
  cultivoExcluir: ['planejar', E.porId],
  encerrarCultivo: [['planejar', 'colheita'], E.encerrar],
  operacao: ['operar', E.operacao],
  operacaoEditar: ['operar', E.operacaoEditar],
  iniciarOperacao: ['executar', E.iniciar],
  concluirOperacao: ['executar', E.concluir],
  validarOperacao: ['operar', E.porId],
  reabrirOperacao: ['operar', E.porId],
  cancelarOperacao: ['operar', E.porId],
  produto: ['estoque', E.produto],
  produtoEditar: ['estoque', E.produtoEditar],
  produtoExcluir: ['estoque', E.porId],
  entrada: ['estoque', E.entrada],
  nota: ['estoque', E.nota],
  ajuste: ['estoque', E.ajuste],
  maquina: ['maquinas', E.maquina],
  maquinaEditar: ['maquinas', E.maquinaEditar],
  maquinaExcluir: ['maquinas', E.porId],
  manutencao: ['maquinas', E.manutencao],
  manutencaoExcluir: ['maquinas', E.porId],
  abastecimentoExcluir: ['maquinas', E.porId],
  abastecimento: [['maquinas', 'executar'], E.abastecimento],
  silo: ['colheita', E.silo],
  siloEditar: ['colheita', E.siloEditar],
  siloExcluir: ['colheita', E.porId],
  carga: ['colheita', E.carga],
  cargaExcluir: ['colheita', E.porId],
  contrato: ['financeiro', E.contrato],
  contratoEditar: ['financeiro', E.contratoEditar],
  contratoExcluir: ['financeiro', E.porId],
  entrega: ['financeiro', E.entrega],
  entregaExcluir: ['financeiro', E.porId],
  lancamento: ['financeiro', E.lancamento],
  lancamentoEditar: ['financeiro', E.lancamentoEditar],
  lancamentoExcluir: ['financeiro', E.porId],
  pagarLancamento: ['financeiro', E.pagar],
  ocorrencia: ['monitorar', E.ocorrencia],
  resolverOcorrencia: ['monitorar', E.porId],
  documento: ['documentos', E.documento],
  documentoEditar: ['documentos', E.documentoEditar],
  documentoExcluir: ['documentos', E.porId],
  pessoa: ['equipe', E.pessoa],
  pessoaEditar: ['equipe', E.pessoaEditar],
}
