# <img src="public/logo.svg" alt="" width="28" height="28" valign="middle"> Conciliação bancária

**Conferir extrato contra lançamento na mão é onde o erro se esconde.**

São dezenas de linhas parecidas, valores repetidos e datas deslocadas por um ou dois dias. Esta ferramenta compara o extrato do banco em OFX com os lançamentos em CSV, sugere os pares prováveis, sinaliza onde há ambiguidade e deixa a decisão final com a pessoa. Tudo roda direto no navegador, sem enviar arquivo para servidor.

**Demonstração ao vivo:** [samuelltargino.github.io/conciliacao-bancaria](https://samuelltargino.github.io/conciliacao-bancaria/)

![Tela inicial da demonstração, na etapa de envio do extrato OFX](assets/demo.svg)

## Teste em um minuto, só com dados fictícios

1. Abra a [demonstração ao vivo](https://samuelltargino.github.io/conciliacao-bancaria/).
2. Na primeira etapa, clique em **Baixar extrato fictício (OFX)** e importe o arquivo baixado.
3. Na segunda etapa, clique em **Baixar lançamentos fictícios (CSV)** e importe o arquivo baixado.
4. Clique em **Comparar arquivos** e revise as sugestões, as ambiguidades e as pendências.

Os arquivos de exemplo também estão no repositório, em `public/exemplo.ofx` e `public/exemplo.csv`, com dados inventados apenas para demonstração. Nenhum dado real é necessário para testar.

## Recursos

### Importação

* **OFX e CSV:** aceita extratos OFX em reais e planilhas CSV em UTF-8 ou Windows-1252, com separador ponto e vírgula ou vírgula e colunas `data`, `descricao` e `valor`.
* **Limites claros:** arquivos de até 5 MB e até 10.000 linhas, com erro explicado quando algo foge do formato esperado.

### Conferência

* **Sugestões de pares:** propõe combinações de mesmo valor e sinal com até 2 dias corridos de diferença.
* **Ambiguidade explícita:** quando mais de um par é possível, a ferramenta mostra o conflito em vez de chutar uma resposta.
* **Agrupamento e tarifas:** permite vincular vários lançamentos a uma mesma transação, validando a soma, e separar tarifa de um valor recebido.
* **Transferência entre contas:** fluxo dedicado para importar dois extratos OFX, de origem e de destino, e conferir a saída com a entrada.

### Revisão e fechamento

* **Edição com justificativa:** permite ajustar data ou descrição importada e registrar o motivo da alteração.
* **Resumo do fechamento:** mostra totais conciliados e pendentes antes de exportar.
* **Exportação e retomada:** exporta o resultado da conferência e permite salvar a sessão para continuar depois no mesmo navegador.

## Privacidade por desenho

* **Processamento local:** a leitura dos arquivos e toda a comparação acontecem no navegador da pessoa. Não há backend recebendo extrato nem lançamento.
* **Sessão no aparelho:** a sessão salva fica no armazenamento local do navegador e pode ser apagada pela própria pessoa.
* **Servidor local mínimo:** ao rodar no computador, o servidor serve apenas os arquivos estáticos e escuta somente em `localhost`, com política de segurança de conteúdo restritiva.
* **Acessibilidade:** as animações respeitam a preferência `prefers-reduced-motion` do sistema.

## Stack e decisões

* **HTML, CSS e JavaScript puros:** sem framework, sem etapa de build e sem dependências externas. A página publicada é a mesma que está neste repositório.
* **Node.js só no apoio:** um servidor estático simples para uso local e testes automatizados com o executor nativo `node --test`.
* **GitHub Pages:** a demonstração pública sai direto deste repositório.
* **Sugestão não é confirmação:** o algoritmo propõe e explica, mas quem fecha a conferência é a pessoa. Em caso de ambiguidade, nada é conciliado automaticamente.
* **Escopo assumido:** valores em reais e formatos OFX e CSV, que cobrem o uso cotidiano sem inflar a ferramenta.

## Como executar localmente

```sh
npm start
npm test
```

Abra `http://localhost:3120`. Como o projeto não tem dependências, não é preciso instalar pacotes antes.

## Autor

Feito por [Samuell Targino](https://samuelltargino.github.io), desenvolvedor Full Stack. Este é um projeto público de automação e conferência de dados, entre outros trabalhos em áreas variadas.

## Licença

[MIT](LICENSE)
