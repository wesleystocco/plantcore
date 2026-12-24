import { EMAIL_DEMO, FUSO, pode, veValores } from '../shared/regras.ts'
import type { Ctx } from './acoes.ts'
import type { Banco, Linha } from './db/banco.ts'

const camel = (l: Linha) => Object.fromEntries(Object.entries(l).map(([k, v]) => [k.replace(/_([a-z0-9])/g, (_, c) => c.toUpperCase()), v]))

/** Ordem alfabética do português, igual em qualquer banco: Óleo antes de Protioconazol e Talhão 2 antes do Talhão 10. */
const alfabeto = new Intl.Collator('pt-BR', { numeric: true })
const az = (ls: Linha[]) => ls.sort((a, b) => alfabeto.compare(a.nome, b.nome))

const FORMATO = 4 // aumente quando o formato do retrato mudar
/** Assinatura barata do estado da conta. Se não mudou, o aparelho não baixa o retrato de novo. */
export async function versaoRetrato(b: Banco, c: Ctx, safra = '') {
  const [v] = await b.q('select (select max(id) from auditoria where org_id=$1) a, (select count(*) from ndvi where org_id=$1) n', [
    c.orgId,
  ])
  return [FORMATO, c.usuarioId, c.papel, safra, hoje(), v.a ?? 0, v.n].join('.')
}

/**
 * Tudo o que o aplicativo precisa para a safra escolhida, em uma leitura só.
 * Fica guardado no aparelho e permite trabalhar sem internet.
 */
