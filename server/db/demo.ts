// Fazenda de demonstração. Usa as mesmas ações do sistema, então saldos, custos e silos fecham de verdade.
import { readFile } from 'node:fs/promises'
import { areaHa, diasEntre, hojeNoBrasil, type Papel } from '../../shared/regras.ts'
import { acoes, type Ctx } from '../acoes.ts'
import { criarConta } from '../app.ts'
import { apagarConta } from '../conta.ts'
import { atualizarNdvi } from '../externo.ts'
import { AREAS_DEMO, poligonoDemo } from './demo-areas.ts'
import type { Banco, Db } from './banco.ts'
import { papelDemo } from './demo-papel.ts'

const PARADA = 12 * 60_000 // o plano gratuito da Render desliga o servidor depois de 15 minutos sem visitas
/** A fazenda que recebe os visitantes, com a última mudança registrada nela. */
const atual = async (b: Db) =>
  (
    await b.q<{ id: string; criado_em: Date; mudou_em: Date }>(
      'select id,criado_em,(select em from auditoria where org_id=orgs.id order by id desc limit 1) mudou_em from orgs where demo order by criado_em desc limit 1',
    )
  )[0]
const idade = (f: { criado_em: Date }) => diasEntre(hojeNoBrasil(f.criado_em), hojeNoBrasil())

/**
 * Entrega alguém da fazenda de demonstração com o perfil pedido, para mostrar o que cada função enxerga. As datas são relativas
 * ao dia em que a fazenda foi feita: com `validadeDias` ou mais, espera uma nova.
 */
export async function entrarNaDemo(b: Banco, validadeDias = 14, papel: Papel = 'proprietario'): Promise<string> {
  const f = await atual(b),
    orgId = f && idade(f) < validadeDias ? f.id : await prepararDemo(b)
  const [u] = await b.q(
    "select id from usuarios where org_id=$1 and ativo and papel in ($2,'proprietario') order by papel=$2 desc, (select count(*) from operacoes o where o.operador_id=usuarios.id and o.situacao in ('planejada','em_andamento')) desc, nome limit 1",
    [orgId, papel],
  )
  return u.id
}

/** As medições de satélite são do lugar, não da conta: aproveita as que a outra fazenda já tem e depois procura as novas. */
async function trazerVigor(b: Banco, de: string | undefined, para: string) {
  if (de)
    await b.q(
      `insert into ndvi (org_id,area_id,data,media,p10,p90,cena) select x.org_id,x.id,n.data,n.media,n.p10,n.p90,n.cena
       from ndvi n join areas a on a.id=n.area_id join areas x on x.nome=a.nome and x.org_id=$2 where n.org_id=$1 on conflict do nothing`,
      [de, para],
    )
  const [z] = await b.q('select id from fazendas where org_id=$1 limit 1', [para])
  void atualizarNdvi(b, para, z.id, 240, 16).then(
    r => console.log('NDVI da fazenda de exemplo:', r),
    e => console.warn('NDVI indisponível:', e.message),
  )
}
/** Conta de verdade, com senha, que já começa com a fazenda de exemplo. Ninguém mais entra nela e ela nunca é refeita. */
export async function contaComExemplo(b: Banco, d: Parameters<typeof criarConta>[1]): Promise<string> {
  const c = await b.tx(db => semear(db, d))
  await trazerVigor(b, (await atual(b))?.id, c.orgId)
  return c.usuarioId
}
const HELENA = { empresa: 'Fazenda Santa Maria', nome: 'Helena Bortolini', email: 'demonstracao@plantcore.local', senhaHash: null }

let criando: Promise<string> | null = null
/**
 * Deixa pronta a fazenda de demonstração. Faz outra quando a atual é de um dia anterior ou foi mexida e já está parada, aproveitando
 * as medições de satélite. Quem está dentro da anterior continua nela.
 */
export function prepararDemo(b: Banco): Promise<string> {
  return (criando ??= (async () => {
    const f = await atual(b)
    if (f && (f.mudou_em > f.criado_em ? Date.now() - f.mudou_em.getTime() < PARADA : idade(f) < 1)) return f.id
    const nova = await b.tx(async db => {
      // Um e-mail só pode existir uma vez: a equipe da anterior passa a usar outros.
      if (f) await db.q("update usuarios set email=concat(left(org_id::text,8),'.',email) where org_id=$1", [f.id])
      const c = await semear(db, HELENA)
      await db.q('update orgs set demo=true where id=$1', [c.orgId])
      return c.orgId
    })
    await trazerVigor(b, f?.id, nova)
    for (const o of await b.q('select id from orgs where demo order by criado_em desc offset 5')) await b.tx(db => apagarConta(db, o.id))
    return nova
  })().finally(() => {
    criando = null
  }))
}

