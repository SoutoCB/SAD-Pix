import { MULT_SUMIDO, PISO_DIAS, MIN_DIAS_PAGOS, LIMITE_ATIPICO } from "../lib/clientes.js";
import { icone } from "../lib/icones.js";
import { reais } from "../lib/formato.js";
import { el } from "../lib/dom.js";

function bloco(classe, titulo, sub, ...filhos) {
  return el("section", { class: "bloco " + classe }, el("h2", {}, titulo), sub ? el("p", { class: "sub" }, sub) : null, ...filhos);
}
const conceito = (t, txt) => el("div", { class: "conceito" }, el("h3", {}, t), el("p", {}, txt));
const item = (t, txt) => el("li", {}, el("strong", {}, t + " "), txt);

const TELAS = [
  ["#painel", "moeda", "Painel", "Quanto entrou, e como o mês se compara?", "Total do mês, quantidade de pagamentos, clientes, calendário, semanas e aviso quando a semana foge do esperado. Exporta em PDF."],
  ["#pagamento", "recibo", "Registrar pagamento", "Chegou um Pix, como anoto?", "Cadastra o pagamento, corrige ou exclui lançamentos e exporta uma planilha por período."],
  ["#previsao", "tendencia", "Previsão semanal", "Quanto deve entrar na próxima semana?", "Previsão por dia com o método Holt-Winters e o quanto ele tem acertado. O ícone “i” explica o método."],
  ["#clientes", "pessoas", "Clientes", "Quem sustenta o faturamento?", "Curva ABC dos clientes e a ficha de cada um, com histórico, ritmo de pagamento e contato."],
  ["#sumidos", "alerta", "Clientes sumidos", "Quem devo procurar primeiro?", "Ranking de quem parou de pagar, ordenado pelo método AHP com os pesos que você define."],
  ["#lucro", "barras", "Calculadora de lucro", "Sobrou dinheiro no mês?", "Soma o Pix registrado às outras fontes de receita, desconta os custos que você informa e mostra lucro e margem."],
  ["#dados", "dados", "Dados e backup", "Os dados estão limpos e guardados?", "Junta clientes cadastrados com nomes diferentes e baixa uma cópia de segurança."],
  ["#esperados", "agenda", "Pagamentos esperados", "Quem deve pagar nos próximos dias?", "Clientes que costumam pagar em breve, de acordo com o ritmo de cada um."],
];

