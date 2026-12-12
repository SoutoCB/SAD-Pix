# SAD de Recebimentos via WhatsApp

Aplicação web (HTML + JavaScript, sem etapa de build) com Supabase (Postgres + Auth + RLS).

## Estrutura
- `index.html` e `js/login.js`: login por e-mail e senha.
- `app.html` e `js/main.js`: menu lateral e navegação entre as telas.
- `js/views/painel.js`: painel inicial com indicadores e gráficos (`js/lib/indicadores.js` calcula, `js/lib/graficos.js` desenha em SVG, sem biblioteca; `js/lib/animacao.js` cuida das animações e respeita a opção de reduzir movimento do sistema).
- `js/views/`: `painel`, `pagamento`, `previsao`, `sumidos`, `esperados`.
- `js/lib/`: `holtwinters.js` (previsão e teste), `clientes.js` (perfil e regra de sumido), `dados.js`, `dom.js`, `formato.js`.
- `js/config.js`: URL e chave anon do Supabase.

## Como colocar no ar
1. No Supabase, rode `supabase_schema_web.sql` e depois alimente com dados.
2. Authentication > Providers > Email: desligue "Allow new users to sign up".
3. Authentication > Users: crie manualmente a conta do dono, e opcionalmente de leitor.
4. Preencha `js/config.js` com a URL e a chave anon.
5. Teste local: `python3 -m http.server 8000` e abra http://localhost:8000.
6. Publicação: suba a pasta no GitHub e importe na Vercel (projeto estático, sem build).

## Regras de negócio no código
- Todos os pagamentos entram nos cálculos (previsão, filtros de sumidos, ABC e totais), inclusive os de valor alto. Um teste com os dados de jul a out/2026 mostrou que o limite de R$ 300 melhorava a previsão (erro de 13,8% contra 22,2%), mas a decisão foi não excluir pagamentos.
- Sumido: sem pagar há mais de 2x o intervalo médio (mínimo 7 dias), com pelo menos 3 dias de pagamento.
- Previsão: Holt-Winters aditivo, sazonalidade de 7 dias, com teste semanal contra a média simples.
- Clientes sumidos: filtro simples (passou do tempo normal dele, ou N dias sem pagar), com valor mínimo e ordenação; sem pontuação nem pesos.
- Único método de apoio à decisão: Holt-Winters (previsão semanal).
- Pagamentos esperados: último pagamento + intervalo médio (regra simples, ajustável em `esperados.js`).
- Nas 3 telas de análise a data de referência começa no último pagamento registrado (a base atual termina em 31/10/2026) e pode ser alterada.

## Visual e responsividade
- Computador: menu lateral; a grade do painel usa 12 colunas e se reorganiza em telas grandes (acima de 1500 px mostra mais gráficos por linha).
- Celular: barra de navegação inferior, com o botão central para registrar pagamento; tabelas viram cartões.
- Cores dos gráficos: azul, laranja e verde-água (variáveis `--s1`, `--s2`, `--s3` em `css/style.css`), com versão para o modo escuro.

## Marca
- Logo em `img/` (`logo.svg` completa, `leao.svg` só o leão, `favicon.svg`). São máscaras: a cor vem do CSS, então funcionam nos modos claro e escuro.
- Cores da marca em `css/style.css`: `--ink` #1f1a17, `--brand` #c73f12 e `--sand` #f6d39d. As cores dos gráficos (laranja da marca, azul e ocre) foram validadas para daltonismo.


## Telas adicionadas depois

- **Clientes** (`#clientes`): curva ABC (A até 80% do valor, B até 95%, C o resto) com gráfico de Pareto e lista pesquisável.
- **Ficha do cliente** (`#cliente/NOME`): resumo, ritmo de pagamento, classe ABC, gráficos por mês e dia da semana, edição de nome/telefone/ativo, link para WhatsApp e histórico com edição e exclusão.
- **Registrar pagamento**: agora também lista todos os pagamentos com filtros (cliente, datas), edição e exclusão com confirmação; cadastro de cliente aceita WhatsApp.
- **Alerta no painel**: compara a semana (em andamento a partir de quarta, ou a última fechada) com a previsão do Holt-Winters feita só com o passado; avisa quando a diferença passa do erro semanal típico do modelo.
- **Conta só de consulta**: rode `supabase_permissoes.sql` (troque o e-mail no próprio SQL Editor, sem salvar no repositório) para a conta da professora poder ver tudo sem alterar nada.