export async function retrato(b: Banco, c: Ctx, safraPedida?: string) {
  const o = [c.orgId]
  const safras = await b.q('select id,nome,inicio,fim from safras where org_id=$1 order by inicio desc', o)
  const safraId: string | null =
    (safras.find(s => s.id === safraPedida) ?? safras.find(s => s.inicio <= hoje() && s.fim >= hoje()) ?? safras[0])?.id ?? null
  const s = [c.orgId, safraId]
  const $ = veValores(c.papel),
    fin = <T>(q: Promise<T[]>) => ($ ? q : Promise.resolve([] as T[]))
  const [
    org,
    usuario,
    fazendas,
    areas,
    solo,
    culturas,
    cultivos,
    historico,
    produtos,
    lotes,
    movimentos,
    maquinas,
    manutencoes,
    operacoes,
    ocorrencias,
    silos,
    cargas,
    contratos,
    lancamentos,
    chuvas,
    ndvi,
    equipe,
    rateio,
    abastecimentos,
    documentos,
    notas,
    versao,
  ] = await Promise.all([
    b.q('select id,nome,exists(select 1 from usuarios where org_id=orgs.id and email=$2) demo from orgs where id=$1', [...o, EMAIL_DEMO]),
    b.q('select id,nome,email,papel from usuarios where org_id=$1 and id=$2', [c.orgId, c.usuarioId]),
    b.q('select id,nome,municipio,uf,car,matriculas,area_documento_ha from fazendas where org_id=$1 order by nome', o),
    b.q('select id,fazenda_id,nome,tipo,posse,geometria,area_ha from areas where org_id=$1 and not arquivada order by nome', o),
    b.q('select * from analises_solo where org_id=$1 order by data desc', o),
    b.q('select id,nome,cor,kg_saca,umidade_padrao,preco_ref from culturas where org_id=$1 order by nome', o),
    b.q(
      `select k.id,k.area_id,k.cultura_id,k.variedade,k.area_ha,k.plantio_previsto,k.plantio_real,k.colheita_prevista,k.colheita_final,k.meta_sc_ha,k.orcamento_ha,k.situacao,
          coalesce(g.kg,0) producao_kg, coalesce(p.ins,0) custo_insumos, coalesce(p.maq,0) custo_maquinas, coalesce(p.comb,0) custo_combustivel, coalesce(p.mo,0) custo_mao_obra, coalesce(l.v,0) custo_outros
        from cultivos k
        left join (select cultivo_id, sum(peso_final) kg from cargas where org_id=$1 group by 1) g on g.cultivo_id=k.id
        left join (select cultivo_id, sum(custo_insumos) ins, sum(custo_maquina) maq, sum(custo_combustivel) comb, sum(custo_mao_obra) mo from operacoes where org_id=$1 and situacao in ('concluida','validada') group by 1) p on p.cultivo_id=k.id
        left join (select cultivo_id, sum(valor) v from lancamentos where org_id=$1 and no_custo and cultivo_id is not null group by 1) l on l.cultivo_id=k.id
        where k.org_id=$1 and k.safra_id=$2 order by k.plantio_previsto`,
      s,
    ),
    b.q(
      `select k.id,k.area_id,k.cultura_id,k.variedade,s.nome safra,k.area_ha,coalesce(k.plantio_real,k.plantio_previsto) inicio,coalesce(k.colheita_final,k.colheita_prevista) fim,k.situacao,coalesce(sum(g.peso_final),0) producao_kg,
          (select count(*) from operacoes o where o.cultivo_id=k.id and o.situacao<>'cancelada') operacoes
        from cultivos k join safras s on s.id=k.safra_id left join cargas g on g.cultivo_id=k.id where k.org_id=$1 group by k.id,s.nome order by inicio`,
      o,
    ),
    b.q(
      `select p.id,p.nome,p.categoria,p.unidade,p.principio_ativo,p.estoque_minimo,p.carencia_dias,coalesce(sum(m.quantidade),0) saldo,
          coalesce(sum(case when m.motivo='entrada' then m.quantidade*m.custo_unit end)/nullif(sum(case when m.motivo='entrada' then m.quantidade end),0),0) custo_medio
        from produtos p left join movimentos m on m.produto_id=p.id where p.org_id=$1 group by p.id order by p.nome`,
      o,
    ),
    b.q(
      `select l.id,l.produto_id,l.codigo,l.validade,l.local,l.fornecedor,l.nota,l.custo_unit,sum(m.quantidade) saldo from lotes l join movimentos m on m.lote_id=l.id
        where l.org_id=$1 group by l.id having abs(sum(m.quantidade))>0.0001
        order by l.validade nulls last, min(m.em) filter (where m.motivo='entrada') nulls last, l.codigo`,
      o,
    ),
    b.q(
      `select m.id,m.produto_id,m.quantidade,m.motivo,m.em,m.obs,u.nome usuario,a.nome talhao from (select *, row_number() over (partition by produto_id order by em desc) n from movimentos where org_id=$1) m
        left join usuarios u on u.id=m.usuario_id left join operacoes x on x.id=m.operacao_id left join areas a on a.id=x.area_id where m.n<=10 order by m.em desc`,
      o,
    ),
    b.q(
      `select m.*, coalesce(x.horas,0) horas_safra, coalesce(x.ha,0) ha_safra, coalesce(x.litros,0) litros_safra, coalesce(n.custo,0) custo_manutencao from maquinas m
        left join (select o.maquina_id, sum(o.horas) horas, sum(o.area_feita_ha) ha, sum(o.combustivel_l) litros from operacoes o join cultivos k on k.id=o.cultivo_id where o.org_id=$1 and k.safra_id=$2 and o.situacao in ('concluida','validada') group by 1) x on x.maquina_id=m.id
        left join (select maquina_id, sum(custo) custo from manutencoes where org_id=$1 group by 1) n on n.maquina_id=m.id where m.org_id=$1 order by m.nome`,
      s,
    ),
    b.q(
      'select id,maquina_id,tipo,data,horimetro,descricao,custo from manutencoes where org_id=$1 and data > now()::date - 400 order by data desc, horimetro desc limit 1000',
      o,
    ),
    b.q(
      `select o.*, coalesce((select json_agg(json_build_object('produtoId',i.produto_id,'doseHa',i.dose_ha,'usado',i.quantidade_usada,'custo',i.custo,'lotes',(select string_agg(distinct l.codigo,', ') from movimentos v join lotes l on l.id=v.lote_id where v.org_id=$1 and v.operacao_id=o.id and v.produto_id=i.produto_id))) from operacao_insumos i where i.org_id=$1 and i.operacao_id=o.id),'[]') insumos
        from operacoes o left join cultivos k on k.id=o.cultivo_id where o.org_id=$1 and o.situacao<>'cancelada' and (k.safra_id=$2 or (o.cultivo_id is null and o.data_prevista between (select inicio from safras where id=$2) and (select fim from safras where id=$2)))
        order by o.data_prevista desc, o.titulo`,
      s,
    ),
    b.q(
      'select n.id,n.area_id,n.tipo,n.descricao,n.severidade,n.lng,n.lat,n.foto_id,n.situacao,n.em,u.nome usuario from ocorrencias n left join usuarios u on u.id=n.usuario_id where n.org_id=$1 order by n.em desc limit 300',
      o,
    ),
    b.q(
      `select s.id,s.nome,s.capacidade_t, coalesce((select json_agg(json_build_object('culturaId',t.cultura_id,'kg',t.kg)) from (
          select cultura_id, sum(kg) kg from (
            select k.cultura_id, g.peso_final kg from cargas g join cultivos k on k.id=g.cultivo_id where g.silo_id=s.id
            union all select t.cultura_id, -e.sacas*c.kg_saca from entregas e join contratos t on t.id=e.contrato_id join culturas c on c.id=t.cultura_id where e.silo_id=s.id) z
          group by 1 having sum(kg)>0.5) t),'[]') graos from silos s where s.org_id=$1 order by s.nome`,
      o,
    ),
    b.q(
      'select g.* from cargas g join cultivos k on k.id=g.cultivo_id where g.org_id=$1 and k.safra_id=$2 order by g.numero desc limit 2000',
      s,
    ),
    fin(
      b.q(
        `select t.*, coalesce((select sum(e.sacas) from entregas e where e.org_id=$1 and e.contrato_id=t.id),0) entregue,
          coalesce((select json_agg(json_build_object('id',e.id,'data',e.data,'sacas',e.sacas,'siloId',e.silo_id) order by e.data) from entregas e where e.org_id=$1 and e.contrato_id=t.id),'[]') entregas
        from contratos t where t.org_id=$1 and t.safra_id=$2 order by t.entrega_ate`,
        s,
      ),
    ),
    fin(
      b.q(
        'select * from lancamentos where org_id=$1 and (pago_em is null or vencimento > now()::date - 400) order by vencimento limit 1000',
        o,
      ),
    ),
    b.q('select fazenda_id,data,mm from chuvas where org_id=$1 and data > now()::date - 400 order by data', o),
    b.q('select area_id,data,media,p10,p90,cena from ndvi where org_id=$1 order by data', o),
    b.q('select id,nome,papel,email,custo_hora,ativo from usuarios where org_id=$1 order by nome', o),
    b.q(
      `select coalesce((select sum(valor) from lancamentos where org_id=$1 and no_custo and cultivo_id is null and safra_id=$2),0) / nullif((select sum(area_ha) from cultivos where org_id=$1 and safra_id=$2 and situacao<>'perdido'),0) v`,
      s,
    ),
    b.q(
      'select id,maquina_id,data,litros,custo_total,horimetro from abastecimentos where org_id=$1 and data > now()::date - 400 order by data desc, horimetro desc limit 1000',
      o,
    ),
    pode(c.papel, 'documentos')
      ? b.q(
          'select d.id,d.fazenda_id,d.area_id,d.tipo,d.nome,d.numero,d.validade,d.obs,d.em,d.arquivo_id,a.nome arquivo_nome,a.tipo arquivo_tipo,a.tamanho arquivo_tamanho,u.nome usuario from documentos d left join arquivos a on a.id=d.arquivo_id left join usuarios u on u.id=d.usuario_id where d.org_id=$1 order by d.nome',
          o,
        )
      : [],
    pode(c.papel, 'estoque')
      ? b.q('select id,numero,fornecedor,emitida,valor,em from notas where org_id=$1 order by em desc limit 100', o)
      : [],
    versaoRetrato(b, c, safraPedida),
  ])
  const semValor = (campos: string[]) => (l: Linha) => {
    if (!$) for (const k of campos) if (k in l) l[k] = null
    return l
  }
  const m = (ls: Linha[], custos: string[] = [], fora: string[] = []) =>
    ls.map(l => {
      const x = semValor(custos)(camel(l))
      delete x.orgId
      for (const f of fora) delete x[f]
      return x
    })
  return {
    versao,
    geradoEm: new Date().toISOString(),
    safraId,
    org: org[0],
    usuario: usuario[0],
    veValores: $,
    rateioHa: $ ? (rateio[0]?.v ?? 0) : null,
    fazendas: m(az(fazendas)),
    areas: m(az(areas)),
    solo: m(solo),
    safras: m(safras),
    culturas: m(az(culturas), ['precoRef']),
    cultivos: m(cultivos, ['orcamentoHa', 'custoInsumos', 'custoMaquinas', 'custoCombustivel', 'custoMaoObra', 'custoOutros']),
    historico: m(historico),
    produtos: m(az(produtos), ['custoMedio']),
    lotes: m(lotes, pode(c.papel, 'estoque') ? [] : ['custoUnit']),
    movimentos: m(movimentos),
    maquinas: m(az(maquinas), ['custoHora', 'custoManutencao']),
    manutencoes: m(manutencoes, ['custo']),
    abastecimentos: m(abastecimentos, ['custoTotal']),
    operacoes: m(operacoes, ['custoInsumos', 'custoMaquina', 'custoCombustivel', 'custoMaoObra']).map(x => ({
      ...x,
      insumos: (x as any).insumos.map((i: Linha) => ($ ? i : { ...i, custo: null })),
    })),
    ocorrencias: m(ocorrencias),
    silos: m(az(silos)),
    cargas: m(cargas),
    contratos: m(contratos),
    lancamentos: m(lancamentos),
    chuvas: m(chuvas),
    ndvi: m(ndvi),
    documentos: m(az(documentos)),
    notas: m(notas),
    equipe: m(az(equipe), ['custoHora'], pode(c.papel, 'equipe') ? [] : ['email']),
  }
}
const hoje = () => new Intl.DateTimeFormat('sv-SE', { timeZone: FUSO }).format()
