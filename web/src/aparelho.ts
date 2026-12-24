// O que fica guardado no aparelho para usar sem internet.
// O armazenamento do navegador pode travar ou encher: aqui ele tem prazo para responder e nunca segura a tela.
import { del, get, set, update } from 'idb-keyval'

const comPrazo = <T>(p: Promise<T>, ms: number) =>
  new Promise<T>((ok, erro) => {
    const t = setTimeout(() => erro(new Error('O armazenamento do aparelho não respondeu.')), ms)
    p.then(ok, erro).finally(() => clearTimeout(t))
  })

/** Sem resposta, segue como se nada estivesse guardado. */
export const ler = <T>(chave: string) => comPrazo(get<T>(chave), 4_000).catch(() => undefined)
/** Para o que não pode se perder: quem chama fica sabendo se não deu para gravar. */
export const mudar = <T>(chave: string, f: (antes: T | undefined) => T) => comPrazo(update<T>(chave, f), 10_000)
/** Cópia da fazenda para abrir sem sinal. Se não couber, o aplicativo continua funcionando com internet. */
export const copiar = (chave: string, valor: unknown) => set(chave, valor).catch((e) => console.warn('A cópia da fazenda não coube no aparelho:', e))
export const apagar = (chave: string) => comPrazo(del(chave), 4_000).catch(() => undefined)
