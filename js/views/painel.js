import { carregaPagamentos, carregaJulgamentos, ultimaData } from "../lib/dados.js";
import { serieDiaria, preve, alertaSemana } from "../lib/holtwinters.js";
import { perfilClientes, ehSumido, esperadosNaSemana, diaNum, isoDeDia } from "../lib/clientes.js";
import { montaMatriz, calculaPesos, pontua } from "../lib/ahp.js";
import { mesesDisponiveis, resumoMes, totaisMensais, topClientes, mediaPorDiaSemana, blocosSemanais,
         acumuladoMes, faixasDeValor, composicaoMes, diasDoMes, mesAnterior } from "../lib/indicadores.js";
import { barras, linhas, legenda, calendario, rosca, miniBarras, listaBarras } from "../lib/graficos.js";
import { contaAte, revela } from "../lib/animacao.js";
import { icone } from "../lib/icones.js";
import { reais, dataBR } from "../lib/formato.js";
import { el } from "../lib/dom.js";

const NOMES_MES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];
const nomeMes = (mes) => NOMES_MES[+mes.slice(5, 7) - 1];
const nomeMesAno = (mes) => `${nomeMes(mes)} de ${mes.slice(0, 4)}`;
const abrev = (mes) => nomeMes(mes).slice(0, 3);
const curto = (iso) => iso.slice(8) + "/" + iso.slice(5, 7);
const DIAS = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];
const maiuscula = (t) => t[0].toUpperCase() + t.slice(1);
const soma = (v) => v.reduce((a, b) => a + b, 0);
const virgula = (n, d = 1) => n.toFixed(d).replace(".", ",");
const inteiro = (n) => String(Math.round(n));
const diaSemana = (iso) => DIAS[(new Date(iso + "T00:00:00Z").getUTCDay() + 6) % 7];
const CORES_AVATAR = ["s1", "s2", "s3"];

function variacao(d, comparado) {
  if (d == null) return null;
  const pct = virgula(Math.abs(d * 100)) + "%";
  const [classe, seta] = Math.abs(d) < 0.0005 ? ["zero", "="] : d > 0 ? ["pos", "▲"] : ["neg", "▼"];
  return el("span", { class: "delta " + classe }, `${seta} ${pct} `, el("span", { class: "suave" }, `vs. ${comparado}`));
}

// anima: { alvo, formata } faz o número contar até o valor.
function kpi({ rotulo, icon, tom, valor, anima, delta, nota, alerta, link, etiqueta, larga }) {
  const num = el("span", { class: "val" }, valor);
  if (anima) contaAte(num, anima.alvo, anima.formata);
  return el("div", { class: "kpi " + (tom || "") + (alerta ? " atencao" : "") + (etiqueta?.tipo === "fixo" ? " fixo" : "") + (larga ? " larga" : "") },
    el("div", { class: "topo" }, el("span", { class: "icone" }, icone(icon)), el("span", { class: "rot" }, rotulo)),
    etiqueta ? el("span", { class: "etiqueta " + etiqueta.tipo, title: etiqueta.dica }, etiqueta.texto) : null,
    num, delta, nota ? el("span", { class: "nota" }, nota) : null,
    link ? el("a", { href: link.href }, link.texto) : null);
}

function bloco(classe, titulo, sub, ...filhos) {
  return el("section", { class: "bloco " + classe }, el("h2", {}, titulo), sub ? el("p", { class: "sub" }, sub) : null, ...filhos);
}

// Bloco com controles no canto: título à esquerda, janela de tempo à direita.
function blocoJanela(classe, titulo, sub, controles, ...filhos) {
  return el("section", { class: "bloco " + classe },
    el("div", { class: "bloco-topo" }, el("div", {}, el("h2", {}, titulo), sub ? el("p", { class: "sub" }, sub) : null), controles.caixa),
    ...filhos);
}