const mais = (d: string, n: number) => new Date(Date.parse(d) + n * 86_400_000).toISOString().slice(0, 10)
const as = (d: string, h = 17) => `${d}T${String(h).padStart(2, '0')}:00:00.000Z`

type Passo = [dias: number, tipo: 'plantio' | 'pulverizacao' | 'adubacao', titulo: string, insumos: [string, number][]]
const PLANO: Record<string, { variedade: string; ciclo: number; meta: number; orc: number; preco: number; passos: Passo[] }> = {
  Soja: {
    variedade: 'Ciclo 5.8, tolerante a herbicida',
    ciclo: 132,
    meta: 65,
    orc: 3900,
    preco: 128,
    passos: [
      [
        -9,
        'pulverizacao',
        'Dessecação pré-plantio',
        [
          ['Glifosato 480', 3],
          ['Óleo mineral', 0.5],
        ],
      ],
      [
        0,
        'plantio',
        'Plantio de soja',
        [
          ['Semente de soja 5.8', 55],
          ['Fertilizante 02-20-20', 260],
        ],
      ],
      [24, 'pulverizacao', 'Herbicida pós-emergente', [['Glifosato 480', 2.5]]],
      [
        44,
        'pulverizacao',
        '1ª aplicação de fungicida',
        [
          ['Protioconazol + trifloxistrobina', 0.5],
          ['Óleo mineral', 0.4],
        ],
      ],
      [58, 'pulverizacao', 'Controle de percevejo', [['Tiametoxam + lambda-cialotrina', 0.25]]],
      [
        64,
        'pulverizacao',
        '2ª aplicação de fungicida',
        [
          ['Protioconazol + trifloxistrobina', 0.5],
          ['Mancozebe 750', 1.5],
        ],
      ],
      [
        80,
        'pulverizacao',
        '3ª aplicação de fungicida',
        [
          ['Protioconazol + trifloxistrobina', 0.4],
          ['Mancozebe 750', 1.5],
        ],
      ],
    ],
  },
  Milho: {
    variedade: 'Híbrido precoce',
    ciclo: 158,
    meta: 178,
    orc: 5200,
    preco: 62,
    passos: [
      [-12, 'pulverizacao', 'Dessecação pré-plantio', [['Glifosato 480', 3]]],
      [
        0,
        'plantio',
        'Plantio de milho',
        [
          ['Semente de milho híbrido', 1.15],
          ['Fertilizante 02-20-20', 360],
        ],
      ],
      [
        20,
        'pulverizacao',
        'Herbicida pós-emergente',
        [
          ['Atrazina 500', 4],
          ['Óleo mineral', 0.5],
        ],
      ],
      [27, 'adubacao', '1ª cobertura com ureia', [['Ureia 46%', 160]]],
      [34, 'pulverizacao', 'Controle de lagarta', [['Tiametoxam + lambda-cialotrina', 0.25]]],
      [42, 'adubacao', '2ª cobertura com ureia', [['Ureia 46%', 140]]],
    ],
  },
  Trigo: {
    variedade: 'Pão, ciclo médio',
    ciclo: 142,
    meta: 60,
    orc: 2900,
    preco: 72,
    passos: [
      [-8, 'pulverizacao', 'Dessecação pré-plantio', [['Glifosato 480', 2.5]]],
      [
        0,
        'plantio',
        'Plantio de trigo',
        [
          ['Semente de trigo', 140],
          ['Fertilizante 02-20-20', 220],
        ],
      ],
      [35, 'adubacao', 'Cobertura com ureia', [['Ureia 46%', 130]]],
      [80, 'pulverizacao', 'Fungicida no espigamento', [['Protioconazol + trifloxistrobina', 0.5]]],
    ],
  },
  Canola: {
    variedade: 'Híbrido de primavera',
    ciclo: 150,
    meta: 28,
    orc: 2500,
    preco: 135,
    passos: [
      [-8, 'pulverizacao', 'Dessecação pré-plantio', [['Glifosato 480', 2.5]]],
      [
        0,
        'plantio',
        'Plantio de canola',
        [
          ['Semente de canola', 3],
          ['Fertilizante 02-20-20', 200],
        ],
      ],
      [40, 'adubacao', 'Cobertura com ureia', [['Ureia 46%', 110]]],
    ],
  },
}
const PRODUTOS: [
  string,
  'Sementes' | 'Fertilizantes' | 'Herbicidas' | 'Fungicidas' | 'Inseticidas' | 'Adjuvantes' | 'Corretivos',
  'kg' | 'L' | 'sc' | 't',
  string | null,
  number,
  number,
  number?,
][] = [
  ['Semente de soja 5.8', 'Sementes', 'kg', null, 1500, 9.6],
  ['Semente de milho híbrido', 'Sementes', 'sc', null, 5, 880],
  ['Semente de trigo', 'Sementes', 'kg', null, 0, 3.4],
  ['Semente de canola', 'Sementes', 'kg', null, 0, 92],
  ['Fertilizante 02-20-20', 'Fertilizantes', 'kg', 'NPK', 15000, 2.95],
  ['Ureia 46%', 'Fertilizantes', 'kg', 'Nitrogênio', 10000, 2.85],
  ['Glifosato 480', 'Herbicidas', 'L', 'Glifosato', 400, 21.5, 56],
  ['Atrazina 500', 'Herbicidas', 'L', 'Atrazina', 100, 24],
  ['Protioconazol + trifloxistrobina', 'Fungicidas', 'L', 'Protioconazol + trifloxistrobina', 150, 188, 30],
  ['Mancozebe 750', 'Fungicidas', 'kg', 'Mancozebe', 300, 34, 30],
  ['Tiametoxam + lambda-cialotrina', 'Inseticidas', 'L', 'Tiametoxam + lambda-cialotrina', 80, 146, 30],
  ['Óleo mineral', 'Adjuvantes', 'L', 'Óleo mineral', 200, 17],
  ['Calcário dolomítico', 'Corretivos', 't', 'CaO e MgO', 0, 168],
]
// Rendimento por talhão: a Divisa e o Rincão produzem menos e deixam a comparação interessante.
const FATOR: Record<string, number> = {
  Cabeceira: 1.08,
  Poente: 1.03,
  Estirão: 1.05,
  Figueira: 1.1,
  Açude: 1.0,
  Lagoão: 0.97,
  Cruzeiro: 1.02,
  Rincão: 0.86,
  Divisa: 0.8,
  Coxilha: 0.93,
}
const ROTACAO = [
  { Milho: ['Estirão', 'Divisa'], Trigo: ['Cabeceira', 'Figueira', 'Lagoão'], Canola: ['Coxilha'] },
  { Milho: ['Cabeceira', 'Lagoão'], Trigo: ['Poente', 'Cruzeiro', 'Coxilha'], Canola: ['Figueira'] },
  { Milho: ['Açude', 'Figueira'], Trigo: ['Rincão', 'Cabeceira', 'Estirão', 'Lagoão', 'Coxilha'], Canola: ['Cruzeiro'] },
]
// Plantios da safra atual, conferidos com as imagens reais de satélite destes campos: o vigor medido conta a mesma história.
const PLANTIO: Record<string, Record<string, string>> = {
  Canola: { Cruzeiro: '05-10' },
  Trigo: { Rincão: '06-08', Cabeceira: '06-10', Estirão: '06-11', Lagoão: '06-14', Coxilha: '06-24' },
  Milho: { Açude: '09-04', Figueira: '09-08' },
  Soja: {
    Poente: '11-03',
    Rincão: '11-06',
    Cruzeiro: '11-08',
    Lagoão: '11-11',
    Coxilha: '11-29',
    Cabeceira: '12-02',
    Estirão: '12-04',
    Divisa: '12-06',
  },
}
/** Parte de cada safra que já foi vendida. A última soja ficou um pouco no silo, esperando preço. */
const VENDIDO = (atual: boolean, n: number, nome: string) => (atual ? 0.6 : n === 1 && nome === 'Soja' ? 0.86 : 1)

