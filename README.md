# Plantcore

Gestão da fazenda inteira a partir do mapa. Cada talhão reúne o que foi plantado, aplicado, gasto, colhido e vendido, no computador e no celular, mesmo sem sinal no campo.

![Tela da fazenda, com os talhões sobre a imagem de satélite](docs/fazenda.jpg)

Funciona do sítio de meio hectare à fazenda com várias propriedades, e não depende de drone, sensor nem máquina conectada. Basta desenhar a área ou importar o mapa que já existe.

## Rodar no computador

Precisa do [Node.js 24](https://nodejs.org).

```bash
npm install
npm run dev
```

Abra `http://localhost:5173` e toque em **Ver fazenda de demonstração**. Não é preciso instalar banco de dados: ele roda embutido, na pasta `dados`. Para começar do zero, pare o servidor e apague essa pasta.

Na demonstração, o menu da conta (o círculo com as iniciais) tem **Ver a fazenda como**, que mostra o sistema pelos olhos de cada função: proprietário, gerente, agrônomo, almoxarife, operador e financeiro.

## O que tem em cada tela

| Tela           | O que faz                                                                                                                                                              |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Fazenda**    | Mapa com relevo e talhões coloridos por cultura, vigor, tarefas ou margem. Desenha áreas, importa KML, KMZ, GeoJSON e Shapefile (.zip) e exporta KML e GeoJSON.        |
| **Painel**     | Resumo do dia: dinheiro da safra, área por cultura, equipe, tempo, vigor e o que precisa de atenção.                                                                   |
| **Safra**      | Ocupação de cada talhão no ano, com mais de um cultivo por safra, meta, rotação de culturas e tempo de terra coberta.                                                  |
| **Talhão**     | A ficha completa: linha da safra, água no solo, vigor por satélite, análise de solo, ocorrências, custo, margem e histórico. Gera o caderno de campo para imprimir.    |
| **Operações**  | Ordem de serviço do planejamento à validação, com dose, máquina, responsável e melhor horário para pulverizar. Concluir dá baixa no estoque e lança o custo no talhão. |
| **Estoque**    | Insumos por lote e validade, baixa pelo que vence primeiro, previsão do que vai faltar e leitura do XML da nota do fornecedor.                                         |
| **Máquinas**   | Horímetro, abastecimento, revisões e custo por hora.                                                                                                                   |
| **Colheita**   | Pesagem com desconto de umidade e impureza, silos, contratos e entregas.                                                                                               |
| **Resultado**  | Margem por talhão, orçado e gasto, contas a pagar e a receber, e simulação de preço e produtividade.                                                                   |
| **Clima**      | Previsão no ponto da lavoura, janela de pulverização, chuva medida e reserva de água de cada talhão.                                                                   |
| **Documentos** | Arquivos da fazenda com aviso de vencimento.                                                                                                                           |
| **Cadastros**  | Propriedades, safras, culturas, equipe, registro de atividades e saída de todos os dados.                                                                              |

![Talhão com contorno destacado, dados do cultivo e linha da safra](docs/talhao.jpg)

|                                           |                                  |
| ----------------------------------------- | -------------------------------- |
| ![Painel](docs/painel.jpg)                | ![Operações](docs/operacoes.jpg) |
| ![Colheita e silos](docs/colheita.jpg)    | ![Máquinas](docs/maquinas.jpg)   |
| ![Resultado da safra](docs/resultado.jpg) | ![Clima](docs/clima.jpg)         |

### No celular

![Quatro telas no celular: fazenda, painel, operações e talhão](docs/celular.jpg)

Abra o endereço no navegador do telefone e escolha **Adicionar à tela inicial**. Depois disso o Plantcore abre como aplicativo. Sem sinal, dá para consultar tudo o que já foi carregado e também iniciar e concluir operações, registrar ocorrência, chuva e abastecimento e pesar carga. O envio acontece sozinho quando a internet volta.

## Publicar

### Na Render

O arquivo [`render.yaml`](render.yaml) já descreve o servidor e o banco. No painel da Render, escolha **New**, depois **Blueprint**, e aponte para este repositório.

Os planos gratuitos servem para mostrar o sistema, não para guardar dados de cliente: o servidor dorme depois de 15 minutos parado e o banco gratuito vence em 30 dias. Para vender, troque os dois `plan` por planos pagos e `DEMO` por `"0"`.

### Em outro servidor

Com Node.js 24 e um PostgreSQL:

```bash
npm ci --include=dev
npm run build
NODE_ENV=production DATABASE_URL=postgres://usuario:senha@servidor/banco npm start
```

As tabelas são criadas na primeira vez que o servidor liga. Coloque o servidor atrás de https, que o login exige, e informe em `CABECALHO_IP` o cabeçalho que o seu proxy preenche com o endereço do visitante (`x-real-ip` no Nginx). Depois de cada `npm run build`, reinicie o servidor.

**Cópia de segurança:** use a do provedor do PostgreSQL ou o `pg_dump`. No banco embutido, pare o servidor e copie a pasta `dados`.

## Configuração

Tudo é opcional no computador. Copie `.env.example` para `.env` e preencha só o que precisar.

| Variável            | Para que serve                                                                                                  |
| ------------------- | --------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`      | Endereço do PostgreSQL. Sem ela, usa o banco embutido.                                                          |
| `PASTA_DADOS`       | Pasta do banco embutido. O padrão é `./dados`.                                                                  |
| `PORT`              | Porta do servidor. O padrão é 8787.                                                                             |
| `NODE_ENV`          | `production` exige https no login e esconde a demonstração.                                                     |
| `DEMO`              | `1` mostra a fazenda de demonstração em produção. Os visitantes dividem a mesma, que volta ao original sozinha. |
| `CABECALHO_IP`      | Cabeçalho com o endereço do visitante, para limitar tentativas de senha.                                        |
| `CLIMA_CONTATO`     | Endereço do sistema e e-mail, que a MET Norway pede a quem consulta a previsão do tempo.                        |
| `VITE_SATELITE_URL` | Imagens de satélite de um provedor contratado, no formato `https://.../{z}/{y}/{x}`.                            |
| `VITE_RELEVO_URL`   | Relevo de outro provedor, no mesmo esquema.                                                                     |

As duas últimas precisam existir na hora do `npm run build` e também no servidor.

## Mudar o código

```
web/      telas (React). Estilos em web/src/estilos, fotos em web/public/fotos
server/   API (Hono), regras de gravação e banco
shared/   contas usadas pelos dois lados: área, desconto de carga, água, solo, nota fiscal
testes/   testes automáticos
```

| Para mudar                               | Comece por                                                                             |
| ---------------------------------------- | -------------------------------------------------------------------------------------- |
| Cores, cantos e efeito de vidro          | as variáveis no começo de `web/src/estilos/base.css`                                   |
| O que cada função pode fazer             | `REGRAS`, em `shared/regras.ts`                                                        |
| Uma gravação (salvar, concluir, excluir) | `server/acoes.ts`, com a validação em `shared/esquemas.ts`                             |
| Uma tabela                               | um novo arquivo `003_nome.sql` em `server/db`; ele roda sozinho quando o servidor liga |
| A fazenda de demonstração                | `server/db/demo.ts`                                                                    |

Antes de enviar uma mudança:

```bash
npm run tipos
npm run teste
npm run formatar
```

Os testes usam um banco temporário na memória. Para repetir em um PostgreSQL de verdade, preencha a variável de ambiente `TESTE_DATABASE_URL`: cada teste cria e apaga o próprio banco, e o `DATABASE_URL` do sistema nunca é usado.

## Antes de vender

- **Imagens de satélite.** O mapa usa o Esri World Imagery, que tem licença própria para uso comercial. Contrate a Esri ou outro provedor e preencha `VITE_SATELITE_URL`.
- **Previsão do tempo.** Não precisa contratar nada: a previsão é da MET Norway, a chuva que já caiu é a dos pluviômetros reunidos pela NOAA, e a temperatura, a umidade, o vento e o sol são da NASA POWER. A MET Norway pede crédito, que já aparece na página Clima, e um contato: preencha `CLIMA_CONTATO`.
- **Vigor das lavouras.** Vem do satélite Sentinel-2, pelo Planetary Computer da Microsoft. Confira os termos de uso antes de crescer.
- **Conteúdo agronômico.** As faixas de solo seguem o manual do RS e SC e publicações da Embrapa, citadas em `shared/solo.ts`. O consumo de água usa o método da FAO. Roteiro de vistoria, doses e receitas da demonstração são exemplos: quem recomenda é o agrônomo, com a bula do produto.
- **Dados pessoais.** Em Cadastros, o proprietário baixa todos os dados ou exclui a conta. Falta escrever a política de privacidade e os termos de uso da sua empresa.

## O que ainda não faz

Emissão de nota fiscal, escrituração contábil, assistente de IA, leitura direta de máquinas (telemetria), drones, sensores de campo, mapa de taxa variável e cotação automática do grão.

## Créditos

As fotos são do Unsplash, com autor e licença em [`creditos.json`](web/public/fotos/creditos.json). A previsão do tempo é da [MET Norway](https://www.met.no/en), com licença [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/deed.pt-br); a chuva passada, do [centro de previsão climática da NOAA](https://www.cpc.ncep.noaa.gov/); os dados do consumo de água, do projeto [NASA POWER](https://power.larc.nasa.gov/). Os municípios são do IBGE, com a posição da sede pela [Wikidata](https://www.wikidata.org/). A fazenda, as pessoas e os números da demonstração são inventados.

Todos os direitos reservados.