## Exportações e janelas de tempo

- **Painel → Exportar PDF**: prepara uma página A4 paisagem (3 páginas) e abre a impressão do navegador; escolha "Salvar como PDF". Sai sempre em tema claro, com o mês selecionado.
- **Registrar pagamento → Exportar**: planilha `.xlsx` (datas e valores como número, linha de total com fórmula) ou `.csv` (separador `;`, abre direto no Excel em português) dos pagamentos filtrados por cliente e período. Sem datas, exporta tudo. A conta de consulta também pode exportar.
- **Calendário e Semana a semana** (painel): escolha quanto mostrar (2/3/6/12 meses; 8/12/26 semanas ou tudo) e use ‹ › para voltar no tempo. A previsão aparece só na janela mais recente.
- O `.xlsx` é gerado no próprio navegador, sem biblioteca (um xlsx é um ZIP de XML).

## Como usar e Equipe

- `#sobre` ("Como usar"): apresentação da ferramenta, o que cada tela responde, rotina sugerida, glossário, métodos e cuidados. Os limiares citados (sumido) vêm direto do código, então não ficam desatualizados.
- `#equipe`: descrição do projeto e dados do desenvolvedor. **Edite `js/equipe.js`** com nomes, funções e contatos reais. Campos vazios não aparecem. Esse arquivo vai para o GitHub: se o repositório for público, use só contatos que possam ser públicos.
- Acesso: links "Como usar" e "Equipe" no rodapé da lateral (desktop) e no rodapé da página (celular).

## Calculadora de lucro, duplicados e backup

- **Calculadora de lucro (`#lucro`)**: por mês, soma o Pix registrado às "outras receitas" (dinheiro, cartão, aplicativo) e desconta os custos que o dono informa. Mostra receita, custos, lucro, margem, peso de cada custo e um quadro mês a mês. "Copiar custos do mês anterior" evita redigitar custos fixos. É uma estimativa, e o lucro só aparece depois que há custos informados.
  - **Antes de usar, rode `supabase_financeiro.sql` no SQL Editor do Supabase** (cria a tabela `lancamento` com RLS; a conta de leitor só consulta).
- **Dados e backup (`#dados`)** (a conta de leitor vê só os nomes parecidos; o backup e o botão de juntar ficam escondidos para ela):
  - *Nomes duplicados*: sugere pares de clientes com nome parecido (grafia, acento, nome abreviado). "Juntar" move os pagamentos para o nome escolhido e remove o outro cadastro, com confirmação; "São pessoas diferentes" esconde o par (guardado neste navegador).
  - *Backup*: baixa um `.json` com clientes, pagamentos e lançamentos, e uma planilha `.xlsx` de todos os pagamentos. O sistema lembra neste navegador quando foi o último backup.
- No celular, Lucro e Dados ficam no rodapé da página (o menu inferior já está cheio).

## Textos enxutos

Por feedback de uso, as telas operacionais não têm legendas que repetem o título ou o óbvio (ex.: "Total acumulado dia a dia"). Ficaram só textos que informam algo novo (valores calculados, avisos e ressalvas). As telas de explicação (`#metodo`, `#metodo-ahp`, "Como usar") continuam completas.

## Mudança: AHP removido

Por feedback, o antigo "ranking AHP" foi trocado por um filtro simples na tela Clientes sumidos (a tela de explicação do AHP e os julgamentos salvos saíram). A tabela `ahp_julgamento` não é mais usada; se você já a criou no Supabase, pode apagar com `drop table if exists public.ahp_julgamento;` (opcional).
