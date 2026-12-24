// Medições de vigor pelo satélite: o pedido e a escala de cor, usados no mapa e na página do talhão.
import { useState } from 'react'
import { api, useDados } from '../dados.tsx'
import { plural } from '../formato.ts'

/** Busca as passagens novas de uma propriedade ou, sem escolha, de todas. */
export function useSatelite() {
  const { r, fazenda, recarregar, avisar } = useDados(),
    [buscando, setBuscando] = useState(false)
  const buscar = async (fazendaId?: string) => {
    setBuscando(true)
    try {
      let novas = 0
      for (const id of fazendaId ? [fazendaId] : fazenda ? [fazenda.id] : r.fazendas.map(f => f.id))
        novas += (await api<{ novas: number }>(`/ndvi/${id}`, {})).novas
      await recarregar()
      avisar(novas ? `${plural(novas, 'medição nova', 'medições novas')} do satélite.` : 'Nenhuma passagem nova sem nuvens.')
    } catch (e) {
      avisar(
        e instanceof DOMException ? 'O satélite está demorando. As medições continuam chegando em segundo plano.' : (e as Error).message,
      )
    } finally {
      setBuscando(false)
    }
  }
  return { buscando, buscar }
}

export const EscalaVigor = ({ pontas = ['0,20', '0,95'] }: { pontas?: [string, string] }) => (
  <span className="escala-vigor">
    {pontas[0]} <i className="degrade" /> {pontas[1]}
  </span>
)