// Controle de janela de tempo: quanto mostrar (select) e botões para andar para trás e para frente.
// "estado" guarda { tam, desloc } e persiste quando o usuário troca o mês do painel.
function controleJanela({ opcoes, estado, aoMudar }) {
  const sel = el("select", { "aria-label": "Quanto mostrar", class: "nao-imprime" }, opcoes.map(([t, v]) => el("option", { value: String(v) }, t)));
  sel.value = String(estado.tam);
  const volta = el("button", { type: "button", class: "secundario peq nao-imprime", title: "Ver período anterior", "aria-label": "Ver período anterior" }, "‹");
  const frente = el("button", { type: "button", class: "secundario peq nao-imprime", title: "Ver período mais recente", "aria-label": "Ver período mais recente" }, "›");
  const rotulo = el("span", { class: "janela-rotulo", role: "status" });
  const caixa = el("div", { class: "janela" }, sel, volta, frente, rotulo);
  sel.addEventListener("change", () => { estado.tam = +sel.value; estado.desloc = 0; aoMudar(); });
  volta.addEventListener("click", () => { estado.desloc += estado.passo; aoMudar(); });
  frente.addEventListener("click", () => { estado.desloc -= estado.passo; aoMudar(); });
  // o bloco chama atualiza() a cada desenho, já com os limites calculados
  return { caixa, atualiza: ({ texto, maxDesloc }) => {
    estado.desloc = Math.min(Math.max(estado.desloc, 0), maxDesloc);
    volta.disabled = estado.desloc >= maxDesloc; frente.disabled = estado.desloc <= 0; rotulo.textContent = texto;
  } };
}

// Faixa no topo do painel quando a semana foge do que o modelo previu.
function bannerAlerta(a) {
  const queda = a.nivel.startsWith("queda");
  const quanto = virgula(Math.abs(a.desvio) * 100, 0) + "%";
  const periodo = a.tipo === "parcial" ? `Nesta semana (${curto(a.ini)} a ${curto(a.fim)})` : `Na semana de ${curto(a.ini)} a ${curto(a.fim)}`;
  const titulo = queda
    ? `${periodo}, entrou ${quanto} menos do que o esperado`
    : `${periodo}, entrou ${quanto} mais do que o esperado`;
  const detalhe = `Entraram ${reais(a.totalReal)}; o modelo previa ${reais(a.totalPrev)}${a.tipo === "parcial" ? " para os mesmos dias" : ""}. ` +
    `Uma variação até ${virgula(a.faixa * 100, 0)}% é normal; esta passou disso.`;
  return el("a", { class: `alerta-semana ${queda ? (a.nivel === "queda-forte" ? "forte" : "queda") : "alta"}`, href: "#previsao" },
    el("span", { class: "alerta-icone" }, icone(queda ? "alerta" : "tendencia")),
    el("span", { class: "alerta-texto" }, el("strong", {}, titulo), el("span", {}, detalhe)),
    el("span", { class: "alerta-ver" }, "Ver previsão"));
}

