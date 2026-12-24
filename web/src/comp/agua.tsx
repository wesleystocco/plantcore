// Água no solo de cada talhão, com sete dias à frente. Serve para decidir irrigação e para ver onde a seca aperta primeiro.
import { useMemo } from 'react'
import { Link } from 'react-router'
import { aguaNoSolo, type AguaTalhao, diasDeReserva, LIMITE_AGUA } from '../../../shared/agua.ts'
import { somarDias } from '../../../shared/regras.ts'
import { corArea, useDados, useIndice } from '../dados.tsx'
import { n0, plural, quando, semana } from '../formato.ts'
import type { Area } from '../tipos.ts'
import { Silhueta, useDica } from './base.tsx'
import { useClima } from './clima.tsx'

export interface LinhaAgua {
  t: Area
  a: AguaTalhao
  cultura: string
}
export function useAgua(): LinhaAgua[] {
  const { r } = useDados(),
    ix = useIndice(),
    { data: c } = useClima()
  return useMemo(() => {
    const dias = c?.agua
    if (!dias?.length) return []
    const chuvas = new Map<string, Map<string, number>>(),
      recente = somarDias(ix.hoje, -45)
    for (const x of r.chuvas) if (x.data >= dias[0].data) chuvas.set(x.fazendaId, (chuvas.get(x.fazendaId) ?? new Map()).set(x.data, x.mm))
    return ix.talhoes
      .flatMap(t => {
        const k = ix.atual.get(t.id)
        if (k?.situacao !== 'em_campo') return []
        const medida = chuvas.get(t.fazendaId),
          solo = r.solo.filter(s => s.areaId === t.id).sort((p, q) => q.data.localeCompare(p.data))[0],
          cultura = ix.cultura.get(k.culturaId)!.nome
        // Pluviômetro sem leitura há muito tempo não serve: nesse caso vale a chuva estimada.
        const a = aguaNoSolo({
          dias,
          hoje: ix.hoje,
          plantio: k.plantioReal ?? k.plantioPrevisto,
          colheita: k.colheitaPrevista,
          argila: solo?.argila,
          cultura,
          medida: medida && [...medida.keys()].some(d => d >= recente) ? medida : null,
        })
        return a ? [{ t, a, cultura }] : []
      })
      .sort((p, q) => p.a.hoje - q.a.hoje)
  }, [r, ix, c])
}

/** Chuva dos últimos dias: a do pluviômetro quando há leitura recente; senão, a estimada para o lugar. */
export function useChuva(fazendaId: string, dias: number): { mm: number; medida: boolean } | null {
  const { r } = useDados(),
    ix = useIndice(),
    { data: c } = useClima(),
    de = somarDias(ix.hoje, 1 - dias)
  const lidas = r.chuvas.filter(x => x.fazendaId === fazendaId)
  if (lidas.some(x => x.data >= somarDias(ix.hoje, -45) && x.data <= ix.hoje))
    return { mm: lidas.filter(x => x.data >= de && x.data <= ix.hoje).reduce((s, x) => s + x.mm, 0), medida: true }
  return c?.agua?.length
    ? { mm: c.agua.filter(d => d.data >= de && d.data <= ix.hoje).reduce((s, d) => s + d.chuva, 0), medida: false }
    : null
}

export const nivel = (p: number) => (p < 0.3 ? 'seco' : p < LIMITE_AGUA ? 'baixo' : p < 0.75 ? 'medio' : 'cheio')
export const NIVEIS_AGUA: [string, string][] = [
  ['cheio', 'cheio, acima de 75%'],
  ['medio', 'confortável'],
  ['baixo', 'planta começa a sentir'],
  ['seco', 'falta água'],
]

export function fraseAgua(a: AguaTalhao, hoje: string) {
  if (a.seca === hoje) return `Falta água: ${n0(a.lamina)} mm enchem a reserva`
  if (a.seca) return `Aperta ${quando(a.seca)}. ${n0(a.lamina)} mm repõem hoje`
  const d = diasDeReserva(a)
  return d ? `Aguenta ${plural(d, 'dia', 'dias')} sem chuva` : 'A chuva prevista segura'
}

/** Uma linha por talhão: quanto tem hoje e como fica nos próximos dias. */
export function QuadroAgua({ linhas }: { linhas: LinhaAgua[] }) {
  const ix = useIndice(),
    dica = useDica(),
    dias = linhas[0]?.a.previsao ?? []
  return (
    <div className="folha rola">
      <div className="agua">
        <div className="agua-linha agua-topo" aria-hidden>
          <span>Talhão</span>
          <span>Reserva hoje</span>
          <span className="agua-dias">
            {dias.map(d => (
              <i key={d.data}>{semana(d.data)}</i>
            ))}
          </span>
          <span>O que fazer</span>
        </div>
        {linhas.map(({ t, a, cultura }) => (
          <div className="agua-linha" key={t.id}>
            <Link to={`/talhao/${t.id}`} className="linha">
              <Silhueta area={t} cor={corArea(t, ix)} tam={30} />
              <span>
                <b>{t.nome}</b>
                <small>{cultura}</small>
              </span>
            </Link>
            <span
              className="agua-hoje"
              {...dica(`${n0(a.mm)} de ${n0(a.cabe)} mm ao alcance das raízes\nA lavoura gasta cerca de ${n0(a.consumo)} mm hoje`)}
            >
              <span className={`tanque ${nivel(a.hoje)}`} role="img" aria-label={`Reserva de água em ${n0(a.hoje * 100)}%`}>
                <i style={{ width: `${a.hoje * 100}%` }} />
              </span>
              <b>{n0(a.hoje * 100)}%</b>
            </span>
            <span className="agua-dias">
              {a.previsao.map(d => (
                <i
                  key={d.data}
                  className={nivel(d.p)}
                  data-dia={semana(d.data)}
                  {...dica(
                    `${quando(d.data)}: reserva em ${n0(d.p * 100)}%\n${d.chuva >= 0.5 ? `${n0(d.chuva)} mm de chuva prevista` : 'sem chuva prevista'}`,
                  )}
                >
                  {n0(d.p * 100)}
                </i>
              ))}
            </span>
            <span className={a.seca === ix.hoje ? 'neg' : ''}>{fraseAgua(a, ix.hoje)}</span>
          </div>
        ))}
      </div>
      <ul className="legenda legenda-linha">
        {NIVEIS_AGUA.map(([k, n]) => (
          <li key={k}>
            <i className={`ponto agua-${k}`} />
            <span>{n}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
