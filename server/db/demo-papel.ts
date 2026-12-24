// PDF de uma página para a demonstração ter arquivos de verdade para abrir. Todos dizem que são de exemplo.
import { AREAS_DEMO } from './demo-areas.ts'

const pontos = AREAS_DEMO.flatMap(a => a.px),
  [x0, x1] = [0, 1].map(k => (k ? Math.max : Math.min)(...pontos.map(p => p[0]))),
  [y0, y1] = [0, 1].map(k => (k ? Math.max : Math.min)(...pontos.map(p => p[1])))
const ALTO = 470,
  escala = Math.min(499 / (x1 - x0), ALTO / (y1 - y0)),
  folga = (499 - (x1 - x0) * escala) / 2

/** Desenha a fazenda inteira com as áreas do documento em destaque. */
export function papelDemo(titulo: string, linhas: readonly string[], areas: readonly string[]) {
  const esc = (s: string) => s.replace(/[\\()]/g, '\\$&'),
    ponto = ([x, y]: readonly number[]) => `${(48 + folga + (x - x0) * escala).toFixed(1)} ${(70 + (y1 - y) * escala).toFixed(1)}`
  const texto = (fonte: string, tam: number, cor: string, x: number, y: number, s: string) =>
    `BT /${fonte} ${tam} Tf ${cor} rg ${x} ${y} Td (${esc(s)}) Tj ET`
  const corpo = [
    '0.13 0.34 0.21 rg 0 794 595 48 re f',
    texto('F2', 13, '1 1 1', 48, 812, 'Exemplo da demonstração do Plantcore, sem valor legal'),
    texto('F2', titulo.length > 40 ? 19 : 25, '0.1 0.17 0.12', 48, 738, titulo),
    texto('F1', 13, '0.35 0.42 0.38', 48, 708, 'Fazenda Santa Maria, propriedade fictícia'),
    ...linhas.map((l, i) => texto('F1', 13, '0.2 0.26 0.22', 48, 676 - i * 21, l)),
    ...AREAS_DEMO.map(
      a =>
        `${areas.includes(a.nome) ? '0.17 0.55 0.3' : '0.9 0.93 0.9'} rg 1 1 1 RG 2 w ${a.px.map((p, i) => `${ponto(p)} ${i ? 'l' : 'm'}`).join(' ')} b`,
    ),
  ].join('\n')
  const fonte = (n: string) => `<< /Type /Font /Subtype /Type1 /BaseFont /${n} /Encoding /WinAnsiEncoding >>`
  const partes = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 4 0 R >>',
    `<< /Length ${corpo.length} >>\nstream\n${corpo}\nendstream`,
    fonte('Helvetica'),
    fonte('Helvetica-Bold'),
  ]
  let s = '%PDF-1.4\n'
  const inicio = partes.map((p, i) => {
      const n = s.length
      s += `${i + 1} 0 obj\n${p}\nendobj\n`
      return n
    }),
    fim = s.length
  s += `xref\n0 ${partes.length + 1}\n0000000000 65535 f \n${inicio.map(n => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}trailer\n<< /Size ${partes.length + 1} /Root 1 0 R >>\nstartxref\n${fim}\n%%EOF`
  return `data:application/pdf;base64,${Buffer.from(s, 'latin1').toString('base64')}`
}
