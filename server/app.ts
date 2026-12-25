import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { compress } from 'hono/compress'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { csrf } from 'hono/csrf'
import { secureHeaders } from 'hono/secure-headers'
import { ZodError } from 'zod'
import { E } from '../shared/esquemas.ts'
import { type Papel, pode } from '../shared/regras.ts'
import { acoes, CONTRATO, type Ctx, type NomeAcao, Recusa } from './acoes.ts'
import type { Banco, Db } from './db/banco.ts'
import { apagarConta, exportarConta } from './conta.ts'
import { clima } from './clima.ts'
import { atualizarNdvi, CENA, ladrilhoNdvi } from './externo.ts'
import { buscarMunicipio } from './municipios.ts'
import { retrato, versaoRetrato } from './retrato.ts'
import { conferir, gerarHash, hashToken, novoToken } from './senha.ts'

const DIAS = 30
export const CULTURAS_PADRAO = [
  ['Soja', '#2B8C4B', 60, 14, 128],
  ['Milho', '#C98F00', 60, 14, 62],
  ['Aveia', '#9B67B1', 40, 13, 48],
  ['Trigo', '#CC5C33', 60, 13, 72],
  ['Canola', '#4489C9', 60, 9, 135],
] as const

export async function criarConta(db: Db, d: NovaConta) {
  const [org] = await db.q('insert into orgs (nome) values ($1) returning id', [d.empresa])
  const [u] = await db.q("insert into usuarios (org_id,nome,email,senha_hash,papel) values ($1,$2,$3,$4,'proprietario') returning id", [
    org.id,
    d.nome,
    d.email.toLowerCase(),
    d.senhaHash,
  ])
  for (const [n, cor, kg, um, pr] of CULTURAS_PADRAO)
    await db.q('insert into culturas (org_id,nome,cor,kg_saca,umidade_padrao,preco_ref) values ($1,$2,$3,$4,$5,$6)', [
      org.id,
      n,
      cor,
      kg,
      um,
      pr,
    ])
  return { orgId: org.id as string, usuarioId: u.id as string, papel: 'proprietario' as Papel }
}

/** Contador em memória por chave, com janela em minutos. */
function limitador(max: number, minutos: number) {
  const m = new Map<string, { n: number; ate: number }>(),
    vivo = (k: string) => {
      const t = m.get(k)
      return t && t.ate > Date.now() ? t : undefined
    }
  return {
    cheio: (k: string) => (vivo(k)?.n ?? 0) >= max,
    somar(k: string) {
      if (m.size > 20_000) m.clear()
      m.set(k, { n: (vivo(k)?.n ?? 0) + 1, ate: Date.now() + minutos * 60_000 })
    },
    zerar: (k: string) => {
      m.delete(k)
    },
  }
}

