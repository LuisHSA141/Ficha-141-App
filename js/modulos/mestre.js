"use strict";
// =====================================================================
// 141 // MODO MESTRE: entrada com senha numérica
// A senha não fica escrita no código: só o hash SHA-256 de "141:<senha>".
// Para trocar a senha, gere o hash novo e substitua HASH abaixo
// (ex.: no terminal: printf '141:NOVASENHA' | sha256sum).
// Observação: é uma trava de interface, não segurança de verdade (tudo roda no aparelho).
// =====================================================================
const MESTRE = (() => {
  const HASH = "a139ff11447e0ed8312a8311164952fa3f82e7e3494387a8000edbadd61d159f";
  // senha da versão LITE (para os jogadores): sem loja, bestiário e encontro
  const HASH_LITE = "e835a653571d67b6f9d1fbf0eb6391db502b0902863982f83977a169ea5e859c";
  const TAM = 7, MAX_ERROS = 5, BLOQUEIO = 30;   // dígitos, tentativas, segundos
  const K_SESSAO = "ficha141_mestreOk";
  let digitos = "", erros = 0, travadoAte = 0, timer = 0, el = null;

  async function sha(t) {
    if (window.crypto && crypto.subtle) {
      const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
      return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
    }
    return "";
  }
  // devolve "mestre", "lite" ou "" (sem acesso nesta sessão)
  const liberado = () => { try { const v = sessionStorage.getItem(K_SESSAO); return v === "1" || v === "mestre" ? "mestre" : v === "lite" ? "lite" : ""; } catch (e) { return ""; } };

  function monta() {
    el = document.createElement("div");
    el.className = "modal gm-m"; el.id = "gmPin";
    const teclas = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "⌫", "0", "OK"];
    el.innerHTML = `<div class="modal-box gm-box"><span class="corner c1"></span><span class="corner c2"></span><span class="corner c3"></span><span class="corner c4"></span>
      <div class="inter-top"><span>◆ MODO MESTRE // AUTENTICAÇÃO</span><button class="fx-close" data-gm-x aria-label="Fechar" data-nosfx>×</button></div>
      <div class="gm-sub">DIGITE A SENHA DE ACESSO DO MESTRE</div>
      <div class="gm-slots" id="gmSlots" aria-live="polite">${"<i></i>".repeat(TAM)}</div>
      <div class="gm-msg" id="gmMsg">AGUARDANDO CÓDIGO</div>
      <div class="gm-pad">${teclas.map(t => `<button class="gm-k${t === "OK" ? " ok" : t === "⌫" ? " del" : ""}" data-k="${t}" data-nosfx${t === "⌫" ? ' aria-label="Apagar"' : ""}>${t}</button>`).join("")}</div>
      <div class="gm-foot"><span>TENTATIVAS: <b id="gmTent">${MAX_ERROS}</b></span><span>SN-141 // ACESSO RESTRITO</span></div>
    </div>`;
    document.body.appendChild(el);
    el.addEventListener("click", e => {
      if (e.target === el || e.target.closest("[data-gm-x]")) return fechar();
      const k = e.target.closest("[data-k]"); if (k) tecla(k.dataset.k);
    });
    document.addEventListener("keydown", e => {
      if (!el.classList.contains("show")) return;
      if (/^[0-9]$/.test(e.key)) { e.preventDefault(); tecla(e.key); }
      else if (e.key === "Backspace") { e.preventDefault(); tecla("⌫"); }
      else if (e.key === "Enter") { e.preventDefault(); tecla("OK"); }
      else if (e.key === "Escape") { e.preventDefault(); fechar(); }
      e.stopImmediatePropagation();
    }, true);
  }
  function desenha(estado) {
    const s = el.querySelectorAll("#gmSlots i");
    s.forEach((x, i) => { x.className = i < digitos.length ? "on" : ""; });
    el.querySelector("#gmSlots").className = "gm-slots" + (estado ? " " + estado : "");
    el.querySelector("#gmTent").textContent = Math.max(0, MAX_ERROS - erros);
  }
  function msg(t, cls) { const m = el.querySelector("#gmMsg"); m.textContent = t; m.className = "gm-msg" + (cls ? " " + cls : ""); }
  function travado() { return Date.now() < travadoAte; }
  function contaBloqueio() {
    clearInterval(timer);
    const passo = () => {
      const s = Math.ceil((travadoAte - Date.now()) / 1000);
      if (s <= 0) { clearInterval(timer); erros = 0; desenha(); msg("AGUARDANDO CÓDIGO"); el.classList.remove("gm-lock"); return; }
      msg(`SISTEMA BLOQUEADO // AGUARDE ${s}s`, "err");
    };
    el.classList.add("gm-lock"); passo(); timer = setInterval(passo, 250);
  }
  async function tecla(k) {
    if (travado() || el.classList.contains("gm-ok")) return;
    if (k === "⌫") { digitos = digitos.slice(0, -1); sfx("hover"); desenha(); msg("AGUARDANDO CÓDIGO"); return; }
    if (k === "OK") return confere();
    if (digitos.length >= TAM) return;
    if (!digitos) msg("AGUARDANDO CÓDIGO");
    digitos += k; sfx("hover"); desenha();
    if (digitos.length === TAM) confere();
  }
  async function confere() {
    if (!digitos) { sfx("errado"); msg("DIGITE A SENHA", "err"); return; }
    const h = await sha("141:" + digitos), modo = h === HASH ? "mestre" : h === HASH_LITE ? "lite" : "";
    if (modo) {
      try { sessionStorage.setItem(K_SESSAO, modo); } catch (e) {}
      el.classList.add("gm-ok"); desenha("ok"); msg(modo === "lite" ? "ACESSO CONCEDIDO // MODO LITE" : "ACESSO CONCEDIDO // BEM-VINDO, MESTRE", "ok"); sfx("clique");
      setTimeout(() => { fechar(true); entrou(modo); }, 900);
      return;
    }
    erros++; digitos = ""; sfx("errado"); desenha("err");
    setTimeout(() => desenha(), 450);
    if (erros >= MAX_ERROS) { travadoAte = Date.now() + BLOQUEIO * 1000; contaBloqueio(); }
    else msg(`ACESSO NEGADO // ${MAX_ERROS - erros} TENTATIVA${MAX_ERROS - erros === 1 ? "" : "S"}`, "err");
  }
  function entrou(modo) { if (window.MESTRE_PAINEL) MESTRE_PAINEL.abrir(modo || liberado() || "mestre"); }

  function entrar() {
    if (liberado()) { sfx("clique"); entrou(liberado()); return; }
    if (!el) monta();
    digitos = ""; el.classList.remove("gm-ok"); desenha();
    if (travado()) contaBloqueio(); else msg("AGUARDANDO CÓDIGO");
    el.classList.add("show"); sfx("abrir");
    setTimeout(() => { const b = el.querySelector('[data-k="1"]'); if (b && !matchMedia("(pointer:coarse)").matches) b.focus(); }, 30);
  }
  function fechar(silencioso) {
    if (!el || !el.classList.contains("show")) return;
    el.classList.remove("show"); clearInterval(timer);
    if (!silencioso) sfx("fechar");
    const g = document.getElementById("gmBtn"); if (g) g.focus({ preventScroll: true });
  }
  // esquece o acesso desta sessão e pede a senha de novo (trocar entre Mestre e Lite)
  function trocar() { try { sessionStorage.removeItem(K_SESSAO); } catch (e) {} entrar(); }
  return { entrar, fechar, trocar, get liberado() { return liberado(); } };
})();
window.MESTRE = MESTRE;