export async function render(raiz) {
  const pagamentos = await carregaPagamentos();
  if (!pagamentos.length) {
    raiz.append(el("div", { class: "vazio" }, "Ainda não há pagamentos. ", el("a", { href: "#pagamento" }, "Registre o primeiro")));
    return;
  }
  const ultima = ultimaData(pagamentos);
  const meses = mesesDisponiveis(pagamentos);
  const { datas, valores } = serieDiaria(pagamentos);
  const previsao = valores.length >= 28 ? preve(valores, 7) : null;
  const pesos = calculaPesos(montaMatriz(await carregaJulgamentos())).pesos;
  const todasSemanas = blocosSemanais(datas, valores, Infinity);
  const estSem = { tam: 12, desloc: 0, passo: 4 };   // semanas mostradas; semanas voltadas no tempo
  const estCal = { tam: 6, desloc: 0, passo: 1 };    // meses mostrados; meses voltados no tempo
  const porDia = mediaPorDiaSemana(datas, valores);
  const mensais = totaisMensais(pagamentos);
  const media7 = valores.map((_, i) => soma(valores.slice(Math.max(0, i - 6), i + 1)) / Math.min(i + 1, 7));

  const alerta = alertaSemana(datas, valores);
  const faixaAlerta = alerta && alerta.nivel !== "normal" ? bannerAlerta(alerta) : null;

  const seletor = el("select", { id: "mes" }, [...meses].reverse().map((m) => el("option", { value: m }, nomeMesAno(m))));
  const boxMes = el("div"), boxAgora = el("div"), boxGrade = el("div");
  const tituloMes = el("span", { class: "so-impressao" });
  const legendaAgora = el("span", { class: "grupo-legenda" });
  // O seletor de mês mora no cabeçalho do grupo que ele controla.
  const cabMes = el("div", { class: "grupo-cab mes" },
    el("h2", {}, "Resultado de", el("label", { class: "nao-imprime" }, el("span", { class: "so-leitor" }, "mês"), seletor), tituloMes),
    el("span", { class: "grupo-legenda" }, el("i", { class: "ponto mes" }), "Os números deste grupo seguem o mês escolhido"));
  const cabAgora = el("div", { class: "grupo-cab agora" }, el("h2", {}, "Acompanhamento"), legendaAgora);

  const desenha = () => {
    const mes = seletor.value, r = resumoMes(pagamentos, mes, ultima);
    const perfis = perfilClientes(pagamentos, r.ref);
    const sumidos = pontua(perfis.filter(ehSumido), pesos);
    const esperados = esperadosNaSemana(perfis, r.ref);
    const comp = r.anterior ? abrev(r.anterior.mes) + "." : "";
    const periodo = r.dLim < r.diasNoMes ? `dias 1 a ${r.dLim}` : "mês completo";

    // ----- indicadores -----
    const hero = el("div", { class: "kpi hero" },
      el("div", {}, el("span", { class: "rot" }, `Recebido em ${nomeMes(mes)} · ${periodo}`),
        el("div", { class: "val" }), variacao(r.delta?.total, `${comp} no mesmo período`)),
      el("div", { class: "mini" }));
    contaAte(hero.querySelector(".val"), r.total, reais, 1300);
    miniBarras(hero.querySelector(".mini"), r.diario);

    const kpisMes = el("div", { class: "kpis mes" }, hero,
      kpi({ rotulo: "Pagamentos", icon: "recibo", tom: "t-azul", valor: String(r.n), anima: { alvo: r.n, formata: inteiro }, delta: variacao(r.delta?.n, comp) }),
      kpi({ rotulo: "Valor médio", icon: "moeda", tom: "t-aqua", valor: reais(r.ticket), anima: { alvo: r.ticket, formata: reais }, delta: variacao(r.delta?.ticket, comp) }),
      kpi({ rotulo: "Clientes que pagaram", icon: "pessoas", tom: "t-violeta", valor: String(r.ativos), anima: { alvo: r.ativos, formata: inteiro }, delta: variacao(r.delta?.ativos, comp) }),
      kpi({ rotulo: "Clientes novos", icon: "novo", tom: "t-laranja", valor: r.novos == null ? "—" : String(r.novos),
            anima: r.novos == null ? null : { alvo: r.novos, formata: inteiro }, nota: r.novos == null ? "Primeiro mês da base" : "Primeiro pagamento no mês" }),
      kpi({ rotulo: "Clientes recorrentes", icon: "repetir", tom: "t-aqua", valor: String(r.recorrentes), anima: { alvo: r.recorrentes, formata: inteiro }, nota: "Pagaram em 2 dias ou mais", larga: true }));

    // Acompanhamento: sumidos e esperados são calculados na data final do mês escolhido (seguem o mês);
    // a previsão sempre parte do último dado da base (não muda).
    const emRef = `em ${dataBR(r.ref)}`;
    legendaAgora.replaceChildren(el("span", { class: "item" }, el("i", { class: "ponto mes" }), "segue o mês escolhido"), el("span", { class: "item" }, el("i", { class: "ponto fixo" }), "sempre a partir do último dado"));
    const kpisAgora = el("div", { class: "kpis agora" },
      kpi({ rotulo: "Clientes sumidos", icon: "alerta", tom: "t-alerta", valor: String(sumidos.length), anima: { alvo: sumidos.length, formata: inteiro }, alerta: sumidos.length > 0,
            nota: "Passaram do tempo normal sem pagar", link: { href: "#sumidos", texto: "Ver ranking" }, etiqueta: { tipo: "mes", texto: emRef, dica: "Calculado na data final do mês escolhido" } }),
      kpi({ rotulo: "Pagamentos esperados", icon: "agenda", tom: "t-violeta", valor: String(esperados.length), anima: { alvo: esperados.length, formata: inteiro },
            nota: "Devem pagar nos 7 dias seguintes", link: { href: "#esperados", texto: "Ver lista" }, etiqueta: { tipo: "mes", texto: emRef, dica: "Calculado na data final do mês escolhido" } }),
      kpi({ rotulo: "Previsão da próxima semana", icon: "tendencia", tom: "t-azul", valor: previsao ? reais(soma(previsao)) : "—",
            anima: previsao ? { alvo: soma(previsao), formata: reais } : null, nota: `7 dias após ${dataBR(ultima)}`, link: { href: "#previsao", texto: "Ver detalhes" },
            etiqueta: { tipo: "fixo", texto: "Sempre atual", dica: "Não muda com o mês: parte do último dado registrado" } }));
    tituloMes.textContent = nomeMesAno(mes);

    // ----- recebido por dia, com média móvel e previsão -----
    const N = Math.min(70, valores.length), ini = valores.length - N, F = previsao ? 7 : 0;
    const rec = valores.slice(ini), med = media7.slice(ini);
    const dataDe = (i) => (i < N ? datas[ini + i] : isoDeDia(diaNum(ultima) + (i - N + 1)));
    const gDiario = el("div", { class: "grafico" });
    linhas(gDiario, {
      n: N + F, altura: 340, titulo: "Recebido por dia, média de 7 dias e previsão", rotuloX: (i) => curto(dataDe(i)),
      series: [
        { nome: "Recebido por dia", classe: "s1", area: true, valores: [...rec, ...Array(F).fill(null)] },
        { nome: "Média de 7 dias", classe: "s2", valores: [...med, ...Array(F).fill(null)] },
        ...(previsao ? [{ nome: "Previsão", classe: "s1", tracejado: true, valores: [...Array(N - 1).fill(null), rec[N - 1], ...previsao] }] : []),
      ],
      dica: (i) => {
        const d = dataDe(i), cab = `${maiuscula(diaSemana(d))}, ${dataBR(d)}`;
        return i < N ? `${cab}\nRecebido: ${reais(rec[i])}\nMédia de 7 dias: ${reais(med[i])}` : `${cab}\nPrevisão: ${reais(previsao[i - N])}`;
      },
    });
    const bDiario = bloco("b-diario", "Recebido por dia", "Os últimos dois meses e meio, com a tendência (média de 7 dias) e a previsão da próxima semana.",
      legenda([{ nome: "Recebido por dia", classe: "s1" }, { nome: "Média de 7 dias", classe: "s2" }, ...(previsao ? [{ nome: "Previsão", classe: "s1", tracejado: true }] : [])]),
      gDiario, el("p", { class: "nota" }, "Não inclui pagamentos acima de R$ 300, que são raros e distorcem a tendência."));

    // ----- quem contatar -----
    const lista = sumidos.slice(0, 4);
    const bContatar = bloco("b-contatar", "Quem contatar primeiro", "Clientes sumidos com mais valor para o restaurante.",
      lista.length
        ? el("ol", { class: "contatar" }, lista.map((c, i) => el("li", {}, el("a", { href: "#sumidos" },
            el("span", { class: `avatar ${CORES_AVATAR[i % 3]}` }, c.cliente.trim()[0].toUpperCase()),
            el("span", {}, el("span", { class: "quem" }, c.cliente),
              el("span", { class: "det" }, `Pagava a cada ${virgula(c.intervaloMedio)} dias · ${reais(c.valorTotal)} no total`)),
            el("span", { class: "selo" }, `${c.diasSemPagar} dias`)))))
        : el("p", { class: "suave" }, "Nenhum cliente sumido nesta data."),
      el("p", { class: "nota" }, el("a", { href: "#sumidos" }, "Ver ranking completo")));

    // ----- acumulado do mês contra o mês anterior -----
    const diasMax = Math.max(r.diasNoMes, r.anterior ? diasDoMes(r.anterior.mes) : 0);
    const acAtual = acumuladoMes(pagamentos, mes, r.dLim);
    const antes = r.anterior ? acumuladoMes(pagamentos, r.anterior.mes, diasDoMes(r.anterior.mes)) : null;
    const gAcum = el("div", { class: "grafico" });
    linhas(gAcum, {
      n: diasMax, altura: 300, titulo: "Total acumulado no mês e no mês anterior", rotuloX: (i) => String(i + 1),
      series: [
        ...(antes ? [{ nome: nomeMes(r.anterior.mes), classe: "s2", abaixo: true, valores: Array.from({ length: diasMax }, (_, i) => antes[i] ?? null), rotuloFinal: `${abrev(r.anterior.mes)} ${reais(antes[antes.length - 1])}` }] : []),
        { nome: nomeMes(mes), classe: "s1", area: true, valores: Array.from({ length: diasMax }, (_, i) => acAtual[i] ?? null), rotuloFinal: `${abrev(mes)} ${reais(acAtual[acAtual.length - 1])}` },
      ],
      dica: (i) => `Dia ${i + 1}\n${abrev(mes)}: ${acAtual[i] != null ? reais(acAtual[i]) : "—"}` + (antes ? `\n${abrev(r.anterior.mes)}: ${antes[i] != null ? reais(antes[i]) : "—"}` : ""),
    });
    const bAcum = bloco("b-acumulado", "Ritmo do mês", "Total acumulado dia a dia, contra o mês anterior.",
      legenda([{ nome: nomeMes(mes), classe: "s1" }, ...(antes ? [{ nome: nomeMes(r.anterior.mes), classe: "s2" }] : [])]), gAcum);

    // ----- calendário de calor (janela em meses, com navegação para o passado) -----
    const holderCal = el("div");
    const ctrlCal = controleJanela({ opcoes: [["2 meses", 2], ["3 meses", 3], ["6 meses", 6], ["12 meses", 12], ["Tudo", 0]], estado: estCal, aoMudar: () => desenhaCal() });
    const desenhaCal = () => {
      const tam = estCal.tam || meses.length;
      estCal.passo = Math.max(1, Math.floor(tam / 2));
      const maxDesloc = Math.max(0, meses.length - tam);
      estCal.desloc = Math.min(Math.max(estCal.desloc, 0), maxDesloc);
      const fimIdx = meses.length - 1 - estCal.desloc, iniIdx = Math.max(0, fimIdx - tam + 1);
      const de = meses[iniIdx] + "-01", ate = meses[fimIdx] + "-31";
      const idx = datas.map((d, i) => i).filter((i) => datas[i] >= de && datas[i] <= ate);
      ctrlCal.atualiza({ texto: `${abrev(meses[iniIdx])}/${meses[iniIdx].slice(0, 4)} a ${abrev(meses[fimIdx])}/${meses[fimIdx].slice(0, 4)}`, maxDesloc });
      const gCal = el("div", { class: "grafico" });
      holderCal.replaceChildren(gCal);
      calendario(gCal, { dias: idx.map((i) => ({ data: datas[i], valor: valores[i] })), formatoValor: reais });
    };
    const bCal = blocoJanela("b-calendario", "Calendário de recebimentos", "Cada quadrado é um dia; quanto mais escuro, mais entrou. Cada coluna é uma semana.", ctrlCal, holderCal);
    desenhaCal();

    // ----- semana a semana (janela em semanas, com navegação para o passado) + previsão -----
    const holderSem = el("div");
    const ctrlSem = controleJanela({ opcoes: [["8 semanas", 8], ["12 semanas", 12], ["26 semanas", 26], ["Todas", 0]], estado: estSem, aoMudar: () => desenhaSem() });
    const desenhaSem = () => {
      const tam = estSem.tam || todasSemanas.length;
      estSem.passo = Math.max(1, Math.floor(tam / 2));
      const maxDesloc = Math.max(0, todasSemanas.length - tam);
      estSem.desloc = Math.min(Math.max(estSem.desloc, 0), maxDesloc);
      const fimIdx = todasSemanas.length - estSem.desloc;
      const fatia = todasSemanas.slice(Math.max(0, fimIdx - tam), fimIdx);
      const comPrevisao = previsao && estSem.desloc === 0;
      ctrlSem.atualiza({ texto: `${dataBR(fatia[0].ini)} a ${dataBR(fatia[fatia.length - 1].fim)}`, maxDesloc });
      const dadosSem = fatia.map((b) => ({ rotulo: curto(b.ini), valor: b.total, dica: `${dataBR(b.ini)} a ${dataBR(b.fim)}\n${reais(b.total)}` }));
      if (comPrevisao) {
        const ini1 = isoDeDia(diaNum(ultima) + 1), fim1 = isoDeDia(diaNum(ultima) + 7);
        dadosSem.push({ rotulo: curto(ini1), valor: soma(previsao), tipo: "previsto", rotuloValor: reais(soma(previsao)), dica: `Previsão: ${dataBR(ini1)} a ${dataBR(fim1)}\n${reais(soma(previsao))}` });
      }
      const gSem = el("div", { class: "grafico" });
      barras(gSem, { altura: 280, dados: dadosSem, titulo: "Total recebido por semana" + (comPrevisao ? ", com previsão da próxima" : "") });
      const ult4 = fatia.slice(-4);
      holderSem.replaceChildren(gSem, comPrevisao && ult4.length ? el("p", { class: "nota" }, `Previsão de ${reais(soma(previsao))}; média das últimas ${ult4.length} semanas: ${reais(soma(ult4.map((b) => b.total)) / ult4.length)}.`) : null);
    };
    const bSem = blocoJanela("b-semanal", "Semana a semana", "Total de cada período de 7 dias. A barra listrada é a previsão, que só aparece na janela mais recente.", ctrlSem, holderSem);
    desenhaSem();

    // ----- rosca: de onde vem o valor -----
    const comp2 = composicaoMes(pagamentos, mes, r.dLim);
    const gRosca = el("div", { class: "grafico" });
    rosca(gRosca, {
      formatoValor: reais, centroValor: reais(r.total).replace(",00", ""), centroRotulo: "no mês",
      fatias: [
        { rotulo: "Clientes recorrentes", valor: comp2.recorrentes.total, classe: "s1", detalhe: `${comp2.recorrentes.clientes} clientes (2 dias ou mais)` },
        { rotulo: "Clientes ocasionais", valor: comp2.ocasionais.total, classe: "s2", detalhe: `${comp2.ocasionais.clientes} clientes (1 dia)` },
        { rotulo: "Sem identificação", valor: comp2.semNome.total, classe: "neutro", detalhe: `${comp2.semNome.pagamentos} pagamentos` },
      ].filter((f) => f.valor > 0),
    });
    const pctRec = r.total ? Math.round((comp2.recorrentes.total / r.total) * 100) : 0;
    const bRosca = bloco("b-rosca", "De onde vem o valor", `Clientes recorrentes respondem por ${pctRec}% do mês.`, gRosca);

    // ----- faixas de valor -----
    const faixas = faixasDeValor(pagamentos, mes, r.dLim);
    const gFaixas = el("div", { class: "grafico" });
    barras(gFaixas, { altura: 270, titulo: "Número de pagamentos por faixa de valor", dados: faixas.map((f) => ({
      rotulo: f.rotulo.replace("Até ", "≤").replace("Mais de ", ">").replace(" a ", "–"), valor: f.n, dica: `${f.rotulo} reais\n${f.n} pagamentos · ${reais(f.total)}` })) });
    const maiorFaixa = faixas.reduce((a, b) => (b.n > a.n ? b : a));
    const bFaixas = bloco("b-faixas", "Quanto cada pagamento vale", `A maioria fica na faixa de ${maiorFaixa.rotulo.toLowerCase()} reais (${maiorFaixa.n} pagamentos).`, gFaixas);

    // ----- dia da semana -----
    const melhor = porDia.indexOf(Math.max(...porDia));
    const gDia = el("div", { class: "grafico" });
    barras(gDia, { altura: 270, titulo: "Média recebida por dia da semana", dados: porDia.map((v, k) => ({
      rotulo: DIAS[k].slice(0, 3), valor: v, tipo: k === melhor ? "destaque" : "", dica: `${maiuscula(DIAS[k])}\nMédia de ${reais(v)} por dia` })) });
    const bDia = bloco("b-dia", "Dia da semana que mais rende", `${maiuscula(DIAS[melhor])} lidera, com média de ${reais(porDia[melhor])} por dia.`, gDia);

    // ----- mês a mês -----
    const gMes = el("div", { class: "grafico" });
    barras(gMes, { altura: 270, titulo: "Total recebido por mês", dados: mensais.map((m) => ({
      rotulo: abrev(m.mes), valor: m.total, tipo: m.mes === mes ? "destaque" : "", dica: `${nomeMesAno(m.mes)}\n${reais(m.total)} em ${m.n} pagamentos` })) });
    const bMes = bloco("b-mensal", "Mês a mês", "O mês escolhido fica em destaque.", gMes);

    // ----- maiores clientes -----
    const top = topClientes(pagamentos, mes, r.dLim, 10);
    const lb = listaBarras(top.map((t) => ({ rotulo: t.cliente, valor: t.total, texto: reais(t.total), dica: t.cliente })));
    lb.classList.add("duas-col");
    const bTop = bloco("b-top", `Maiores clientes de ${nomeMes(mes)}`, "Total pago no mês.", lb);

    const grade = el("div", { class: "painel-grade" }, bDiario, bContatar, bAcum, bCal, bSem, bRosca, bFaixas, bDia, bMes, bTop);
    boxMes.replaceChildren(kpisMes); boxAgora.replaceChildren(kpisAgora); boxGrade.replaceChildren(grade);
    revela(boxMes); revela(boxAgora); revela(boxGrade);
  };

  seletor.addEventListener("change", desenha);
  // PDF: usa a impressão do navegador ("Salvar como PDF"); o CSS de impressão monta a página.
  const imprime = async () => {
    const titulo = document.title;
    document.title = `Painel ${nomeMesAno(seletor.value)} - Restaurante do Leão`;
    document.body.classList.add("modo-pdf");
    window.addEventListener("afterprint", () => { document.body.classList.remove("modo-pdf"); document.title = titulo; }, { once: true });
    await new Promise((ok) => setTimeout(ok, 700));   // dá tempo de os gráficos se redesenharem na largura do PDF
    window.print();
  };
  const cabecaPdf = el("div", { class: "so-impressao cabeca-pdf" },
    el("strong", {}, "Restaurante do Leão · Painel de recebimentos"),
    el("span", { id: "pdf-info" }));
  const atualizaCabeca = () => { cabecaPdf.querySelector("#pdf-info").textContent = `${nomeMesAno(seletor.value)} · dados até ${dataBR(ultima)} · gerado em ${dataBR(new Date().toISOString().slice(0, 10))}`; };
  seletor.addEventListener("change", atualizaCabeca); atualizaCabeca();
  raiz.append(cabecaPdf, ...(faixaAlerta ? [faixaAlerta] : []),
    el("div", { class: "filtro" }, el("span", { class: "suave" }, `Dados até ${dataBR(ultima)}`),
      el("button", { type: "button", class: "secundario peq nao-imprime pdf-btn", onclick: imprime }, "Exportar PDF")),
    el("div", { class: "grupos" },
      el("section", { class: "grupo mes" }, cabMes, boxMes),
      el("section", { class: "grupo agora" }, cabAgora, boxAgora)),
    boxGrade);
  desenha();
}
