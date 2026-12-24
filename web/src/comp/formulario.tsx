import { Camera, Crosshair, FileUp, Plus, Trash2 } from 'lucide-react'
import { useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import type { NomeAcao } from '../../../server/acoes.ts'
import { corArea, useChave, useDados, useIndice } from '../dados.tsx'
import { fino, lerNumero, plural, qtd } from '../formato.ts'
import { BotaoSeguro, Gaveta, Silhueta } from './base.tsx'
import { fotoCultura, fotoInsumo, fotoMaquina, fotoServico } from './vidro.tsx'

type V = Record<string, any>
export interface Campo {
  k: string
  rotulo: string
  tipo?:
    | 'texto'
    | 'numero'
    | 'data'
    | 'escolha'
    | 'longo'
    | 'sim'
    | 'senha'
    | 'email'
    | 'talhoes'
    | 'insumos'
    | 'foto'
    | 'arquivo'
    | 'local'
    | 'cor'
  opcoes?: [string, string][]
  sufixo?: string
  dica?: ReactNode | ((v: V) => ReactNode)
  meia?: boolean
  opcional?: boolean
  quando?(v: V): boolean
  multiplos?: boolean
}
interface Props {
  acao: NomeAcao
  titulo: string
  sub?: ReactNode
  botao: string
  campos: Campo[]
  inicial?: V
  feito?: string | ((r: any, v: V) => string)
  fechar(): void
  montar?(v: V): V
  previa?(v: V): ReactNode
  apos?(r: any): void
  /** Botão de excluir, arquivar ou cancelar o que está sendo editado. */
  perigo?: { acao: NomeAcao; dados?: V; rotulo: string; confirmar: string; feito: string }
}

/** A foto no topo segue o que está sendo preenchido: trocar o tipo da máquina ou a cultura troca a imagem. */
function fotoDoAssunto(acao: NomeAcao, v: V, ix: ReturnType<typeof useIndice>): string | undefined {
  const daCultura = (id?: string) => {
    const c = ix.cultura.get(id ?? '')
    return c ? fotoCultura(c.nome) : 'cultura-outra'
  }
  const doInsumo = (id?: string) => fotoInsumo(ix.produto.get(id ?? '')?.categoria ?? 'Outros')
  if (/^fazenda/.test(acao)) return 'entrada'
  if (/^area/.test(acao)) return 'cadastros'
  if (/^safra/.test(acao)) return 'safras'
  if (/^cultivo/.test(acao)) return daCultura(v.culturaId)
  if (acao === 'encerrarCultivo') return daCultura(ix.cultivo.get(v.id)?.culturaId)
  if (/^operacao/.test(acao)) return fotoServico(v.tipo)
  if (/^produto/.test(acao)) return fotoInsumo(v.categoria || 'Outros')
  if (acao === 'entrada' || acao === 'ajuste') return doInsumo(v.produtoId)
  if (/^maquina/.test(acao)) return fotoMaquina(v as { nome: string; tipo: string; modelo: string })
  if (acao === 'abastecimento' || acao === 'manutencao') return fotoMaquina(ix.maquina.get(v.maquinaId))
  if (/^silo/.test(acao)) return 'silos'
  if (/^contrato/.test(acao)) return daCultura(v.culturaId)
  if (/^cultura/.test(acao)) return fotoCultura(v.nome)
  return (
    {
      carga: 'maquina-caminhao',
      entrega: 'silos',
      chuva: 'clima',
      ocorrencia: 'talhao',
      solo: 'insumo-corretivos',
      pessoa: 'maquina-trator-2',
      pessoaEditar: 'maquina-trator-2',
      documento: 'documentos',
      documentoEditar: 'documentos',
      lancamento: 'resultado',
      lancamentoEditar: 'resultado',
    } as Record<string, string>
  )[acao]
}

/** Todos os cadastros usam este formulário: valida, envia, guarda sem sinal e mostra o erro no lugar certo. */
export function Formulario({
  acao,
  titulo,
  sub,
  botao,
  campos,
  inicial = {},
  feito,
  fechar,
  montar = v => v,
  previa,
  apos,
  perigo,
}: Props) {
  const { enviar, avisar } = useDados(),
    [erro, setErro] = useState(''),
    [enviando, setEnviando] = useState(false),
    alerta = useRef<HTMLDivElement>(null),
    [mexeu, setMexeu] = useState(false)
  const chave = useChave(),
    ix = useIndice()
  const mostrar = (x: unknown) => {
    setErro((x as Error).message)
    requestAnimationFrame(() => alerta.current?.scrollIntoView({ block: 'nearest' }))
  }
  const [v, setV] = useState<V>(() =>
    Object.fromEntries(
      campos.map(c => {
        const i = inicial[c.k]
        return [
          c.k,
          c.tipo === 'numero'
            ? i == null
              ? ''
              : typeof i === 'number'
                ? String(Math.round(i * 100) / 100).replace('.', ',')
                : i
            : (i ?? (c.tipo === 'talhoes' || c.tipo === 'insumos' ? [] : c.tipo === 'sim' ? false : c.tipo === 'local' ? null : '')),
        ]
      }),
    ),
  )
  // Campo de meia linha que ficou sem par ocupa a linha toda, em vez de deixar um buraco ao lado.
  let par = false
  const visiveis = campos
    .filter(c => !c.quando || c.quando(v))
    .map((c, i, l) => {
      if (!c.meia) par = false
      else if (par) par = false
      else if (l[i + 1]?.meia) par = true
      else return { ...c, meia: false }
      return c
    })
  const ler = () => {
    const o: V = { ...Object.fromEntries(Object.entries(inicial).filter(([k]) => !campos.some(c => c.k === k))) }
    for (const c of visiveis) {
      let x = v[c.k]
      if (c.tipo === 'numero') {
        x = lerNumero(String(x))
        if (Number.isNaN(x)) throw new Error(`Confira o número em "${c.rotulo}".`)
      }
      if (c.tipo === 'insumos')
        x = x
          .filter((i: any) => i.produtoId)
          .map((i: any) => {
            const d = lerNumero(String(i.doseHa))
            if (!d || d <= 0) throw new Error('Informe a dose de cada insumo.')
            return { produtoId: i.produtoId, doseHa: d }
          })
      if (typeof x === 'string') x = x.trim()
      if (x === '' || x === null || (c.tipo === 'talhoes' && !x.length)) {
        if (!c.opcional) throw new Error(c.tipo === 'talhoes' ? 'Escolha pelo menos um talhão.' : `Preencha "${c.rotulo}".`)
        x = c.tipo === 'texto' || c.tipo === 'longo' || !c.tipo ? undefined : null
      }
      if (c.tipo === 'local') {
        o.lng = x?.lng ?? null
        o.lat = x?.lat ?? null
      } else o[c.k] = x
    }
    return o
  }
  let parcial: V = {}
  try {
    parcial = ler()
  } catch {
    parcial = Object.fromEntries(
      Object.entries(v).map(([k, x]) => [k, campos.find(c => c.k === k)?.tipo === 'numero' ? lerNumero(String(x)) || 0 : x]),
    )
  }
  const enviarForm = async (e: FormEvent) => {
    e.preventDefault()
    if (enviando) return
    setErro('')
    setEnviando(true)
    try {
      const o = ler(),
        dados = montar({ ...inicial, ...o }),
        r = await enviar(acao, dados as any, titulo, chave(dados))
      if (!r?.naFila && feito) avisar(typeof feito === 'string' ? feito : feito(r, o))
      fechar()
      apos?.(r)
    } catch (x) {
      mostrar(x)
      setEnviando(false)
    }
  }
  return (
    <Gaveta titulo={titulo} sub={sub} fechar={fechar} travada={mexeu} foto={fotoDoAssunto(acao, { ...inicial, ...v }, ix)}>
      <form onSubmit={enviarForm} noValidate style={{ display: 'contents' }}>
        <div className="meio">
          <div className="campos">
            {visiveis.map(c => (
              <CampoForm
                key={c.k}
                c={c}
                v={v[c.k]}
                mudar={x => {
                  setMexeu(true)
                  setV(a => ({ ...a, [c.k]: x }))
                }}
                todos={{ ...inicial, ...v }}
              />
            ))}
            {previa?.(parcial)}
            <div ref={alerta} role="alert" style={{ gridColumn: '1 / -1' }}>
              {erro && <p className="recado erro">{erro}</p>}
            </div>
            {perigo && (
              <div style={{ gridColumn: '1 / -1', paddingTop: 6 }}>
                <BotaoSeguro
                  confirmar={perigo.confirmar}
                  fazer={async () => {
                    try {
                      await enviar(perigo.acao, perigo.dados ?? { id: inicial.id }, perigo.rotulo)
                      avisar(perigo.feito)
                      fechar()
                    } catch (x) {
                      mostrar(x)
                    }
                  }}
                >
                  {perigo.rotulo}
                </BotaoSeguro>
              </div>
            )}
          </div>
        </div>
        <footer>
          <button className="bt" disabled={enviando}>
            {enviando ? 'Salvando' : botao}
          </button>
          <button type="button" className="bt claro" onClick={fechar}>
            Cancelar
          </button>
        </footer>
      </form>
    </Gaveta>
  )
}

function CampoForm({ c, v, mudar, todos }: { c: Campo; v: any; mudar(x: any): void; todos: V }) {
  const id = useId(),
    { r } = useDados(),
    ix = useIndice(),
    cls = `campo ${c.meia ? 'meio-campo' : ''}`,
    ajuda = typeof c.dica === 'function' ? c.dica(todos) : c.dica,
    dica = ajuda && <small id={id + 'd'}>{ajuda}</small>
  const base = {
    id,
    className: 'entrada',
    value: v ?? '',
    'aria-describedby': c.dica ? id + 'd' : undefined,
    onChange: (e: any) => mudar(e.target.value),
  }
  const rot = (
    <label htmlFor={id}>
      {c.rotulo}
      {c.opcional && <small style={{ fontWeight: 400 }}> (opcional)</small>}
    </label>
  )
  if (c.tipo === 'talhoes') {
    const marca = (x: string) => mudar(c.multiplos === false ? [x] : v.includes(x) ? v.filter((y: string) => y !== x) : [...v, x])
    const ha = ix.talhoes.filter(t => v.includes(t.id)).reduce((s, t) => s + t.areaHa, 0)
    return (
      <fieldset className={cls}>
        <legend>{c.rotulo}</legend>
        <div className="escolhe-talhao">
          {ix.talhoes.map(t => {
            const s = v.includes(t.id)
            return (
              <button key={t.id} type="button" aria-pressed={s} onClick={() => marca(t.id)}>
                <Silhueta area={t} cor={s ? '#f2cf3a' : corArea(t, ix)} tam={30} />
                <span>
                  {t.nome}
                  <small style={{ display: 'block' }}>{fino(t.areaHa)} ha</small>
                </span>
              </button>
            )
          })}
        </div>
        <small>
          {v.length ? `${plural(v.length, 'escolhido', 'escolhidos')}, ${fino(ha)} ha` : 'Toque nos talhões.'}
          {c.multiplos !== false && ix.talhoes.length > 1 && (
            <>
              {' '}
              <button
                type="button"
                style={{ textDecoration: 'underline' }}
                onClick={() => mudar(v.length === ix.talhoes.length ? [] : ix.talhoes.map(t => t.id))}
              >
                {v.length === ix.talhoes.length ? 'Limpar' : 'Escolher todos'}
              </button>
            </>
          )}
        </small>
      </fieldset>
    )
  }
  if (c.tipo === 'insumos') {
    const ha = ix.talhoes.filter(t => todos.areaIds?.includes(t.id)).reduce((s, t) => s + t.areaHa, 0)
    const por = (i: number, x: V) => mudar(v.map((a: V, j: number) => (i === j ? { ...a, ...x } : a)))
    return (
      <fieldset className={cls}>
        <legend>{c.rotulo}</legend>
        {v.map((i: V, k: number) => {
          const p = ix.produto.get(i.produtoId),
            d = lerNumero(String(i.doseHa ?? '')) || 0,
            usa = d * ha
          return (
            <div key={k} style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr) 124px 42px', gap: 8 }}>
              <select className="entrada" aria-label="Produto" value={i.produtoId} onChange={e => por(k, { produtoId: e.target.value })}>
                <option value="">Produto</option>
                {r.produtos.map(p => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
              <div className="com-sufixo">
                <input
                  className="entrada"
                  inputMode="decimal"
                  aria-label="Dose por hectare"
                  value={i.doseHa}
                  onChange={e => por(k, { doseHa: e.target.value })}
                />
                <span>{p?.unidade ?? ''}/ha</span>
              </div>
              <button
                type="button"
                className="redondo"
                aria-label="Remover insumo"
                onClick={() => mudar(v.filter((_: V, j: number) => j !== k))}
              >
                <Trash2 size={17} />
              </button>
              {p && usa > 0 && (
                <small style={{ gridColumn: '1 / -1' }}>
                  Vai usar {qtd(usa, p.unidade)}. Em estoque: {qtd(p.saldo, p.unidade)}
                  {usa > p.saldo && <b className="neg">, faltam {qtd(usa - p.saldo, p.unidade)}</b>}.
                </small>
              )}
            </div>
          )
        })}
        <button
          type="button"
          className="bt claro p"
          style={{ justifySelf: 'start' }}
          onClick={() => mudar([...v, { produtoId: '', doseHa: '' }])}
        >
          <Plus size={16} />
          Adicionar insumo
        </button>
      </fieldset>
    )
  }
  if (c.tipo === 'foto') return <CampoFoto c={c} v={v} mudar={mudar} />
  if (c.tipo === 'arquivo') return <CampoArquivo c={c} v={v} mudar={mudar} />
  if (c.tipo === 'local') return <CampoLocal c={c} v={v} mudar={mudar} />
  if (c.tipo === 'sim')
    return (
      <div className={cls}>
        <label className="linha" style={{ fontWeight: 400, alignItems: 'flex-start' }}>
          <input
            type="checkbox"
            checked={!!v}
            onChange={e => mudar(e.target.checked)}
            style={{ width: 20, height: 20, accentColor: 'var(--folha)' }}
          />
          <span>
            {c.rotulo}
            {ajuda && <small style={{ display: 'block' }}>{ajuda}</small>}
          </span>
        </label>
      </div>
    )
  if (c.tipo === 'escolha')
    return (
      <div className={cls}>
        {rot}
        <select {...base}>
          <option value="">{c.opcional ? 'Nenhum' : 'Escolha'}</option>
          {c.opcoes!.map(([k, n]) => (
            <option key={k} value={k}>
              {n}
            </option>
          ))}
        </select>
        {dica}
      </div>
    )
  if (c.tipo === 'longo')
    return (
      <div className={cls}>
        {rot}
        <textarea {...base} />
        {dica}
      </div>
    )
  if (c.tipo === 'numero')
    return (
      <div className={cls}>
        {rot}
        <div className="com-sufixo">
          <input {...base} inputMode="decimal" autoComplete="off" />
          {c.sufixo && <span>{c.sufixo}</span>}
        </div>
        {dica}
      </div>
    )
  return (
    <div className={cls}>
      {rot}
      <input
        {...base}
        type={{ data: 'date', senha: 'password', email: 'email', cor: 'color' }[c.tipo as string] ?? 'text'}
        autoComplete={c.tipo === 'senha' ? 'new-password' : 'off'}
      />
      {dica}
    </div>
  )
}
/** Reduz para no máximo 2560 px no lado maior: nítida para diagnóstico e leve para o sinal do campo. */
async function reduzirFoto(f: File) {
  const b = await createImageBitmap(f),
    e = Math.min(1, 2560 / Math.max(b.width, b.height)),
    c = document.createElement('canvas')
  c.width = Math.round(b.width * e)
  c.height = Math.round(b.height * e)
  c.getContext('2d')!.drawImage(b, 0, 0, c.width, c.height)
  return { url: c.toDataURL('image/jpeg', 0.9), menor: Math.max(b.width, b.height) }
}
function CampoFoto({ c, v, mudar }: { c: Campo; v: any; mudar(x: any): void }) {
  const id = useId(),
    [m, setM] = useState('')
  return (
    <div className="campo">
      <label htmlFor={id}>
        {c.rotulo}
        <small style={{ fontWeight: 400 }}> (opcional)</small>
      </label>
      {v && <img src={v} alt="Foto escolhida" style={{ width: '100%', maxHeight: 240, objectFit: 'cover', borderRadius: 14 }} />}
      <label className="bt claro" style={{ justifySelf: 'start', cursor: 'pointer' }}>
        <Camera size={18} />
        {v ? 'Trocar foto' : 'Tirar ou escolher foto'}
        <input
          id={id}
          className="so-leitor"
          type="file"
          accept="image/*"
          capture="environment"
          onChange={async e => {
            const f = e.target.files?.[0]
            if (!f) return
            try {
              const r = await reduzirFoto(f)
              mudar(r.url)
              setM(r.menor < 1000 ? 'Esta foto tem resolução baixa. Se puder, tire outra mais de perto.' : '')
            } catch {
              setM('Não foi possível abrir esta imagem.')
            }
          }}
        />
      </label>
      {m && <small className="neg">{m}</small>}
    </div>
  )
}
const lerArquivo = (f: File) =>
  new Promise<string>((ok, falha) => {
    const l = new FileReader()
    l.onload = () => ok(l.result as string)
    l.onerror = () => falha(l.error)
    l.readAsDataURL(f)
  })
/** PDF ou foto do papel. A foto do celular é reduzida para 2560 px, que continua legível. */
function CampoArquivo({ c, v, mudar }: { c: Campo; v: { nome: string; dados: string } | null; mudar(x: any): void }) {
  const id = useId(),
    [m, setM] = useState('')
  const pegar = async (f?: File) => {
    if (!f) return
    setM('')
    if (f.size > 10 * 1024 * 1024 && !f.type.startsWith('image/')) return setM('O arquivo passa de 10 MB. Salve o PDF em tamanho menor.')
    try {
      mudar(
        f.type.startsWith('image/')
          ? { nome: f.name.replace(/\.\w+$/, '') + '.jpg', dados: (await reduzirFoto(f)).url }
          : { nome: f.name, dados: await lerArquivo(f) },
      )
    } catch {
      setM('Não foi possível abrir este arquivo.')
    }
  }
  return (
    <div className="campo">
      <label htmlFor={id}>
        {c.rotulo}
        {c.opcional && <small style={{ fontWeight: 400 }}> (opcional)</small>}
      </label>
      {v?.dados.startsWith('data:image/') && (
        <img src={v.dados} alt="" style={{ width: '100%', maxHeight: 220, objectFit: 'cover', borderRadius: 14 }} />
      )}
      <label className="bt claro" style={{ justifySelf: 'start', cursor: 'pointer', maxWidth: '100%' }}>
        <FileUp size={18} />
        <span className="corta">{v?.nome ?? 'Escolher PDF ou foto'}</span>
        <input
          id={id}
          className="so-leitor"
          type="file"
          accept="application/pdf,image/jpeg,image/png,image/webp"
          onChange={e => void pegar(e.target.files?.[0])}
        />
      </label>
      {m && (
        <small className="neg" role="alert">
          {m}
        </small>
      )}
    </div>
  )
}
function CampoLocal({ c, v, mudar }: { c: Campo; v: any; mudar(x: any): void }) {
  const [m, setM] = useState('')
  const pegar = () => {
    setM('Buscando o GPS')
    navigator.geolocation?.getCurrentPosition(
      p => {
        mudar({ lng: +p.coords.longitude.toFixed(6), lat: +p.coords.latitude.toFixed(6) })
        setM(`Local marcado, precisão de ${Math.round(p.coords.accuracy)} m.`)
      },
      () => setM('O GPS não respondeu. Confira a permissão de localização.'),
      { enableHighAccuracy: true, timeout: 15_000 },
    )
  }
  return (
    <div className="campo">
      <span style={{ fontSize: 14, fontWeight: 500 }}>{c.rotulo}</span>
      <button type="button" className="bt claro" style={{ justifySelf: 'start' }} onClick={pegar}>
        <Crosshair size={18} />
        {v ? 'Atualizar local' : 'Usar minha localização'}
      </button>
      <small role="status">{m || (v ? 'Local marcado no mapa.' : 'Sem isso, o ponto fica no centro do talhão.')}</small>
    </div>
  )
}