async function semear(db: Db, dono: Parameters<typeof criarConta>[1]) {
  let semente = 20270
  const ale = () => {
    semente = (semente + 0x6d2b79f5) | 0
    let t = Math.imul(semente ^ (semente >>> 15), 1 | semente)
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  const entre = (a: number, b: number) => a + ale() * (b - a),
    int = (a: number, b: number) => Math.round(entre(a, b))
  const hoje = hojeNoBrasil(),
    ano = Number(hoje.slice(0, 4)) - (Number(hoje.slice(5, 7)) < 5 ? 1 : 0)
  const c = await criarConta(db, dono)
  // Um e-mail só pode existir uma vez: só a equipe da demonstração usa os endereços sem número.
  const antes = dono === HELENA ? '' : `${c.orgId.slice(0, 8)}.`
  await db.q('update usuarios set custo_hora=0 where id=$1', [c.usuarioId])
  const pessoa = async (nome: string, papel: string, custo: number) =>
    (
      await db.q('insert into usuarios (org_id,nome,email,papel,custo_hora) values ($1,$2,$3,$4,$5) returning id', [
        c.orgId,
        nome,
        `${antes}${nome.split(' ')[0].toLowerCase()}@plantcore.local`,
        papel,
        custo,
      ])
    )[0].id as string
  const caio = await pessoa('Caio Menezes', 'gerente', 62),
    renata = await pessoa('Renata Kist', 'agronomo', 70)
  const davi = await pessoa('Davi Fontana', 'almoxarife', 28),
    jonas = await pessoa('Jonas Weber', 'operador', 34),
    luan = await pessoa('Luan Pires', 'operador', 32),
    marta = await pessoa('Marta Rech', 'financeiro', 40)
  const como = (usuarioId: string): Ctx => ({ ...c, usuarioId }) // cada registro no nome de quem faria aquilo na fazenda

  const { id: fazendaId } = await acoes.fazenda(db, c, {
    nome: dono.empresa,
    municipio: 'Cruz Alta',
    uf: 'RS',
    car: 'RS-4306106-0000.0000.0000.0000.0000.0000.0000.0001',
    matriculas: '10.001 e 10.002',
    areaDocumentoHa: 1040,
  })
  const { ids } = await acoes.areas(db, c, {
    fazendaId,
    areas: AREAS_DEMO.map(a => ({ nome: a.nome, tipo: a.tipo, posse: a.posse, geometria: poligonoDemo(a) as any })),
  })
  const talhoes = AREAS_DEMO.map((a, i) => ({ ...a, id: ids[i], ha: areaHa(poligonoDemo(a)) })).filter(a => a.tipo === 'talhao')
  const talhao = Object.fromEntries(talhoes.map(t => [t.nome, t]))
  const cultura = Object.fromEntries((await db.q('select id,nome,kg_saca from culturas where org_id=$1', [c.orgId])).map(l => [l.nome, l]))

  const produto: Record<string, string> = {}
  for (const [nome, categoria, unidade, pa, min, , carencia] of PRODUTOS)
    produto[nome] = (
      await acoes.produto(db, c, { nome, categoria, unidade, principioAtivo: pa, estoqueMinimo: min, carenciaDias: carencia ?? null })
    ).id
  const maq = async (nome: string, tipo: string, modelo: string, a: number, h: number, custo: number, rev: number) =>
    (await acoes.maquina(db, c, { nome, tipo, modelo, ano: a, horimetro: h, custoHora: custo, revisaoIntervalo: rev, revisaoUltima: h })).id
  const M = {
    trator1: await maq('Trator 1', 'Trator', '210 cv, plantadeira de 13 linhas', 2021, 3180, 165, 250),
    trator2: await maq('Trator 2', 'Trator', '150 cv, distribuidor de 5.000 L', 2017, 6240, 110, 250),
    pulv: await maq('Pulverizador', 'Pulverizador', 'Autopropelido, barra de 30 m', 2020, 2410, 230, 250),
    col: await maq('Colheitadeira', 'Colheitadeira', 'Axial, plataforma de 35 pés', 2019, 2890, 420, 200),
  }
  for (let k = 0; k < 46; k++) {
    const litros = int(280, 520)
    await db.q('insert into abastecimentos (org_id,maquina_id,data,litros,custo_total,horimetro) values ($1,$2,$3,$4,$5,$6)', [
      c.orgId,
      Object.values(M)[k % 4],
      mais(hoje, -6 - k * 8),
      litros,
      (litros * entre(5.95, 6.2)).toFixed(2),
      0,
    ])
  }
  const silos = [
    (await acoes.silo(db, c, { nome: 'Silo 1', capacidadeT: 2400 })).id,
    (await acoes.silo(db, c, { nome: 'Silo 2', capacidadeT: 2400 })).id,
    (await acoes.silo(db, c, { nome: 'Silo 3', capacidadeT: 1200 })).id,
    (await acoes.silo(db, c, { nome: 'Silo 4', capacidadeT: 400 })).id,
  ]

  for (const [n, rot] of ROTACAO.entries()) {
    const a0 = ano - 2 + n,
      atual = n === 2
    const { id: safraId } = await acoes.safra(db, c, {
      nome: `${a0}/${String(a0 + 1).slice(2)}`,
      inicio: `${a0}-04-25`,
      fim: `${a0 + 1}-04-24`,
    })
    const lista: { t: (typeof talhoes)[number]; nome: string; plantio: string; id: string }[] = []
    const plantar = async (t: (typeof talhoes)[number], nome: string, sorteado: string) => {
      const plantio = atual ? `${a0}-${PLANTIO[nome][t.nome]}` : sorteado
      const p = PLANO[nome],
        r = await acoes.cultivos(db, c, {
          safraId,
          culturaId: cultura[nome].id,
          areaIds: [t.id],
          variedade: p.variedade,
          plantioPrevisto: plantio,
          colheitaPrevista: mais(plantio, p.ciclo),
          metaScHa: Math.round(p.meta * (0.5 + FATOR[t.nome] / 2)),
          orcamentoHa: p.orc,
          copiarDe: null,
        })
      lista.push({ t, nome, plantio, id: r.ids[0] })
    }
    for (const x of rot.Canola) await plantar(talhao[x], 'Canola', `${a0}-05-${int(10, 16)}`)
    for (const x of rot.Trigo) await plantar(talhao[x], 'Trigo', `${a0}-06-${int(10, 18)}`)
    for (const x of rot.Milho) await plantar(talhao[x], 'Milho', `${a0}-09-${int(6, 14)}`)
    for (const t of talhoes)
      if (!rot.Milho.includes(t.nome))
        await plantar(t, 'Soja', rot.Trigo.includes(t.nome) ? `${a0}-11-${int(12, 20)}` : `${a0}-10-${int(20, 31)}`)

    // Compras: tudo o que já foi usado e parte do que falta usar.
    const usar: Record<string, number> = {}
    for (const l of lista)
      for (const [dias, , , ins] of PLANO[l.nome].passos) {
        const futuro = atual && mais(l.plantio, dias) > mais(hoje, 20)
        for (const [p, dose] of ins) usar[p] = (usar[p] ?? 0) + dose * l.t.ha * (futuro ? 0.45 : 1.02)
      }
    for (const [nome, cat, , , , preco] of PRODUTOS)
      if (usar[nome])
        for (const [k, parte] of [0.6, 0.4].entries())
          await acoes.entrada(
            db,
            como(davi),
            {
              produtoId: produto[nome],
              quantidade: Math.ceil(usar[nome] * parte),
              custoUnit: +(preco * (0.93 + n * 0.035) * entre(0.98, 1.03)).toFixed(2),
              codigo: `${nome.slice(0, 2).toUpperCase()}${String(a0).slice(2)}${int(1000, 9999)}`,
              validade: cat === 'Fertilizantes' ? null : mais(`${a0}-04-28`, cat === 'Sementes' ? 330 : k ? 900 : 640),
              local: cat === 'Fertilizantes' ? 'Galpão de adubo' : cat === 'Sementes' ? 'Câmara de sementes' : 'Depósito de defensivos',
              fornecedor: ['Cooperativa regional', 'Revenda Planalto'][k],
              nota: String(int(10000, 99999)),
              pagarEm: null,
            },
            as(`${a0}-04-28`),
          )

    const RITMO = { plantio: [6.2, 8.5], pulverizacao: [42, 1.3], adubacao: [26, 2], colheita: [7.5, 13] } as const
    const fazer = async (l: (typeof lista)[number], data: string, tipo: keyof typeof RITMO, titulo: string, ins: [string, number][]) => {
      const maquinaId = tipo === 'plantio' ? M.trator1 : tipo === 'pulverizacao' ? M.pulv : tipo === 'colheita' ? M.col : M.trator2
      const operadorId = tipo === 'pulverizacao' || tipo === 'adubacao' ? luan : jonas
      const {
        ids: [id],
      } = await acoes.operacao(db, c, {
        areaIds: [l.t.id],
        safraId,
        tipo,
        titulo,
        dataPrevista: data,
        prioridade: tipo === 'pulverizacao' && titulo.includes('fungicida') ? 'alta' : 'normal',
        maquinaId,
        operadorId,
        insumos: ins.map(([p, doseHa]) => ({ produtoId: produto[p], doseHa })),
        obs: '',
      })
      await db.q('update operacoes set cultivo_id=$2 where id=$1', [id, l.id])
      if (data > mais(hoje, -3)) return
      const [ha, lt] = RITMO[tipo]
      await acoes.concluirOperacao(db, como(operadorId), {
        id,
        em: as(data),
        areaFeitaHa: l.t.ha,
        horas: +((l.t.ha / ha) * entre(0.95, 1.15)).toFixed(1),
        combustivelL: Math.round(l.t.ha * lt * entre(0.95, 1.1)),
        insumos: ins.map(([p, d]) => ({ produtoId: produto[p], quantidade: +(d * l.t.ha * entre(0.97, 1.02)).toFixed(1) })),
        obs: '',
      })
      if (data < mais(hoje, -12)) await acoes.validarOperacao(db, como(caio), { id })
    }
    const porSilo: Record<string, Record<string, number>> = {}
    for (const l of lista) {
      const p = PLANO[l.nome],
        fim = mais(l.plantio, p.ciclo)
      for (const [dias, tipo, titulo, ins] of p.passos) await fazer(l, mais(l.plantio, dias), tipo, titulo, ins)
      await fazer(l, fim, 'colheita', `Colheita de ${l.nome.toLowerCase()}`, [])
      if (l.t.posse === 'arrendada' && (l.nome === 'Soja' || l.nome === 'Milho'))
        await acoes.lancamento(db, c, {
          tipo: 'pagar',
          categoria: 'Arrendamento',
          descricao: `Arrendamento do talhão ${l.t.nome}`,
          valor: Math.round(l.t.ha * 14 * 128),
          vencimento: `${a0 + 1}-04-20`,
          safraId,
          cultivoId: l.id,
          noCusto: true,
        })
      if (fim > mais(hoje, -3)) continue
      const kg = p.meta * (atual ? 1.02 : [0.9, 0.99][n]) * FATOR[l.t.nome] * entre(0.95, 1.05) * l.t.ha * cultura[l.nome].kg_saca,
        silo =
          silos[
            l.nome === 'Soja' ? (l.t.ha > 90 ? 0 : 1) : l.nome === 'Milho' ? 1 : l.nome === 'Canola' ? 3 : atual && l.t.ha > 100 ? 1 : 2
          ]
      for (let falta = kg, k = 0; falta > 500; k++) {
        const liq = Math.min(falta, int(29000, 33500)),
          tara = int(14500, 16200)
        const r = await acoes.carga(db, c, {
          cultivoId: l.id,
          siloId: silo,
          data: mais(fim, Math.floor(k / 6)),
          placa: ['IXR4B27', 'JAC9D13', 'IWT2F80'][k % 3],
          motorista: ['Jonas Weber', 'Luan Pires', 'Transportes Ijuí'][k % 3],
          pesoBruto: Math.round(liq + tara),
          tara,
          umidade: +entre(12.4, l.nome === 'Canola' ? 9.6 : 16.2).toFixed(1),
          impureza: +entre(0.6, 1.9).toFixed(1),
        })
        ;(porSilo[l.nome] ??= {})[silo] = (porSilo[l.nome][silo] ?? 0) + r.final
        falta -= liq
      }
      await acoes.encerrarCultivo(db, c, { id: l.id, data: mais(fim, 3), perdido: false })
    }
    // Vendas: safras antigas entregues; na atual, o inverno foi vendido em parte.
    for (const [nome, s] of Object.entries(porSilo)) {
      const total = Object.values(s).reduce((a, x) => a + Math.floor((x / cultura[nome].kg_saca) * 100) / 100, 0),
        vendido = VENDIDO(atual, n, nome),
        entregar = vendido * (atual ? 0.75 : 1)
      const { id } = await acoes.contrato(db, c, {
        safraId,
        culturaId: cultura[nome].id,
        comprador: nome === 'Canola' ? 'Indústria de óleos do Planalto' : 'Cooperativa regional',
        sacas: +(total * vendido).toFixed(2),
        precoSc: +(PLANO[nome].preco * entre(0.96, 1.05)).toFixed(2),
        entregaAte: atual ? mais(hoje, 38) : `${a0 + 1}-06-30`,
      })
      const quando = atual ? mais(hoje, -16) : `${a0 + 1}-05-20`
      if (quando <= hoje)
        for (const [silo, kg] of Object.entries(s))
          await acoes.entrega(db, c, {
            contratoId: id,
            siloId: silo,
            data: quando,
            sacas: Math.floor((kg / cultura[nome].kg_saca) * entregar * 100) / 100,
            receberEm: atual ? mais(hoje, 12) : mais(quando, 20),
          })
    }
    if (atual) {
      // Correção de solo depois da soja, nos dois talhões com a menor saturação por bases.
      await acoes.entrada(
        db,
        como(davi),
        {
          produtoId: produto['Calcário dolomítico'],
          quantidade: 130,
          custoUnit: 168,
          codigo: 'PRNT 80',
          validade: null,
          local: 'Pátio',
          fornecedor: 'Calcário do Planalto',
          nota: String(int(10000, 99999)),
          pagarEm: null,
        },
        as(mais(hoje, -34)),
      )
      for (const [x, dose] of [
        ['Divisa', 2.4],
        ['Rincão', 1.8],
      ] as const)
        await acoes.operacao(db, c, {
          areaIds: [talhao[x].id],
          safraId,
          tipo: 'adubacao',
          titulo: 'Calagem depois da soja',
          dataPrevista: `${a0 + 1}-04-22`,
          prioridade: 'normal',
          maquinaId: M.trator2,
          operadorId: luan,
          insumos: [{ produtoId: produto['Calcário dolomítico'], doseHa: dose }],
          obs: '',
        })
      await acoes.contrato(db, c, {
        safraId,
        culturaId: cultura.Soja.id,
        comprador: 'Cooperativa regional',
        sacas: 14000,
        precoSc: 126.5,
        entregaAte: `${a0 + 1}-04-30`,
      })
      await acoes.contrato(db, c, {
        safraId,
        culturaId: cultura.Soja.id,
        comprador: 'Cerealista do Porto',
        sacas: 8000,
        precoSc: 131,
        entregaAte: `${a0 + 1}-05-31`,
      })
      await acoes.contrato(db, c, {
        safraId,
        culturaId: cultura.Milho.id,
        comprador: 'Granja Alto Jacuí',
        sacas: 12000,
        precoSc: 63.8,
        entregaAte: `${a0 + 1}-03-20`,
      })
    }
    const gerais: [string, string, number][] = [
      ['Pessoal', 'Folha e encargos da safra', 452000],
      ['Seguro', 'Seguro agrícola', 128000],
      ['Financiamento', 'Juros do custeio', 214000],
      ['Administração', 'Contabilidade, energia e internet', 74000],
      ['Manutenção', 'Depreciação e peças de reposição', 186000],
    ]
    for (const [k, [categoria, descricao, valor]] of gerais.entries())
      await acoes.lancamento(db, c, {
        tipo: 'pagar',
        categoria,
        descricao,
        valor: Math.round(valor * (0.92 + n * 0.04)),
        vencimento: atual ? mais(hoje, [5, -22, 48, 9, -3][k]) : `${a0}-12-15`,
        safraId,
        cultivoId: null,
        noCusto: true,
      })
  }
  // Contas passadas quitadas; a de peças venceu há 3 dias e continua em aberto.
  await db.q('update lancamentos set pago_em=vencimento where org_id=$1 and vencimento < $2::date - 5', [c.orgId, hoje])
  for (const [id, uso] of [
    [M.trator1, 96],
    [M.trator2, 262],
    [M.pulv, 221],
    [M.col, 40],
  ] as const)
    await db.q('update maquinas set horimetro=round(horimetro), revisao_ultima=round(horimetro)-$2 where id=$1', [id, uso])
  for (const [id, d, tipo, desc, custo] of [
    [M.trator1, 40, 'revisao', 'Troca de óleo e filtros', 3850],
    [M.pulv, 74, 'conserto', 'Troca de bicos e reparo na bomba', 6420],
    [M.col, 118, 'revisao', 'Revisão antes da colheita de inverno', 14800],
    [M.trator2, 170, 'revisao', 'Óleo do motor e filtro de ar', 2900],
  ] as const)
    await db.q(
      'insert into manutencoes (org_id,maquina_id,tipo,data,horimetro,descricao,custo) select $1,id,$3,$4,revisao_ultima,$5,$6 from maquinas where id=$2',
      [c.orgId, id, tipo, mais(hoje, -d), desc, custo],
    )
  // Uma operação em andamento agora.
  const [emAndamento] = await db.q(
    "select id from operacoes where org_id=$1 and situacao='planejada' and data_prevista <= $2::date + 6 order by data_prevista desc limit 1",
    [c.orgId, hoje],
  )
  if (emAndamento) await acoes.iniciarOperacao(db, c, { id: emAndamento.id, em: new Date(Date.now() - 2.2 * 3_600_000).toISOString() })

  const ponto = (nome: string, x: number, y: number) => {
    const g = poligonoDemo({
      ...AREAS_DEMO[0],
      px: [
        [x, y],
        [x, y],
        [x, y],
      ],
    })
    return { areaId: talhao[nome].id, lng: g.coordinates[0][0][0], lat: g.coordinates[0][0][1] }
  }
  for (const [p, tipo, sev, d, foto, desc] of [
    [ponto('Poente', 95, 430), 'doenca', 3, 2, 'ferrugem', 'Pústulas de ferrugem no terço inferior, 3 plantas em 10.'],
    [ponto('Cruzeiro', 520, 980), 'praga', 2, 4, 'percevejo', 'Percevejos no pano de batida, 1,5 por metro.'],
    [ponto('Divisa', 645, 1290), 'falha', 2, 6, 'seca', 'Solo selado e falha de estande perto da cabeceira, cerca de 2 ha.'],
    [ponto('Coxilha', 660, 330), 'daninha', 1, 9, 'daninha', 'Plantas daninhas em reboleira junto à mata.'],
    [ponto('Figueira', 500, 690), 'praga', 1, 71, 'lagarta', 'Lagartas pequenas nas folhas novas, desfolha abaixo de 10%.'],
  ] as const) {
    const dados = await readFile(new URL(`./fotos/${foto}.jpg`, import.meta.url))
    const [{ id: fotoId }] = await db.q("insert into fotos (org_id,tipo,dados) values ($1,'image/jpeg',$2) returning id", [c.orgId, dados])
    await db.q(
      'insert into ocorrencias (org_id,area_id,tipo,descricao,severidade,lng,lat,usuario_id,em,situacao,foto_id) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)',
      [c.orgId, p.areaId, tipo, desc, sev, p.lng, p.lat, renata, as(mais(hoje, -d), 13), d > 30 ? 'resolvida' : 'aberta', fotoId],
    )
  }
  for (const t of talhoes)
    for (const k of [0, 1]) {
      const f = FATOR[t.nome]
      await acoes.solo(db, c, {
        areaId: t.id,
        data: `${ano - 2 + k * 2}-04-${int(4, 20)}`,
        ph: +(4.9 + f * 0.6 + k * 0.1).toFixed(1),
        fosforo: +(f * entre(11, 17)).toFixed(1),
        potassio: int(95, 190),
        materiaOrganica: +entre(2.6, 3.6).toFixed(1),
        argila: int(48, 62),
        ctc: +entre(11, 15).toFixed(1),
        vBases: Math.round(f * 60 + k * 3 + entre(-3, 3)),
      })
    }
  const area = (nome: string) => ids[AREAS_DEMO.findIndex(a => a.nome === nome)],
    proxima = ano + 1
  for (const [tipo, nome, numero, validade, areas, linhas] of [
    [
      'car',
      'CAR da Fazenda Santa Maria',
      'Exemplo 001',
      null,
      AREAS_DEMO.map(a => a.nome),
      ['Área total desenhada no mapa', 'Mata e reserva legal marcadas'],
    ],
    [
      'matricula',
      'Matrícula da sede e das várzeas',
      'Exemplo 12.480',
      null,
      AREAS_DEMO.filter(a => a.posse === 'propria').map(a => a.nome),
      ['Áreas próprias da fazenda'],
    ],
    ['ccir', 'CCIR do imóvel', 'Exemplo 950', mais(hoje, 38), [], ['Emitido uma vez por ano']],
    ['itr', `ITR ${ano}`, null, `${proxima}-09-30`, [], ['Declaração entregue']],
    [
      'arrendamento',
      'Arrendamento do Lagoão, Cruzeiro, Rincão e Divisa',
      null,
      mais(hoje, 505),
      ['Lagoão', 'Cruzeiro', 'Rincão', 'Divisa'],
      ['Pagamento em sacas de soja por hectare'],
    ],
    [
      'outorga',
      'Outorga do açude grande',
      'Exemplo 3.107',
      mais(hoje, -11),
      ['Açude grande'],
      ['Uso da água para irrigação e dessedentação'],
    ],
    ['seguro', 'Apólice do seguro da soja', 'Exemplo 77.215', `${proxima}-05-31`, [], ['Cobertura para seca, granizo e chuva na colheita']],
    [
      'receituario',
      'Receituário do fungicida, Poente',
      'Exemplo 208',
      null,
      ['Poente'],
      ['Ferrugem-asiática na soja', 'Aplicar com vento entre 3 e 10 km/h'],
    ],
    [
      'laudo',
      `Análise de solo ${ano}`,
      null,
      null,
      AREAS_DEMO.filter(a => a.tipo === 'talhao').map(a => a.nome),
      ['Amostras de 0 a 20 cm, um laudo por talhão'],
    ],
    [
      'contrato',
      'Contrato de soja, Cooperativa regional',
      null,
      `${proxima}-04-30`,
      [],
      ['14.000 sacas a R$ 126,50', 'Entrega até 30 de abril'],
    ],
  ] as const)
    await acoes.documento(db, como(marta), {
      tipo,
      nome,
      numero,
      validade,
      fazendaId,
      areaId: areas.length === 1 ? area(areas[0]) : null,
      obs: '',
      arquivo: { nome: `${nome}.pdf`, dados: papelDemo(nome, linhas, areas) },
    })
  // Os últimos dez dias quase sem chuva deixam o balanço de água com o que mostrar.
  for (let d = 380; d >= 0; d--)
    if (ale() < 0.27)
      await acoes.chuva(db, c, { fazendaId, data: mais(hoje, -d), mm: +((ale() ** 1.8 * 62 + 1.5) * (d < 10 ? 0.12 : 1)).toFixed(1) })
  await db.q(
    'update documentos d set em=now() - make_interval(days => 3 + 11 * x.n::int, hours => 2 * x.n::int) from (select id, row_number() over (order by nome) n from documentos where org_id=$1) x where x.id=d.id',
    [c.orgId],
  )
  // Quem fez o quê nos últimos meses, com as datas do que foi registrado acima.
  await db.q(
    `insert into auditoria (org_id,usuario_id,acao,entidade_id,dados,em) select $1,quem,acao,id,dados,em from (
      select operador_id quem,'concluirOperacao' acao,id,null::jsonb dados,concluida_em em from operacoes where org_id=$1 and concluida_em is not null
      union all select operador_id,'iniciarOperacao',id,null,iniciada_em from operacoes where org_id=$1 and situacao='em_andamento'
      union all select validada_por,'validarOperacao',id,null,concluida_em + interval '21 hours' from operacoes where org_id=$1 and situacao='validada'
      union all select usuario_id,'ocorrencia',id,null,em from ocorrencias where org_id=$1
      union all select usuario_id,'documento',id,null,em from documentos where org_id=$1
      union all select usuario_id,'entrada',null,jsonb_build_object('produtoId',produto_id),em from movimentos where org_id=$1 and motivo='entrada'
      union all select $2::uuid,'chuva',null,jsonb_build_object('mm',mm),data + time '10:40' from chuvas where org_id=$1
    ) x where em between now() - interval '150 days' and now() order by em`,
    [c.orgId, jonas],
  )
  return c
}
