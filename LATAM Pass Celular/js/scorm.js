function procurarNaJanela(inicio) {
  let atual = inicio;

  // O conteúdo pode ser aberto pelo LMS em um iframe ou em outra janela.
  for (let nivel = 0; atual && nivel < 20; nivel += 1) {
    try {
      if (typeof atual.API_1484_11?.Initialize === "function") {
        return atual.API_1484_11;
      }
      if (atual.parent === atual) break;
      atual = atual.parent;
    } catch {
      break;
    }
  }
  return null;
}

function verdadeiro(valor) {
  return valor === true || valor === "true";
}

export function iniciarRegistro(janela = window) {
  const api = procurarNaJanela(janela) ?? procurarNaJanela(janela.opener);
  if (!api) return { registrarTela() {}, salvar() {}, encerrar() {} };

  function chamar(metodo, ...args) {
    try {
      return api[metodo](...args);
    } catch (erro) {
      console.warn("Falha na comunicação SCORM", metodo, erro);
      return null;
    }
  }

  if (!verdadeiro(chamar("Initialize", ""))) {
    return { registrarTela() {}, salvar() {}, encerrar() {} };
  }

  const inicio = Date.now();
  const statusInicial = chamar("GetValue", "cmi.completion_status");
  let concluido = statusInicial === "completed";
  let aberto = true;
  if (!concluido && statusInicial !== "incomplete") {
    chamar("SetValue", "cmi.completion_status", "incomplete");
  }

  function salvar() {
    if (aberto) chamar("Commit", "");
  }

  return {
    registrarTela(id, saldoVisivel) {
      if (!aberto) return;
      chamar("SetValue", "cmi.location", id);
      if (saldoVisivel && !concluido) {
        concluido = verdadeiro(chamar("SetValue", "cmi.completion_status", "completed"));
      }
      salvar();
    },
    salvar,
    encerrar() {
      if (!aberto) return;
      const segundos = Math.max(0, Math.floor((Date.now() - inicio) / 1000));
      chamar("SetValue", "cmi.session_time", `PT${segundos}S`);
      chamar("SetValue", "cmi.exit", "normal");
      salvar();
      chamar("Terminate", "");
      aberto = false;
    },
  };
}
