// Gerado das fotos: cinco tons de cima a baixo, pintados enquanto a foto em alta definição chega.
const TONS: Record<string, string> = {
  cadastros: '88842c6a6f11627c0d4f690e415811',
  clima: '716e7055535945484c556723394d0e',
  colheita: '7abcf2ae9569ad7e39966c2588621c',
  'cultura-algodao': 'e2ccb1ba88589d6e48947055977762',
  'cultura-arroz': '9c7d2da18131a2812f9e7e2a8a6f22',
  'cultura-aveia': '734d237854247a5826735423684a1d',
  'cultura-batata': '5b5651645a506f63526a5f4f5f5950',
  'cultura-cafe': '747c654a512c4f552c575c2f4f642d',
  'cultura-cana': 'b9c9ceb3925b8e6f397b622e695627',
  'cultura-canola': '1928075253067874056b6c075a6610',
  'cultura-feijao': '617a1f6e81277388316b832d677d23',
  'cultura-girassol': 'b8c3ccd1bf9e8d7222705409583f06',
  'cultura-horta': '8da1945c82136b7d176e7123697025',
  'cultura-laranja': '3696a35982675f5c2b635923696c29',
  'cultura-milho': '525d3c555629665e2672642c615631',
  'cultura-outra': 'f3efe9b8aa4d77732d6f61336b5b31',
  'cultura-pastagem': 'a7b3b9787477ad9a9484806c797b5c',
  'cultura-soja': '748260868c5e7780496c764a626a4c',
  'cultura-tomate': '37532d57562554572c4e633a5d6d42',
  'cultura-trigo': '809a73728a636079554c673f3e5937',
  'cultura-uva': '6f817b6c7564474d2b585c2e686a31',
  documentos: '504f395054365357364f5132414127',
  entrada: '285e271e48264f5e3d72734d4c6e38',
  estoque: '4b4b5268666b7d7a7e7c7a7e67666a',
  'insumo-corretivos': '8e7d74ab9b92cdbfb8cabdb7afa8a2',
  'insumo-defensivos': '2a74c75596d495a8bb7b733a878328',
  'insumo-fertilizantes': 'b3b3aeb3b4aebebfbbb9bab6c1c2be',
  'insumo-outros': '3d7c785f70676772696a746b5c645a',
  'insumo-sementes': 'a88861ad8c62a9885fac895da8865a',
  'lavoura-canola': '202d075555067974056d6e0758630f',
  'lavoura-milho': '809dc28b9e8f576c163f540a354409',
  'lavoura-trigo': '7f9871718962617a554d6840405a38',
  'maquina-caminhao': '5f8ac97b9ed38ca0bb878b8d857e72',
  'maquina-colheitadeira': 'd6ad9ac29e89b4886abf9572be9875',
  'maquina-distribuidor': '3f79b482a3c8857f8b756e6c665037',
  'maquina-outra': 'c3c4dca194927a5a3aa37643a1753b',
  'maquina-plantadeira': 'd9e3f5d2dae884857b6f5f4c766554',
  'maquina-pulverizador': 'cfe0f5c7cada8d837c95a6197d8d05',
  'maquina-trator': 'a2bade94b8e07a7e8384644d9c846a',
  'maquina-trator-2': '6092df7698cc757265a08347957a3e',
  maquinas: 'eaf3fcabb2a3786c47a88c6dc3a07c',
  operacoes: 'dad9db82967544631b3d561d334e17',
  painel: '182c13192e15192e191a31181a3417',
  resultado: 'eedcd5dabda4b58f68835030592411',
  safras: '4464443f5b3c3e57393b563c3e5e42',
  silos: 'fffffeae967a5c564b464e51364045',
  talhao: 'cececb787c60686a4941492e253325',
}
/** Fundo com as cores da foto. Não é uma versão menor dela: é só cor. */
export const tomDaFoto = (nome: string) => {
  const t = TONS[nome]
  return t
    ? {
        background: `linear-gradient(${t
          .match(/.{6}/g)!
          .map(c => '#' + c)
          .join(',')})`,
      }
    : undefined
}
