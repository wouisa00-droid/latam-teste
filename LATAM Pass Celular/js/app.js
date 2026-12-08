import { iniciarRegistro } from "./scorm.js";

const elementos = {
  tela: document.querySelector("#tela"),
  captura: document.querySelector("#captura"),
  titulo: document.querySelector("#titulo"),
  descricao: document.querySelector("#descricao"),
  acoes: document.querySelector("#acoes"),
  status: document.querySelector("#status"),
  audio: document.querySelector("#narracao"),
  ouvir: document.querySelector("#ouvir"),
  erroAudio: document.querySelector("#erro-audio"),
};

const arquivoConfiguracao = "assets/config/piloto_wallet_mobile.json";
let registro;
let telaAtual;
let tentativaDeAudio = 0;

function mensagemDeAudio(texto) {
  elementos.erroAudio.textContent = texto;
  elementos.erroAudio.hidden = !texto;
}

function tocarNarracao() {
  const tentativa = ++tentativaDeAudio;
  elementos.ouvir.hidden = true;
  mensagemDeAudio("");

  elementos.audio.play().catch((erro) => {
    if (tentativa !== tentativaDeAudio || erro.name === "AbortError") return;

    if (erro.name === "NotAllowedError") {
      elementos.ouvir.hidden = false;
    } else {
      mensagemDeAudio("Áudio indisponível. Você pode continuar pela tela.");
    }
  });
}

function criarAcao(acao) {
  const botao = document.createElement("button");
  botao.type = "button";
  botao.className = "alvo";
  botao.setAttribute("aria-label", acao.rotulo);

  const { x, y, largura, altura } = acao.areaPercentual;
  botao.style.setProperty("--x", `${x}%`);
  botao.style.setProperty("--y", `${y}%`);
  botao.style.setProperty("--largura", `${largura}%`);
  botao.style.setProperty("--altura", `${altura}%`);
  botao.dataset.destino = acao.destino;
  return botao;
}

function descrever(etapa, demonstracao) {
  if (!etapa.saldoVisivel) return etapa.descricaoDaTela;

  const moeda = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: demonstracao.moeda,
  });
  return `Saldo total: ${moeda.format(demonstracao.saldoTotal)}. Valor fictício da simulação.`;
}

function exibirEtapa(etapa, demonstracao, porTeclado = false) {
  if (telaAtual === etapa) return;
  telaAtual = etapa;
  elementos.tela.dataset.etapa = etapa.id;

  const { largura, altura } = etapa.dimensoesDaImagem;
  elementos.tela.style.setProperty("--proporcao", largura / altura);
  elementos.titulo.textContent = etapa.titulo;
  elementos.descricao.textContent = descrever(etapa, demonstracao);
  elementos.captura.width = largura;
  elementos.captura.height = altura;
  elementos.captura.src = etapa.tela;
  elementos.acoes.replaceChildren(...etapa.acoes.map(criarAcao));
  elementos.tela.hidden = false;
  elementos.status.hidden = true;

  if (porTeclado) elementos.titulo.focus({ preventScroll: true });

  // Uma única instância de áudio interrompe a faixa anterior ao mudar de etapa.
  elementos.audio.pause();
  if (elementos.audio.getAttribute("src") !== etapa.audio) {
    elementos.audio.src = etapa.audio;
  }
  tocarNarracao();

  elementos.captura.decode().then(() => {
    if (telaAtual === etapa) registro.registrarTela(etapa.id, etapa.saldoVisivel);
  }).catch(() => {
    if (telaAtual !== etapa) return;
    ++tentativaDeAudio;
    elementos.audio.pause();
    elementos.ouvir.hidden = true;
    elementos.tela.hidden = true;
    elementos.status.textContent =
      "Erro ao carregar a tela. Recarregue a página para voltar à Home.";
    elementos.status.hidden = false;
  });
}

async function carregar() {
  try {
    const resposta = await fetch(arquivoConfiguracao);
    if (!resposta.ok) throw new Error(`Configuração HTTP ${resposta.status}`);

    const config = await resposta.json();
    const etapas = new Map(config.etapasWallet.map((etapa) => [etapa.id, etapa]));
    const inicial = etapas.get(config.etapaInicial);

    if (!inicial || etapas.size !== config.etapasWallet.length
      || [...etapas.values()].some((etapa) => etapa.acoes.some((acao) => !etapas.has(acao.destino)))) {
      throw new Error("A configuração contém etapas ou destinos inválidos.");
    }

    const { volumeInicialPercentual, volumeMinimoPercentual, volumeMaximoPercentual } = config.player;
    const volume = Math.max(
      volumeMinimoPercentual,
      Math.min(volumeMaximoPercentual, volumeInicialPercentual),
    );
    elementos.audio.volume = volume / 100;

    registro = iniciarRegistro();

    elementos.ouvir.addEventListener("click", () => {
      const primeiraAcao = elementos.acoes.querySelector("button");
      primeiraAcao?.focus({ preventScroll: true });
      tocarNarracao();
    });

    elementos.acoes.addEventListener("click", (evento) => {
      const botao = evento.target.closest("button[data-destino]");
      if (botao) exibirEtapa(etapas.get(botao.dataset.destino), config.demonstracao, evento.detail === 0);
    });

    window.addEventListener("pagehide", (evento) => {
      if (evento.persisted) registro.salvar();
      else registro.encerrar();
    });

    const abertura = document.getElementById("abertura");
    const abrirApp = document.getElementById("abrir-app");

    elementos.audio.src = inicial.audio;
    elementos.audio.load();
    elementos.status.hidden = true;
    abertura.hidden = false;

    abrirApp.addEventListener("click", () => {
      abertura.hidden = true;
      elementos.tela.classList.add("entrada-app");
      exibirEtapa(inicial, config.demonstracao, true);
    }, { once: true });
  } catch (erro) {
    console.error(erro);
    elementos.status.textContent =
      "Não foi possível abrir o simulador. Confira se a pasta assets está na raiz e abra o index.html por um servidor local.";
  }
}

carregar();