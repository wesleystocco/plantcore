import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
const sc = promisify(scrypt) as (s: string, sal: Buffer, n: number) => Promise<Buffer>
export async function gerarHash(senha: string) {
  const sal = randomBytes(16)
  return `${sal.toString('hex')}:${(await sc(senha, sal, 64)).toString('hex')}`
}
const FALSO = `${'00'.repeat(16)}:${'00'.repeat(64)}`
/** Sempre calcula o hash, mesmo sem usuário, para o tempo de resposta não revelar quais e-mails existem. */
export async function conferir(senha: string, hash: string | null | undefined) {
  const [sal, h] = (hash ?? FALSO).split(':')
  return timingSafeEqual(await sc(senha, Buffer.from(sal, 'hex'), 64), Buffer.from(h, 'hex')) && !!hash
}
export const novoToken = () => randomBytes(32).toString('base64url')
export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex')