type NovaConta = { empresa: string; nome: string; email: string; senhaHash: string | null }
interface Opcoes {
  demo?: (b: Banco, papel?: Papel) => Promise<string>
  /** Cria uma conta que já começa com a fazenda de exemplo e devolve o dono. */
  exemplo?: (b: Banco, d: NovaConta) => Promise<string>
  producao?: boolean
}
export function criarApp(b: Banco, opc: Opcoes = {}) {
  const app = new Hono<{ Variables: { ctx: Ctx } }>().basePath('/api')
  const comum = bodyLimit({ maxSize: 8 * 1024 * 1024 }),
    comArquivo = bodyLimit({ maxSize: 15 * 1024 * 1024 })
  app.use(secureHeaders(), csrf(), compress(), (c, next) => (/\/acao\/documento(Editar)?$/.test(c.req.path) ? comArquivo : comum)(c, next))
  app.onError((e, c) => {
    if (e instanceof Recusa) return c.json({ erro: e.message }, e.status)
    if (e instanceof ZodError)
      return c.json({ erro: e.issues[0]?.message ?? 'Dados inválidos.', campos: e.issues.map(i => i.path.join('.')) }, 422)
    const cod = (e as any).code
    if (cod === '23505') return c.json({ erro: 'Já existe um registro com esse nome ou e-mail.' }, 409)
    if (cod === '23503') return c.json({ erro: 'Um dos itens escolhidos não existe mais.' }, 422)
    if ('getResponse' in e) return (e as any).getResponse()
    if (e instanceof SyntaxError) return c.json({ erro: 'Dados inválidos.' }, 400)
    console.error(e)
    return c.json({ erro: 'Algo falhou no servidor. Tente de novo em instantes.' }, 500)
  })

  // ── Entrada ──
  // Três limites juntos: a mesma pessoa no mesmo lugar, o mesmo lugar com vários e-mails e o mesmo e-mail atacado de vários lugares.
  const falhas = limitador(8, 10),
    falhasIp = limitador(60, 10),
    falhasEmail = limitador(50, 10),
    criacoes = limitador(20, 60),
    exemplos = limitador(5, 60)
  // Só confia no cabeçalho que a própria hospedagem preenche. Em uma lista, o último item é o que ela acrescentou; o resto quem escreve é o visitante.
  const ip = (c: Context) =>
    (process.env.CABECALHO_IP && c.req.header(process.env.CABECALHO_IP)?.split(',').at(-1)?.trim()) ||
    (c.env as any)?.incoming?.socket?.remoteAddress ||
    'local'
  const abrir = async (c: Context, usuarioId: string) => {
    const t = novoToken()
    await b.q('delete from sessoes where expira_em < now()')
    await b.q(`insert into sessoes (token_hash,usuario_id,expira_em) values ($1,$2,now() + interval '${DIAS} days')`, [
      hashToken(t),
      usuarioId,
    ])
    setCookie(c, 'plantcore', t, { httpOnly: true, sameSite: 'Lax', secure: !!opc.producao, path: '/', maxAge: DIAS * 86400 })
    return c.json({ ok: true })
  }
  app.get('/config', c => c.json({ demo: !!opc.demo, exemplo: !!opc.exemplo }))
  // A hospedagem consulta este endereço para saber se o servidor e o banco estão de pé.
  app.get('/saude', async c => {
    await b.q('select 1')
    return c.json({ ok: true })
  })
  app.post('/entrar', async c => {
    const d = E.entrar.parse(await c.req.json()),
      email = d.email.toLowerCase(),
      k = `${email}|${ip(c)}`
    if (falhas.cheio(k) || falhasIp.cheio(ip(c)) || falhasEmail.cheio(email))
      return c.json({ erro: 'Muitas tentativas. Aguarde 10 minutos.' }, 429)
    const [u] = await b.q('select id,senha_hash from usuarios where lower(email)=$1 and ativo', [email])
    if (!(await conferir(d.senha, u?.senha_hash))) {
      falhas.somar(k)
      falhasIp.somar(ip(c))
      falhasEmail.somar(email)
      return c.json({ erro: 'E-mail ou senha não conferem.' }, 401)
    }
    falhas.zerar(k)
    return abrir(c, u.id)
  })
  app.post('/conta', async c => {
    if (criacoes.cheio(ip(c))) return c.json({ erro: 'Muitas contas criadas deste endereço. Tente mais tarde.' }, 429)
    const d = E.conta.parse(await c.req.json()),
      senhaHash = await gerarHash(d.senha)
    criacoes.somar(ip(c))
    if (d.exemplo && opc.exemplo) {
      // Milhares de registros por conta: o limite é menor.
      if (exemplos.cheio(ip(c))) return c.json({ erro: 'Muitas contas com exemplo criadas deste endereço. Tente mais tarde.' }, 429)
      exemplos.somar(ip(c))
      return abrir(c, await opc.exemplo(b, { ...d, senhaHash }))
    }
    return abrir(c, (await b.tx(db => criarConta(db, { ...d, senhaHash }))).usuarioId)
  })
  if (opc.demo) app.post('/demonstracao', async c => abrir(c, await opc.demo!(b, E.demonstracao.parse(await c.req.json()).papel)))
  app.post('/sair', async c => {
    const t = getCookie(c, 'plantcore')
    if (t) await b.q('delete from sessoes where token_hash=$1', [hashToken(t)])
    deleteCookie(c, 'plantcore', { path: '/' })
    return c.json({ ok: true })
  })

  // ── Daqui em diante, só com sessão ──
  app.use(async (c, next) => {
    const t = getCookie(c, 'plantcore')
    const [u] = t
      ? await b.q(
          'select u.id,u.org_id,u.papel from sessoes s join usuarios u on u.id=s.usuario_id where s.token_hash=$1 and s.expira_em>now() and u.ativo',
          [hashToken(t)],
        )
      : []
    if (!u) return c.json({ erro: 'Entre para continuar.' }, 401)
    c.set('ctx', { orgId: u.org_id, usuarioId: u.id, papel: u.papel })
    await next()
  })
  app.get('/retrato', async c => {
    const ctx = c.get('ctx'),
      safra = c.req.query('safra'),
      tem = c.req.query('versao')
    c.header('cache-control', 'no-store')
    if (tem && tem === (await versaoRetrato(b, ctx, safra))) return c.json({ igual: true })
    return c.json(await retrato(b, ctx, safra))
  })
  app.get('/areas/:id/contornos', async c => {
    const id = c.req.param('id')
    if (!/^[0-9a-f-]{36}$/i.test(id)) return c.notFound()
    return c.json(
      await b.q(
        'select h.id,h.nome,h.geometria,h.area_ha "areaHa",h.em,u.nome usuario from areas_historico h left join usuarios u on u.id=h.usuario_id where h.org_id=$1 and h.area_id=$2 order by h.em desc limit 50',
        [c.get('ctx').orgId, id],
      ),
    )
  })

  app.post('/senha', async c => {
    const d = E.senha.parse(await c.req.json()),
      { usuarioId } = c.get('ctx'),
      [u] = await b.q('select senha_hash from usuarios where id=$1', [usuarioId])
    if (falhas.cheio(usuarioId)) return c.json({ erro: 'Muitas tentativas. Aguarde 10 minutos.' }, 429)
    if (!(await conferir(d.atual, u.senha_hash))) {
      falhas.somar(usuarioId)
      return c.json({ erro: 'A senha atual não confere.' }, 422)
    }
    await b.q('update usuarios set senha_hash=$2 where id=$1', [usuarioId, await gerarHash(d.nova)])
    await b.q('delete from sessoes where usuario_id=$1 and token_hash<>$2', [usuarioId, hashToken(getCookie(c, 'plantcore')!)])
    return c.json({ ok: true })
  })
  // ── Direitos do titular dos dados (LGPD): levar e apagar ──
  app.get('/exportar', async c => {
    const ctx = c.get('ctx')
    if (ctx.papel !== 'proprietario') return c.json({ erro: 'Só o proprietário pode exportar a conta.' }, 403)
    return c.json(await exportarConta(b, ctx.orgId), 200, {
      'cache-control': 'no-store',
      'content-disposition': 'attachment; filename="plantcore-dados.json"',
    })
  })
  app.post('/conta/excluir', async c => {
    const ctx = c.get('ctx'),
      d = E.excluirConta.parse(await c.req.json())
    if (ctx.papel !== 'proprietario') return c.json({ erro: 'Só o proprietário pode excluir a conta.' }, 403)
    if (falhas.cheio(ctx.usuarioId)) return c.json({ erro: 'Muitas tentativas. Aguarde 10 minutos.' }, 429)
    const [u] = await b.q('select u.senha_hash,o.nome from usuarios u join orgs o on o.id=u.org_id where u.id=$1', [ctx.usuarioId])
    if (d.empresa !== u.nome) return c.json({ erro: 'O nome da empresa não confere.' }, 422)
    if (!(await conferir(d.senha, u.senha_hash))) {
      falhas.somar(ctx.usuarioId)
      return c.json({ erro: 'A senha não confere.' }, 422)
    }
    await b.tx(db => apagarConta(db, ctx.orgId))
    deleteCookie(c, 'plantcore', { path: '/' })
    return c.json({ ok: true })
  })
  app.get('/auditoria', async c => {
    const ctx = c.get('ctx')
    if (!pode(ctx.papel, 'equipe')) return c.json({ erro: 'Seu perfil não permite esta ação.' }, 403)
    // Além de quem fez, mostra em que: o talhão, o produto, a máquina ou o documento.
    return c.json(
      await b.q(
        `select a.id,a.acao,a.em,u.nome usuario,x.oque from (select * from auditoria where org_id=$1 order by id desc limit 100) a
      left join usuarios u on u.id=a.usuario_id left join lateral (
        select o.titulo||', '||t.nome oque from operacoes o join areas t on t.id=o.area_id where o.org_id=$1 and o.id=a.entidade_id
        union all select t.nome from ocorrencias n join areas t on t.id=n.area_id where n.org_id=$1 and n.id=a.entidade_id
        union all select nome from areas where org_id=$1 and id=a.entidade_id union all select nome from fazendas where org_id=$1 and id=a.entidade_id
        union all select nome from maquinas where org_id=$1 and (id=a.entidade_id or id::text=a.dados->>'maquinaId')
        union all select nome from produtos where org_id=$1 and (id=a.entidade_id or id::text=a.dados->>'produtoId')
        union all select nome from silos where org_id=$1 and id=a.entidade_id union all select nome from documentos where org_id=$1 and id=a.entidade_id
        union all select nome from usuarios where org_id=$1 and id=a.entidade_id union all select nome from culturas where org_id=$1 and id=a.entidade_id
        union all select 'Safra '||nome from safras where org_id=$1 and id=a.entidade_id union all select comprador from contratos where org_id=$1 and id=a.entidade_id
        union all select descricao from lancamentos where org_id=$1 and id=a.entidade_id union all select 'Romaneio nº '||numero from cargas where org_id=$1 and id=a.entidade_id
        union all select replace(a.dados->>'mm','.',',')||' mm' where a.acao='chuva'
        limit 1) x on true order by a.id desc`,
        [ctx.orgId],
      ),
    )
  })

  app.post('/acao/:nome', async c => {
    const nome = c.req.param('nome') as NomeAcao,
      ctx = c.get('ctx')
    if (!Object.hasOwn(CONTRATO, nome)) return c.json({ erro: 'Ação desconhecida.' }, 404)
    const [perm, esquema] = CONTRATO[nome]
    if (![perm].flat().some(p => pode(ctx.papel, p))) return c.json({ erro: 'Seu perfil não permite esta ação.' }, 403)
    const dados = esquema.parse(await c.req.json()),
      chave = c.req.header('x-envio')
    if (chave && !/^[0-9a-f-]{36}$/i.test(chave)) return c.json({ erro: 'Identificador de envio inválido.' }, 400)
    return c.json(
      await b.tx(async db => {
        if (chave) {
          const novo = await db.q('insert into envios (org_id,chave) values ($1,$2) on conflict do nothing returning chave', [
            ctx.orgId,
            chave,
          ])
          if (!novo.length) return (await db.q('select resposta from envios where org_id=$1 and chave=$2', [ctx.orgId, chave]))[0].resposta
        }
        const { antes, ...r } = await (acoes[nome] as any)(db, ctx, dados)
        const { foto: _, senha: __, arquivo, ...log } = dados as any
        if (arquivo) log.arquivo = arquivo.nome
        await db.q('insert into auditoria (org_id,usuario_id,acao,entidade_id,dados) values ($1,$2,$3,$4,$5)', [
          ctx.orgId,
          ctx.usuarioId,
          nome,
          r.id ?? null,
          JSON.stringify(antes ? { ...log, antes } : log),
        ])
        if (chave) await db.q('update envios set resposta=$3 where org_id=$1 and chave=$2', [ctx.orgId, chave, JSON.stringify(r)])
        return r
      }),
    )
  })

  app.get('/fotos/:id', async c => {
    const id = c.req.param('id')
    if (!/^[0-9a-f-]{36}$/i.test(id)) return c.notFound()
    const [f] = await b.q('select tipo,dados from fotos where org_id=$1 and id=$2', [c.get('ctx').orgId, id])
    return f
      ? c.body(new Uint8Array(f.dados), 200, { 'content-type': f.tipo, 'cache-control': 'private, max-age=31536000, immutable' })
      : c.notFound()
  })
  app.get('/arquivos/:id', async c => {
    const id = c.req.param('id'),
      ctx = c.get('ctx')
    if (!/^[0-9a-f-]{36}$/i.test(id)) return c.notFound()
    if (!pode(ctx.papel, 'documentos')) return c.json({ erro: 'Seu perfil não permite abrir documentos.' }, 403)
    const [a] = await b.q('select nome,tipo,dados from arquivos where org_id=$1 and id=$2', [ctx.orgId, id])
    return a
      ? c.body(new Uint8Array(a.dados), 200, {
          'content-type': a.tipo,
          'content-disposition': `${c.req.query('baixar') ? 'attachment' : 'inline'}; filename*=UTF-8''${encodeURIComponent(a.nome)}`,
          'cache-control': 'private, no-store',
        })
      : c.notFound()
  })
  app.get('/clima', async c => {
    const lat = Number(c.req.query('lat')),
      lng = Number(c.req.query('lng'))
    if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return c.json({ erro: 'Local inválido.' }, 400)
    try {
      return c.json(await clima(lat, lng, c.req.query('fuso')))
    } catch (e) {
      console.warn(e)
      return c.json({ erro: 'A previsão do tempo não respondeu.' }, 502)
    }
  })
  app.get('/lugar', c => {
    const q = (c.req.query('q') ?? '').trim().slice(0, 80)
    return c.json(q.length < 3 ? [] : buscarMunicipio(q))
  })
  app.post('/ndvi/:fazenda', async c => {
    const f = c.req.param('fazenda')
    if (!/^[0-9a-f-]{36}$/i.test(f)) return c.notFound()
    try {
      return c.json(await atualizarNdvi(b, c.get('ctx').orgId, f))
    } catch (e) {
      console.warn(e)
      return c.json({ erro: 'O satélite não respondeu. Tente mais tarde.' }, 502)
    }
  })
  app.get('/ndvi/:cena/:z/:x/:y', async c => {
    const { cena, z, x, y } = c.req.param(),
      n = [z, x, y].map(Number)
    if (!CENA.test(cena) || !n.every(v => Number.isInteger(v) && v >= 0) || n[0] > 18) return c.notFound()
    try {
      return c.body(await ladrilhoNdvi(cena, n[0], n[1], n[2]), 200, {
        'content-type': 'image/png',
        'cache-control': 'private, max-age=604800',
      })
    } catch {
      return c.body(null, 404)
    }
  })
  return app
}
