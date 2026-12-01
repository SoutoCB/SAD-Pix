# SAD de Recebimentos via WhatsApp

Aplicação web (HTML + JavaScript, sem etapa de build) com Supabase (Postgres + Auth + RLS).

## Estrutura
- `index.html` e `js/login.js`: login por e-mail e senha.
- `app.html` e `js/main.js`: menu lateral e navegação entre as telas.
- `js/views/painel.js`: painel inicial com indicadores e gráficos (`js/lib/indicadores.js` calcula, `js/lib/graficos.js` desenha em SVG, sem biblioteca; `js/lib/animacao.js` cuida das animações e respeita a opção de reduzir movimento do sistema).
- `js/views/`: `painel`, `pagamento`, `previsao`, `sumidos`, `esperados`.
- `js/lib/`: `ahp.js` (pesos, consistência, ranking), `holtwinters.js` (previsão e teste), `clientes.js` (perfil e regra de sumido), `dados.js`, `dom.js`, `formato.js`.
- `js/config.js`: URL e chave anon do Supabase.

## Como colocar no ar
1. No Supabase, rode `supabase_schema_web.sql` e depois `carga_inicial.sql` (este arquivo tem nomes e pagamentos reais, por isso fica fora do projeto e do GitHub; o `.gitignore` já o bloqueia).
2. Authentication > Providers > Email: desligue "Allow new users to sign up".
3. Authentication > Users: crie manualmente a conta do dono e a do professor.
4. Preencha `js/config.js` com a URL e a chave anon.
5. Teste local: `python3 -m http.server 8000` e abra http://localhost:8000.
6. Publicação: suba a pasta no GitHub e importe na Vercel (projeto estático, sem build).

## Regras de negócio no código
- Pagamento acima de R$ 300 é atípico: fica fora da série de previsão e dos valores do AHP (`clientes.js`).
- Sumido: sem pagar há mais de 2x o intervalo médio (mínimo 7 dias), com pelo menos 3 dias de pagamento.
- Previsão: Holt-Winters aditivo, sazonalidade de 7 dias, com teste semanal contra a média simples.
- AHP: 4 critérios, escala de Saaty, razão de consistência (RI = 0,90); julgamentos salvos por usuário.
- Pagamentos esperados: último pagamento + intervalo médio (regra simples, ajustável em `esperados.js`).
- Nas 3 telas de análise a data de referência começa no último pagamento registrado (a base atual termina em 31/10/2026) e pode ser alterada.

## Visual e responsividade
- Computador: menu lateral; a grade do painel usa 12 colunas e se reorganiza em telas grandes (acima de 1500 px mostra mais gráficos por linha).
- Celular: barra de navegação inferior, com o botão central para registrar pagamento; tabelas viram cartões.
- Cores dos gráficos: azul, laranja e verde-água (variáveis `--s1`, `--s2`, `--s3` em `css/style.css`), com versão para o modo escuro.

## Marca
- Logo em `img/` (`logo.svg` completa, `leao.svg` só o leão, `favicon.svg`). São máscaras: a cor vem do CSS, então funcionam nos modos claro e escuro.
- Cores da marca em `css/style.css`: `--ink` #1f1a17, `--brand` #c73f12 e `--sand` #f6d39d. As cores dos gráficos (laranja da marca, azul e ocre) foram validadas para daltonismo.
