"use strict";
// =====================================================================
// 141 // CATÁLOGO DE TÍTULOS E TALENTOS
// Substitui o "+ ADICIONAR" das caixas de Títulos de personagem e Talentos:
// o jogador escolhe do Livro do Jogador (TITULOS / TALENTOS em livro.js).
// =====================================================================
const TCAT = (() => {
  const E = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const CFG = {
    titles: { fonte: () => TITULOS, titulo: "TÍTULOS DE PERSONAGEM", ico: "◆", busca: "Buscar título..." },
    talents: { fonte: () => TALENTOS, titulo: "TALENTOS", ico: "✦", busca: "Buscar talento..." },
  };
  let el = null, lista = "titles", q = "";

  function monta() {
    el = document.createElement("div"); el.id = "ttCat"; el.className = "acat tcat";
    el.innerHTML = `<div class="acat-in" role="dialog" aria-label="Catálogo"><span class="corner c1"></span><span class="corner c2"></span><span class="corner c3"></span><span class="corner c4"></span>
      <div class="acat-h"><span id="tcatT"></span><button class="btn ico" data-tcat-x title="Fechar" data-nosfx>×</button></div>
      <div class="tcat-info" id="tcatInfo"></div>
      <input class="in" id="tcatQ" type="search" autocomplete="off">
      <div class="tcat-list" id="tcatList"></div>
      <p class="note acat-f">Texto do Livro do Jogador 1.4.1. Depois de adicionar, dá para editar o card para anotar escolhas (ex.: o tipo de inimigo favorito).</p></div>`;
    document.body.appendChild(el);
    el.addEventListener("click", e => {
      if (e.target === el || e.target.closest("[data-tcat-x]")) return fechar();
      const b = e.target.closest("[data-tcat-add]"); if (b) return adiciona(b.dataset.tcatAdd);
      const r = e.target.closest(".tcat-it"); if (r && !e.target.closest("button")) { r.classList.toggle("open"); }
    });
    el.querySelector("#tcatQ").addEventListener("input", e => { q = e.target.value; render(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && el.classList.contains("show")) { e.stopImmediatePropagation(); fechar(); } }, true);
  }
  const tem = n => LISTS[lista].some(x => norm(x.name) === norm(n));
  function info() {
    if (lista === "titles") {
      const lvl = Math.max(1, Math.min(20, parseInt(document.getElementById("char-level").value) || 1));
      const lib = TITLE_LEVELS.filter(l => l <= lvl).length, n = LISTS.titles.length;
      return `<b>${n}</b> NA FICHA // <b>${lib}</b> LIBERADO${lib === 1 ? "" : "S"} ATÉ O NÍVEL ${lvl} <span>(TÍTULOS NOS NÍVEIS ${TITLE_LEVELS.join(", ")})</span>${n > lib ? '<em>ACIMA DO LIMITE DO NÍVEL</em>' : ""}`;
    }
    return `<b>${LISTS.talents.length}</b> NA FICHA <span>// TALENTOS VÊM DA HUMANIDADE OU TROCANDO UM AUMENTO DE ATRIBUTO</span>`;
  }
  function render() {
    const C = CFG[lista], L = C.fonte(), k = norm(q).trim();
    const vis = L.filter(x => !k || norm(x.name + " " + x.desc).includes(k));
    el.querySelector("#tcatT").innerHTML = `${C.ico} CATÁLOGO // ${C.titulo} // <b>${vis.length}</b>`;
    el.querySelector("#tcatInfo").innerHTML = info();
    el.querySelector("#tcatList").innerHTML = vis.map(x => {
      const ja = tem(x.name);
      return `<div class="tcat-it${ja ? " ja" : ""}"><div class="tcat-top"><b>${E(x.name)}</b>${ja ? '<i>NA FICHA</i>' : ""}<button class="btn sm${ja ? "" : " acc"}" data-tcat-add="${E(x.name)}" data-nosfx>${ja ? "+ DE NOVO" : "+ ADICIONAR"}</button></div>
        <p>${E(x.desc).replace(/\n/g, "<br>")}</p><span class="tcat-mais" aria-hidden="true">VER TUDO ▾</span></div>`;
    }).join("") || '<div class="empty">NADA ENCONTRADO</div>';
    // "ver tudo" só onde o texto passa do limite
    el.querySelectorAll(".tcat-it").forEach(r => { const p = r.querySelector("p"); r.classList.toggle("curto", p.scrollHeight <= p.clientHeight + 2); });
  }
  function adiciona(nome) {
    const x = CFG[lista].fonte().find(t => t.name === nome); if (!x) return;
    LISTS[lista].push({ name: x.name, desc: x.desc });
    renderList(lista); update(); changed();
    sfx("clique"); toast(`${x.name} ADICIONADO EM ${lista === "titles" ? "TÍTULOS" : "TALENTOS"}`);
    fechar(true);
  }
  function abrir(l) {
    if (!CFG[l]) return;
    if (!el) monta();
    lista = l; q = "";
    const inp = el.querySelector("#tcatQ"); inp.value = ""; inp.placeholder = CFG[l].busca;
    el.classList.add("show"); document.body.classList.add("acat-on"); render(); sfx("abrir");
    el.querySelector("#tcatList").scrollTop = 0;
    setTimeout(() => { if (!matchMedia("(pointer:coarse)").matches) inp.focus(); }, 60);
  }
  function fechar(silencioso) {
    if (!el || !el.classList.contains("show")) return;
    el.classList.remove("show"); document.body.classList.remove("acat-on"); if (!silencioso) sfx("fechar");
  }
  document.addEventListener("click", e => { const b = e.target.closest("[data-tcat]"); if (b) abrir(b.dataset.tcat); });
  return { abrir, fechar };
})();
window.TCAT = TCAT;
