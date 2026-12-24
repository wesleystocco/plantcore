// Achar a fazenda no mapa: município, coordenada ou o GPS do aparelho.
import { useQuery } from '@tanstack/react-query'
import { Crosshair, LocateFixed, MapPin } from 'lucide-react'
import { useEffect, useState } from 'react'
import { lerCoordenada } from '../../../shared/coordenada.ts'
import { api } from '../dados.tsx'

export interface Lugar {
  nome: string
  uf: string
  municipio: string
  lat: number
  lng: number
}
export const lugares = (q: string) => api<Lugar[]>(`/lugar?q=${encodeURIComponent(q)}`)

export function BuscaLugar({ ir, gps }: { ir(lng: number, lat: number, zoom: number): void; gps(): void }) {
  const [texto, setTexto] = useState(''),
    [q, setQ] = useState(''),
    coordenada = lerCoordenada(texto)
  useEffect(() => {
    const t = setTimeout(() => setQ(texto.trim()), 350)
    return () => clearTimeout(t)
  }, [texto])
  const { data, error, isFetching } = useQuery({
    queryKey: ['lugar', q.toLowerCase()],
    queryFn: () => lugares(q),
    enabled: q.length > 2 && !coordenada,
    staleTime: Infinity,
    retry: 1,
  })
  const achados = coordenada || q.length < 3 ? [] : (data ?? []).slice(0, 5)
  const primeiro = () => {
    if (coordenada) ir(coordenada.lng, coordenada.lat, 15)
    else if (achados[0]) ir(achados[0].lng, achados[0].lat, 12)
  }
  return (
    <form
      className="busca-lugar"
      role="search"
      onSubmit={e => {
        e.preventDefault()
        primeiro()
      }}
    >
      <label htmlFor="lugar">Onde fica a fazenda</label>
      <div className="busca-lugar-campo">
        <input
          id="lugar"
          type="search"
          className="entrada"
          placeholder="Município ou coordenada"
          autoComplete="off"
          value={texto}
          onChange={e => setTexto(e.target.value)}
        />
        <button type="button" onClick={gps} aria-label="Usar minha localização" title="Usar minha localização">
          <LocateFixed size={19} strokeWidth={1.7} />
        </button>
      </div>
      <div role="status">
        {coordenada ? (
          <ul>
            <li>
              <button type="button" onClick={primeiro}>
                <Crosshair size={17} strokeWidth={1.7} aria-hidden />
                Ir para {coordenada.lat.toFixed(4).replace('.', ',')}, {coordenada.lng.toFixed(4).replace('.', ',')}
              </button>
            </li>
          </ul>
        ) : achados.length ? (
          <ul>
            {achados.map(l => (
              <li key={`${l.lat},${l.lng}`}>
                <button type="button" onClick={() => ir(l.lng, l.lat, 12)}>
                  <MapPin size={17} strokeWidth={1.7} aria-hidden />
                  <span>
                    {[l.nome, l.uf].filter(Boolean).join(', ')}
                    {l.municipio && <small>{l.municipio}</small>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          q.length > 2 &&
          !isFetching && (
            <p className="fraco">
              {error
                ? 'Sem internet para buscar. Use a coordenada ou aproxime no mapa.'
                : 'Nenhum lugar com esse nome. Tente o município ou cole a coordenada do Google Maps.'}
            </p>
          )
        )}
      </div>
    </form>
  )
}