export async function render(raiz) {
  const bIntro = bloco("b-intro", "Apresentação",
    "O Restaurante do Leão recebe pedidos por WhatsApp e telefone e cobra por Pix. Os pagamentos ficavam numa planilha, que mostrava o que já entrou, mas não ajudava a decidir o que fazer. Esta ferramenta transforma esses registros em respostas.",
    el("div", { class: "conceitos" },
      conceito("Para quem é", "Para o dono do restaurante, no dia a dia. Os clientes do restaurante não usam o sistema; eles aparecem apenas como dados."),
      conceito("De onde vêm os dados", "Dos pagamentos Pix registrados aqui, com data, nome do cliente e valor. Quanto mais completo e correto o registro, melhores as respostas."),
      conceito("O que entrega", "Indicadores do mês, previsão da próxima semana, ranking de clientes a contatar, curva ABC e avisos. O sistema sugere; quem decide é o dono.")));

  const bTelas = bloco("b-telas", "O que cada tela responde", "Toque em uma tela para abrir.",
    el("div", { class: "guia" }, TELAS.map(([href, ic, nome, pergunta, desc]) =>
      el("a", { class: "guia-item", href },
        el("span", { class: "icone" }, icone(ic)),
        el("span", { class: "guia-texto" }, el("strong", {}, nome), el("em", {}, pergunta), el("span", {}, desc))))));

  const bRotina = bloco("b-rotina", "Rotina sugerida", null,
    el("ol", { class: "passos" },
      el("li", {}, el("strong", {}, "A cada Pix recebido."), " Abra Registrar pagamento, escolha o cliente (ou cadastre um novo), informe o valor e a data e toque em salvar. Se errar, corrija ou exclua na lista logo abaixo."),
      el("li", {}, el("strong", {}, "Toda segunda-feira."), " No Painel, veja o aviso da semana e o resultado do mês. Em Clientes sumidos, comece pelo topo do ranking e use o botão de WhatsApp na ficha do cliente."),
      el("li", {}, el("strong", {}, "Para planejar a semana."), " Confira a Previsão semanal e a lista de Pagamentos esperados."),
      el("li", {}, el("strong", {}, "No fim do mês."), " Exporte o PDF do Painel, informe na Calculadora de lucro os custos e o que entrou em dinheiro ou cartão, e baixe o backup em Dados e backup.")));

  const bGlossario = bloco("b-glossario", "Palavras que aparecem no sistema", null,
    el("dl", { class: "glossario" },
      el("dt", {}, "Cliente sumido"), el("dd", {}, `Quem está sem pagar há mais de ${MULT_SUMIDO}x o seu intervalo habitual entre pagamentos (no mínimo ${PISO_DIAS} dias) e tem pelo menos ${MIN_DIAS_PAGOS} dias de pagamento no histórico.`),
      el("dt", {}, "Pagamento esperado"), el("dd", {}, "Cliente que, pelo seu ritmo, deve pagar nos próximos 7 dias."),
      el("dt", {}, "Previsão"), el("dd", {}, "Estimativa do que entra na próxima semana. Serve como ordem de grandeza, não como promessa."),
      el("dt", {}, "Classe A, B e C"), el("dd", {}, "Clientes agrupados pelo valor pago. A é o grupo pequeno que faz até 80% do valor; B vai até 95%; C é o restante."),
      el("dt", {}, "Nota AHP"), el("dd", {}, "Pontuação de cada cliente sumido, que combina valor, frequência, ticket médio e tempo sem pagar. Quanto maior, mais prioritário."),
      el("dt", {}, "Pagamento atípico"), el("dd", {}, `Pagamento acima de ${reais(LIMITE_ATIPICO)}. Ele é raro e fica fora dos valores usados nas análises e na previsão, para não distorcê-los.`)));

  const bMetodos = bloco("b-metodos", "Métodos usados",
    "Cada método tem uma tela que mostra como o resultado é calculado, com os seus próprios dados.",
    el("div", { class: "conceitos" },
      el("div", { class: "conceito" }, el("h3", {}, "Séries temporais (Holt-Winters)"), el("p", {}, "Aprende o nível dos recebimentos e o efeito de cada dia da semana para prever a próxima semana."), el("a", { href: "#metodo" }, "Ver como funciona")),
      el("div", { class: "conceito" }, el("h3", {}, "AHP"), el("p", {}, "Combina critérios com pesos definidos por você para ordenar os clientes sumidos."), el("a", { href: "#metodo-ahp" }, "Ver como funciona")),
      el("div", { class: "conceito" }, el("h3", {}, "Curva ABC"), el("p", {}, "Separa os clientes que mais pesam no faturamento dos ocasionais."), el("a", { href: "#clientes" }, "Ver a curva"))));

  const bDicas = bloco("b-dicas", "Para os números ficarem confiáveis", null,
    el("ul", { class: "regras largo" },
      item("Registre no dia.", "A previsão e os clientes sumidos dependem de a data estar certa."),
      item("Use sempre o mesmo nome para o mesmo cliente.", "Antes de cadastrar, procure na lista; nomes parecidos viram clientes diferentes."),
      item("Sem nome? Use “Não identificado”.", "O pagamento entra nos totais, mas não em rankings de clientes."),
      item("Nomes repetidos?", "Em Dados e backup, o sistema sugere cadastros que parecem ser a mesma pessoa e você decide se junta."),
      item("Errou um lançamento?", "Corrija ou exclua na lista de pagamentos; os indicadores se atualizam."),
      item("Conta de consulta.", "Pode ver tudo e exportar, mas não registra nem altera dados.")));

  const bLimites = bloco("b-limites", "O que ter em mente", null,
    el("ul", { class: "regras largo" },
      item("Só vê o que foi registrado.", "Quem paga em dinheiro ou por outro meio pode parecer sumido sem ter sumido."),
      item("O lucro é uma estimativa.", "Ele depende dos custos e das outras receitas que você informa na calculadora."),
      item("A previsão erra.", "Ela acerta melhor a semana do que o dia, e não conhece feriados nem promoções."),
      item("O ranking é uma sugestão.", "Os pesos refletem a sua prioridade e você conhece clientes que o sistema não conhece."),
      item("Poucos dados, menos precisão.", "Os resultados melhoram conforme o histórico cresce.")));

  raiz.append(el("div", { class: "painel-grade" }, bIntro, bTelas, bRotina, bGlossario, bMetodos, bDicas, bLimites));
}
