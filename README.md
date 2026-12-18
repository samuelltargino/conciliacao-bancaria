# <img src="public/logo.svg" alt="" width="28" height="28" valign="middle"> Conciliação bancária

Aplicação web para comparar extratos bancários (OFX) com lançamentos contábeis (CSV), revisar divergências manualmente e exportar o fechamento da conferência. Tudo roda direto no navegador, sem enviar arquivos para servidor nem depender de bibliotecas externas.

**Demonstração ao vivo:** [samuelltargino.github.io/conciliacao-bancaria](https://samuelltargino.github.io/conciliacao-bancaria/)

## Como executar localmente

```sh
npm start
npm test
```

Abra `http://localhost:3120`. Para testar rapidamente com dados fictícios, baixe o [extrato fictício](public/exemplo.ofx) na primeira etapa e os [lançamentos fictícios](public/exemplo.csv) na segunda, importe cada arquivo e clique em **Comparar arquivos**.

> Os arquivos `public/exemplo.ofx` e `public/exemplo.csv` contêm apenas dados fictícios para demonstração.

## Recursos

- **Importação OFX e CSV:** aceita extratos OFX em reais (BRL) e planilhas CSV em UTF-8 ou Windows-1252 (separador `,` ou `;`, colunas `data`, `descrição` e `valor`), com limite de até **20 MB** e **5.000 registros** por arquivo.
- **Sugestões e detecção de ambiguidades:** sugere pares de mesmo valor e sinal com até 2 dias corridos de diferença, destacando disputas para decisão manual.
- **Agrupamento e tarifas:** permite vincular múltiplos lançamentos a uma mesma transação (validando a soma), classificar transferências/tarifas e avaliar sugestões de tarifa pequena (até R$ 2,00 de diferença em saídas) sempre com confirmação manual.
- **Edição com justificativa:** permite ajustar data ou descrição importada e registrar o motivo ao confirmar ou desfazer um vínculo.
- **Fechamento e exportação:** exibe resumo de totais conciliados e pendentes, permite salvar e retomar a sessão no armazenamento local do navegador (`localStorage`) e exportar o resultado em **CSV** ou **PDF** (via impressão do navegador).
- **Transferências entre contas:** fluxo dedicado para importar dois arquivos OFX (origem e destino), sugerir pares de mesmo valor com sinais opostos em até 2 dias e confirmar cada transferência manualmente.
- **Acessibilidade e segurança:** animações respeitam `prefers-reduced-motion`, o servidor escuta apenas em `127.0.0.1` com `Content-Security-Policy` restritiva e os dados importados permanecem locais no navegador.

## Licença

[MIT](LICENSE)
