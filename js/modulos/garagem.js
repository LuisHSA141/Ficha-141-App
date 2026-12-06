"use strict";
// =====================================================================
// 141 // GARAGEM
// Aberta pelo menu inicial. Três abas:
//   MEUS VEÍCULOS: os veículos do grupo, cada um como uma ficha, com PV, estados de dano, munição e Titã
//   CATÁLOGO:      as fichas do Guia dos Veículos (veiculos-catalogo.js)
//   REGRAS:        resumo das regras de veículos do Livro do Jogador e do Guia
// Veículo próprio: { uid, id (do catálogo) OU custom (ficha inteira), apelido, pv, pane, reparo, mun, arr, nucleo, colapso, notas }
// Arquivo: { projeto141: "veiculo", versao: 1, veiculo: { ficha completa }, catalogo: id?, estado: { ... } }
// Fica salva só neste aparelho (localStorage), separada das fichas.
// =====================================================================
const GARAGEM = (() => {
  const KEY = "ficha141_garagem";
  const E = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const dado = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return 1 + a[0] % n; };
  const uidNovo = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const CATS = ["Leve", "Médio", "Pesado", "Militar", "Facção"], AMBS = ["Terrestre", "Aquático", "Aéreo"];
  const COBS = ["Nenhuma", "Parcial", "Três quartos", "Total"];
  const ICOS = { moto: "Moto", carro: "Carro", esportivo: "Esportivo", suv: "SUV / picape", pesado: "Caminhão / blindado", tanque: "Tanque", heli: "Helicóptero", aviao: "Avião", barco: "Barco", drone: "Drone", mecha: "Mecha" };

  // ---------- dados ----------
  const catV = id => VEICULOS.find(v => v.id === id);
  const catA = id => VEIC_ARMAS.find(a => a.id === id);
  // ficha completa de um veículo do catálogo, no mesmo formato de um veículo próprio
  function fichaCat(v) {
    return { nome: v.nome, tipo: v.tipo, cat: v.cat, amb: v.amb, ico: v.ico, ca: v.ca, pv: v.pv, bld: v.bld, vel: v.vel, man: v.man, desl: v.desl, cap: v.cap, cob: v.cob, desc: v.desc,
      tracos: v.tracos.map(t => Object.assign({}, t)), armas: v.armas.map(id => Object.assign({}, catA(id))), composta: !!v.composta, titan: v.titan ? Object.assign({}, v.titan) : null };
  }
  const VC = {};   // cache das fichas do catálogo
  function V(g) { if (g.custom) return g.custom; return VC[g.id] || (VC[g.id] = fichaCat(catV(g.id))); }
  const tem = (v, n) => (v.tracos || []).some(t => t.n === n);
  // limpa e valida uma ficha vinda de arquivo ou do editor
  function limpaFicha(o) {
    const s = (x, n = 200) => String(x ?? "").slice(0, n), i = (x, d = 0) => { const n = parseInt(x); return isNaN(n) ? d : n; };
    const f = {
      nome: s(o.nome, 60).trim() || "VEÍCULO SEM NOME", tipo: s(o.tipo, 60), cat: CATS.includes(o.cat) ? o.cat : "Médio", amb: AMBS.includes(o.amb) ? o.amb : "Terrestre",
      ico: ICOS[o.ico] ? o.ico : "carro", ca: i(o.ca, 10), pv: Math.max(1, i(o.pv, 50)), bld: Math.max(0, i(o.bld)), vel: Math.max(0, Math.min(9, i(o.vel, 3))), man: Math.max(-5, Math.min(5, i(o.man))),
      desl: s(o.desl, 30), cap: s(o.cap, 80), cob: s(o.cob, 60), desc: s(o.desc, 600),
      tracos: (Array.isArray(o.tracos) ? o.tracos : []).slice(0, 20).map(t => ({ n: s(t && t.n, 80), d: s(t && t.d, 1200), nucleo: !!(t && t.nucleo) })).filter(t => t.n || t.d),
      armas: (Array.isArray(o.armas) ? o.armas : []).slice(0, 10).map(a => ({ id: s(a && a.id, 60) || "a" + uidNovo(), nome: s(a && a.nome, 80), dano: s(a && a.dano, 80), disparos: s(a && a.disparos, 10), alcance: s(a && a.alcance, 40), esp: s(a && a.esp, 600), mun: a && i(a.mun) > 0 ? i(a.mun) : undefined })).filter(a => a.nome),
      composta: !!o.composta, titan: o.titan ? { arrancada: Math.max(1, Math.min(6, i(o.titan.arrancada, 2))) } : null,
    };
    // ids únicos para as armas (a munição é guardada por id)
    const vistos = new Set(); f.armas.forEach(a => { while (vistos.has(a.id)) a.id += "x"; vistos.add(a.id); });
    return f;
  }

  let G = [];
  try { const o = JSON.parse(localStorage.getItem(KEY) || "[]"); if (Array.isArray(o)) G = o.filter(x => x && (x.custom || catV(x.id))); } catch (e) {}
  // EXT: veículos que moram fora da garagem (os do Modo Mestre). Usam a mesma ficha e os mesmos botões.
  let EXT = null;
  const salva = () => { try { localStorage.setItem(KEY, JSON.stringify(G)); } catch (e) {} if (EXT) EXT.salvar(); };

  let el = null, aba = "meus", fSec = "", fAmb = "", q = "", ultimo = {}, ED = null;

  // ---------- ícones ----------
  const ICO = {
    moto: '<circle cx="5.5" cy="16" r="3"/><circle cx="18.5" cy="16" r="3"/><path d="M5.5 16l4-6h5l4 6M9.5 10l-1.5-3H5M14 10l1.5-3h3"/>',
    carro: '<path d="M3 15v-3l2.5-4.5h9L18 11h2.5a1.5 1.5 0 011.5 1.5V15"/><path d="M2 15h20"/><circle cx="7" cy="16.5" r="2"/><circle cx="17" cy="16.5" r="2"/><path d="M6 11h11"/>',
    esportivo: '<path d="M1.5 15.5v-1.8l3-1.2 4-3.2h5.5l4.5 3.2 3.5.6a1.5 1.5 0 011.2 1.5v.9"/><path d="M1.5 15.5h21"/><circle cx="6.5" cy="16.2" r="1.8"/><circle cx="17.5" cy="16.2" r="1.8"/><path d="M9 12.5h8M20.5 11l1.8-1.5"/>',
    suv: '<path d="M2.5 16V10l2-4h11.5l2.5 4H21a1 1 0 011 1v5"/><path d="M2 16h20"/><circle cx="6.5" cy="16.5" r="2"/><circle cx="17.5" cy="16.5" r="2"/><path d="M8 6v4M13 6v4M2.5 10H18M5 4h10"/>',
    pesado: '<path d="M2 16V6h11v10M13 9h5l3.5 4v3H13"/><circle cx="6" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
    tanque: '<rect x="3" y="13" width="18" height="5" rx="2.5"/><path d="M6 13l1.5-4h8l1.5 4M13 10.5h8.5"/><circle cx="7" cy="15.5" r=".8"/><circle cx="12" cy="15.5" r=".8"/><circle cx="17" cy="15.5" r=".8"/>',
    heli: '<path d="M3 5h18M12 5v3"/><path d="M6 13a6 4 0 0112 0v1H6z"/><path d="M18 13h4l1-2M8 18h8M10 14v4M14 14v4"/>',
    aviao: '<path d="M12 2l1.5 7 8 4v2l-8-2-1 6 3 2v1.5L12 21l-3.5 1.5V21l3-2-1-6-8 2v-2l8-4z"/>',
    barco: '<path d="M2 15h20l-3 5H5z"/><path d="M6 15V9h8l3 6M9 9V5"/>',
    drone: '<path d="M4 12h16M12 9v6"/><path d="M8 12l-2 4M16 12l2 4"/><rect x="9" y="9" width="6" height="4" rx="1"/><path d="M2 7h5M17 7h5"/>',
    mecha: '<rect x="8" y="3" width="8" height="6" rx="1"/><path d="M6 10h12v4H6zM9 14l-2 7M15 14l2 7M5 21h4M15 21h4M6 11H3v4M18 11h3v4"/>',
  };
  const ico = k => `<svg class="gar-ic" viewBox="0 0 24 24" aria-hidden="true">${ICO[k] || ICO.carro}</svg>`;
  // imagem do veículo (no lugar do ícone): guardada reduzida, em WebP/JPEG, dentro do próprio veículo
  const icoG = (g, v) => g && g.img ? `<img class="gar-thumb" src="${E(g.img)}" alt="">` : ico(v.ico);
  const imgOk = s => typeof s === "string" && /^data:image\/(png|jpe?g|webp|gif);base64,/.test(s) && s.length < 700000;
  function reduzImagem(file, lado = 640) {
    return new Promise((ok, erro) => {
      if (!file || !/^image\//.test(file.type)) return erro(new Error("tipo"));
      if (file.size > 15 * 1024 * 1024) return erro(new Error("grande"));
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const k = Math.min(1, lado / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), h = Math.max(1, Math.round(im.naturalHeight * k));
        const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(im, 0, 0, w, h);
        URL.revokeObjectURL(url);
        let d = c.toDataURL("image/webp", .82); if (!d.startsWith("data:image/webp")) d = c.toDataURL("image/jpeg", .82);
        ok(d);
      };
      im.onerror = () => { URL.revokeObjectURL(url); erro(new Error("ler")); };
      im.src = url;
    });
  }
  let imgAlvo = null;   // uid do veículo que vai receber a imagem escolhida
  function pedeImagem(uid) { if (!el) monta(); imgAlvo = uid; const i = el.querySelector("#garImg"); i.value = ""; i.click(); }
  async function recebeImagem(f) {
    try {
      const d = await reduzImagem(f);
      if (imgAlvo === "ED") { if (ED) { ED.img = d; guardaRolagem(desenhaEditor); } }
      else { const g = gOf(imgAlvo); if (!g) return; g.img = d; salva(); atualiza(); }
      sfx("clique");
    } catch (e) { sfx("errado"); toast(e.message === "grande" ? "IMAGEM GRANDE DEMAIS (MÁX. 15MB)" : "NÃO FOI POSSÍVEL USAR ESSA IMAGEM", true); }
  }

  // ---------- estado de dano ----------
  function estado(v, g) {
    if (g.colapso != null) return g.colapso > 0 ? { k: "colapso", n: "COLAPSO" } : { k: "destruido", n: "EXPLODIU" };
    const r = g.pv / v.pv;
    if (g.pv <= 0) return { k: "destruido", n: "DESTRUÍDO" };
    if (r < .25) return { k: "grave", n: "DANO GRAVE" };
    if (r < .5) return { k: "medio", n: "DANO MÉDIO" };
    if (r < .75) return { k: "leve", n: "DANO LEVE" };
    return { k: "ok", n: "INTACTO" };
  }
  // Velocidade e Manobrabilidade com os efeitos dos estados (a partir do Dano Médio: manobra -2)
  function efetivo(v, g) {
    const s = estado(v, g).k;
    let vel = v.vel, man = v.man;
    if (s === "medio" && !tem(v, "Confiável")) vel = Math.max(0, vel - 1);
    if (s === "grave") vel = Math.floor(v.vel / 2);
    if (s === "medio" || s === "grave") man -= 2;
    return { vel, man };
  }
  const EFEITO = {
    ok: "", leve: "Arranhões e vidros trincados, sem efeito mecânico.",
    medio: "A Velocidade cai 1 ponto e os testes de manobra têm -2.",
    grave: "A Velocidade cai pela metade. No início de cada turno do motorista, role 1d6: com 1, o veículo entra em pane e para até receber um Reparo de Emergência.",
    destruido: "O veículo fica inutilizável. Cada ocupante faz um teste de resistência de Destreza (CD 15) e sofre o dano de destruição da categoria numa falha, ou metade num sucesso.",
    colapso: "Blindagem 0 e PV de colapso. As armas funcionam, mas a Arrancada não. Quando os PV de colapso acabam, ou no fim do segundo turno do piloto em Colapso, o Titã explode: 6d6 de dano explosivo num raio de 6m, Destreza (CD 15) para metade. O piloto pode ejetar como Reação.",
  };
  const fmtMan = n => (n > 0 ? "+" : "") + n;

  // ---------- montagem ----------
  function monta() {
    el = document.createElement("div"); el.id = "garagem"; el.className = "gar";
    el.innerHTML = `<i class="th-stripes" aria-hidden="true"></i>
      <header class="gar-top">
        <button class="gar-back" data-gar-x data-nosfx>‹ MENU</button>
        <div class="gar-tt"><small>141 // PÁTIO</small><b>GARAGEM</b></div>
        <div class="gar-code" aria-hidden="true"><i class="th-sl"></i><span id="garCount">00</span></div>
      </header>
      <div class="gar-bar2"><nav class="gar-tabs" id="garTabs"></nav>
        <div class="gar-acts"><button class="btn sm acc" data-gar-criar data-nosfx>+ CRIAR VEÍCULO</button><label class="btn sm gar-file">⇩ ABRIR ARQUIVO<input type="file" id="garArq" accept=".json,application/json" multiple></label></div></div>
      <section class="gar-body" id="garBody"></section>
      <div class="gar-det" id="garDet" hidden></div>
      <input type="file" id="garImg" accept="image/*" hidden>`;
    document.body.appendChild(el);
    el.addEventListener("click", clique);
    el.addEventListener("input", digita);
    el.addEventListener("change", digita);
    el.querySelector("#garArq").addEventListener("change", e => { abreArquivos(e.target.files); e.target.value = ""; });
    el.querySelector("#garImg").addEventListener("change", e => { if (e.target.files[0]) recebeImagem(e.target.files[0]); });
    // arrastar arquivo para a garagem (PC)
    el.addEventListener("dragover", e => { if ([...(e.dataTransfer.types || [])].includes("Files")) { e.preventDefault(); el.classList.add("gar-drop"); } });
    el.addEventListener("dragleave", e => { if (e.target === el || !el.contains(e.relatedTarget)) el.classList.remove("gar-drop"); });
    el.addEventListener("drop", e => { if (!e.dataTransfer.files.length) return; e.preventDefault(); el.classList.remove("gar-drop"); abreArquivos(e.dataTransfer.files); });
    document.addEventListener("keydown", e => {
      if (!el.classList.contains("show")) return;
      if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); if (!$det().hidden) fechaDet(); else if (sobre) fechaSobre(); else fechar(); }
    }, true);
  }
  const $det = () => el.querySelector("#garDet");

  function tabs() {
    const T = [["meus", `MEUS VEÍCULOS <em>${G.length}</em>`], ["cat", `CATÁLOGO <em>${VEICULOS.length}</em>`], ["regras", "REGRAS"]];
    el.querySelector("#garTabs").innerHTML = T.map(([k, n]) => `<button class="gar-tab${aba === k ? " on" : ""}" data-gar-tab="${k}" data-nosfx>${n}</button>`).join("");
    el.querySelector("#garCount").textContent = String(G.length).padStart(2, "0");
  }
  function render() {
    tabs();
    const b = el.querySelector("#garBody");
    b.innerHTML = aba === "meus" ? meus() : aba === "cat" ? catalogo() : regras();
    b.className = "gar-body gar-v-" + aba;
  }

  // ---------- pedaços de ficha ----------
  const cel = (l, x, extra = "") => `<div${extra}><small>${l}</small><b>${x}</b></div>`;
  function cellsFicha(v, g) {
    const C = VEIC_CAT[v.cat] || {};
    let ca = v.ca, pv = v.pv, bld = v.bld, vel = v.vel, man = fmtMan(v.man);
    if (g) {
      const ef = efetivo(v, g), col = g.colapso != null;
      bld = col ? `0 <em>COLAPSO</em>` : v.bld;
      vel = ef.vel !== v.vel ? `${ef.vel} <em>(${v.vel})</em>` : v.vel;
      man = ef.man !== v.man ? `${fmtMan(ef.man)} <em>(${fmtMan(v.man)})</em>` : fmtMan(v.man);
      pv = `${v.pv} <em>MÁX.</em>`;
    }
    return `<div class="gar-cells">${cel("CA", ca)}${cel("PV", pv)}${cel("BLINDAGEM", bld)}${cel("VELOCIDADE", vel)}${cel("MANOBRA", man)}${cel("DESLOCAMENTO", E(v.desl || "--"))}${cel("CAPACIDADE", E(v.cap || "--"))}${cel("COBERTURA", E(v.cob || "--"))}</div>
      <div class="gar-cells sm">${cel("P.E. NO PÁTIO", E(C.pe || "FORA DO PÁTIO"))}${cel("DANO DE COLISÃO", E((C.col || "--") + " contundente"))}${cel("DESTRUIÇÃO (OCUPANTES)", E(C.dest || "--"))}</div>`;
  }
  const tracosHTML = v => (v.tracos || []).length ? `<div class="gar-sec-t">TRAÇOS</div>` + v.tracos.map(t => `<div class="gar-tr${t.nucleo ? " nuc" : ""}"><b>${E(t.n)}</b><p>${E(t.d)}</p></div>`).join("") : "";
  function armaHTML(a, g) {
    const m = g && a.mun ? `<span class="gar-mun"><button class="step" data-gar-mun="${g.uid}|${E(a.id)}|-1" data-nosfx aria-label="Gastar">−</button><b>${g.mun[a.id] ?? a.mun}</b><small>/ ${a.mun}</small><button class="step" data-gar-mun="${g.uid}|${E(a.id)}|1" data-nosfx aria-label="Repor">+</button></span>` : "";
    return `<div class="gar-wp"><div class="gar-wp-h"><b>${E(a.nome)}</b>${m}</div><span class="gar-wp-s">${a.dano ? `<i>${E(a.dano)}</i>` : ""}${a.disparos ? `<i>${E(a.disparos)} DISP.</i>` : ""}${a.alcance ? `<i>${E(String(a.alcance).toUpperCase())}</i>` : ""}</span>${a.esp ? `<p>${E(a.esp)}</p>` : ""}</div>`;
  }
  const armasHTML = (v, g) => (v.armas || []).length ? `<div class="gar-sec-t">ARMAMENTO // ARMAS MONTADAS</div><p class="note">Não gastam P.E., não exigem proficiência e não usam a munição do operador. Ataque com Proef + Des, usando a própria Ação. Cada arma só pode ser usada por um operador por turno.</p>` + v.armas.map(a => armaHTML(a, g)).join("") : "";
  const catTag = v => `<span class="gar-cat c-${norm(v.cat)}">${E(v.cat.toUpperCase())}</span>`;

  // ---------- catálogo ----------
  function statLine(v) {
    return `<span class="gar-st"><i>CA <b>${v.ca}</b></i><i>PV <b>${v.pv}</b></i><i>BLD <b>${v.bld}</b></i><i>VEL <b>${v.vel}</b></i><i>MAN <b>${fmtMan(v.man)}</b></i></span>`;
  }
  function catalogo() {
    const k = norm(q).trim();
    const vis = VEICULOS.filter(v => (!fSec || v.sec === fSec) && (!fAmb || v.amb === fAmb) && (!k || norm(v.nome + " " + v.tipo + " " + v.cat + " " + v.amb).includes(k)));
    const chip = (grp, val, txt, n) => `<button class="gar-chip${(grp === "s" ? fSec : fAmb) === val ? " on" : ""}" data-gar-f="${grp}" data-v="${E(val)}" data-nosfx>${txt}${n != null ? ` <em>${n}</em>` : ""}</button>`;
    let h = `<div class="gar-filt"><input class="in" id="garQ" type="search" placeholder="Buscar veículo..." value="${E(q)}" autocomplete="off">
      <div class="gar-chips">${chip("s", "", "TODOS", VEICULOS.length)}${VEIC_SECOES.map(s => chip("s", s, s.toUpperCase(), VEICULOS.filter(v => v.sec === s).length)).join("")}</div>
      <div class="gar-chips">${chip("a", "", "QUALQUER AMBIENTE")}${AMBS.map(a => chip("a", a, a.toUpperCase())).join("")}</div></div>`;
    h += `<div class="gar-grid">` + (vis.map(v => `<button class="gar-card" data-gar-ver="${v.id}" data-nosfx>
        <span class="gar-card-h">${ico(v.ico)}<span><b>${E(v.nome)}</b><small>${E(v.tipo)}</small></span></span>
        <span class="gar-tags">${catTag(v)}<span class="gar-amb">${E(v.amb.toUpperCase())}</span>${v.armas.length ? '<span class="gar-arm">ARMADO</span>' : ""}${v.titan ? '<span class="gar-arm">TITÃ</span>' : ""}</span>
        ${statLine(v)}</button>`).join("") || '<div class="empty">NENHUM VEÍCULO ENCONTRADO</div>') + `</div>`;
    return h;
  }
  const cabFicha = v => `<div class="gar-fh">${ico(v.ico)}<div><b>${E(v.nome)}</b><small>${E([v.tipo, v.cat, v.amb].filter(Boolean).join(" // "))}</small></div></div>${v.desc ? `<p class="gar-desc">${E(v.desc)}</p>` : ""}`;
  function painel(titulo, corpo, acoes) {
    const d = $det();
    d.innerHTML = `<div class="gar-det-in"><span class="corner c1"></span><span class="corner c2"></span><span class="corner c3"></span><span class="corner c4"></span>
      <div class="gar-det-top"><span>${titulo}</span><button class="btn ico" data-gar-detx title="Fechar" data-nosfx>×</button></div>
      <div class="gar-det-sc">${corpo}</div>${acoes ? `<div class="gar-det-acts">${acoes}</div>` : ""}</div>`;
    d.hidden = false; sfx("abrir");
    d.querySelector(".gar-det-sc").scrollTop = 0;
  }
  function abreDet(id) {
    const c = catV(id); if (!c) return;
    const v = V({ id });
    painel("FICHA DO VEÍCULO", cabFicha(v) + cellsFicha(v) + tracosHTML(v) + armasHTML(v),
      `${v.cat === "Facção" ? '<p class="note">Veículo de Facção: não é vendido nem registrado no PÁTIO. Só entra por contrato, facção ou recompensa de campanha.</p>' : ""}<div class="gar-det-b"><button class="btn" data-gar-mod="${c.id}" data-nosfx>✎ USAR COMO MODELO</button><button class="btn acc" data-gar-add="${c.id}" data-nosfx>+ ADICIONAR À GARAGEM</button></div>`);
  }
  function fechaDet() { const d = $det(); if (d.hidden) return; d.hidden = true; ED = null; sfx("fechar"); if (sobre) fechaSobre(); }
  function fechaDetSil() { if (el) { $det().hidden = true; ED = null; } }

  // ---------- meus veículos ----------
  function prepara(g) {
    const v = V(g);
    g.mun = g.mun || {};
    (v.armas || []).forEach(a => { if (a.mun && g.mun[a.id] == null) g.mun[a.id] = a.mun; });
    if (v.titan) { if (g.arr == null) g.arr = v.titan.arrancada; if (g.nucleo == null) g.nucleo = false; if (g.colapso === undefined) g.colapso = null; }
    else { delete g.arr; delete g.nucleo; g.colapso = null; }
    if (g.pv == null || g.pv > v.pv) g.pv = v.pv;
    return g;
  }
  function novo(id) { const g = prepara({ uid: uidNovo(), id, apelido: "", pane: false, reparo: false, mun: {}, notas: "" }); G.unshift(g); salva(); return g; }
  function meus() {
    if (!G.length) return `<div class="gar-vazio">${ico("carro")}<b>GARAGEM VAZIA</b><p>Escolha um veículo no catálogo e toque em <b>+ ADICIONAR À GARAGEM</b>, crie um do zero em <b>+ CRIAR VEÍCULO</b> ou abra o arquivo que outro jogador mandou. Aqui você acompanha os PV, os estados de dano, a munição das armas montadas e as regras de Titã durante a missão.</p><button class="btn acc" data-gar-tab="cat" data-nosfx>ABRIR O CATÁLOGO</button></div>`;
    return `<div class="gar-meus">` + G.map(card).join("") + `</div>`;
  }
  function card(g) {
    const v = V(g), s = estado(v, g), C = VEIC_CAT[v.cat] || {};
    const col = g.colapso != null, max = col ? Math.floor(v.pv / 4) : v.pv, atual = col ? g.colapso : g.pv;
    const pct = Math.max(0, Math.min(100, atual / max * 100)), u = ultimo[g.uid];
    const modelo = g.custom ? (g.base ? `BASEADO EM ${E(g.base)}` : "VEÍCULO PRÓPRIO") : E(v.nome);
    const titan = v.titan ? `<div class="gar-titan"><span class="lbl">ARRANCADA</span><span class="gar-pips">${Array.from({ length: v.titan.arrancada }, (_, i) => `<button class="gar-pip${i < g.arr ? " on" : ""}" data-gar-arr="${g.uid}|${i}" title="Carga de Arrancada" data-nosfx></button>`).join("")}</span>
        <button class="btn sm" data-gar-act="arr1|${g.uid}" data-nosfx>+1 INÍCIO DO TURNO</button>
        <label class="gar-ck"><input type="checkbox" data-gar-nuc="${g.uid}"${g.nucleo ? " checked" : ""}> NÚCLEO USADO</label></div>` : "";
    return `<article class="gar-mv s-${s.k}${g.pane ? " pane" : ""}" data-uid="${g.uid}">
      <div class="gar-mv-h"><button class="gar-icb" data-gar-act="img|${g.uid}" title="${g.img ? "Trocar a imagem" : "Colocar uma imagem no lugar do ícone"}" data-nosfx>${icoG(g, v)}</button><div class="gar-mv-n"><input class="in gar-nick" data-gar-nick="${g.uid}" value="${E(g.apelido)}" placeholder="${E(v.nome)}" aria-label="Apelido do veículo" maxlength="40"><small>${modelo} // ${E([v.tipo, v.cat, v.amb].filter(Boolean).join(" // "))}</small></div>
        ${donoOk(g) && !ehExt(g) ? `<span class="gar-dono" title="Este veículo aparece na ficha deste operador">◆ ${E(donoNome(g))}</span>` : ""}<span class="gar-state">${s.n}${g.pane ? " // EM PANE" : ""}</span>
        <button class="btn ico" data-gar-act="edit|${g.uid}" title="${g.custom ? "Editar ficha" : "Personalizar (vira um veículo próprio)"}" data-nosfx>✎</button>
        <button class="btn ico" data-gar-act="file|${g.uid}" title="Baixar arquivo do veículo" data-nosfx>⇪</button>
        <button class="btn ico" data-gar-act="del|${g.uid}" title="${ehExt(g) ? "Tirar do canvas" : "Tirar da garagem"}" data-nosfx>×</button></div>
      <div class="gar-mv-g">
        <div class="gar-mv-f">${g.img ? `<div class="gar-foto"><img src="${E(g.img)}" alt="${E(g.apelido || v.nome)}"><button class="btn ico" data-gar-act="semimg|${g.uid}" title="Tirar a imagem (volta o ícone)" data-nosfx>×</button></div>` : ""}${v.desc ? `<p class="gar-desc">${E(v.desc)}</p>` : ""}${cellsFicha(v, g)}${tracosHTML(v)}${armasHTML(v, g)}</div>
        <div class="gar-mv-c">
          ${seletorPiloto(g)}
          <div class="gar-pv"><div class="gar-pv-n"><span>${col ? "PV DE COLAPSO" : "PV ATUAIS"}</span><b>${Math.max(0, atual)}</b><small>/ ${max}</small></div><div class="gar-bar"><i style="width:${pct}%"></i><u style="left:75%"></u><u style="left:50%"></u><u style="left:25%"></u></div></div>
          ${EFEITO[s.k] ? `<p class="gar-efx"><b>${s.n}:</b> ${E(EFEITO[s.k])}${s.k === "destruido" && g.colapso == null ? ` Dano de destruição: <b>${E(C.dest || "--")}</b>.${tem(v, "Bateria") ? "" : " Se usa combustível, pega fogo e explode no fim da rodada seguinte: 6d6 incendiário a até 6m, Destreza (CD 15) para metade."}` : ""}</p>` : ""}
          <div class="gar-dmg">
            <input class="in" type="number" min="0" inputmode="numeric" data-gar-n placeholder="valor" aria-label="Valor">
            <button class="btn sm" data-gar-act="tiro|${g.uid}" title="Dano reduzido pela Blindagem" data-nosfx>DANO</button>
            <button class="btn sm" data-gar-act="lanc|${g.uid}" title="Lançadores ignoram metade da Blindagem" data-nosfx>LANÇADOR</button>
            <button class="btn sm" data-gar-act="anti|${g.uid}" title="Ignora toda a Blindagem (Antiblindagem, abordagem)${v.composta ? ". Blindagem composta: Antiblindagem ignora só metade" : ""}" data-nosfx>ANTIBLINDAGEM</button>
            <button class="btn sm acc" data-gar-act="cura|${g.uid}" title="Recupera PV (oficina, Mecânico)" data-nosfx>+ PV</button>
          </div>
          ${u ? `<p class="gar-log">${E(u)}</p>` : ""}
          <div class="gar-tools">
            ${s.k === "grave" && !col ? `<button class="btn sm" data-gar-act="pane|${g.uid}" data-nosfx>TESTE DE PANE (1d6)</button>` : ""}
            <span class="gar-rep"><button class="btn sm" data-gar-act="rep|${g.uid}"${g.reparo || s.k === "destruido" ? " disabled" : ""} title="Tecnologia (CD 13) com Kit de Reparo: 2d8 + Int" data-nosfx>REPARO DE EMERGÊNCIA</button><label>INT <input class="in" type="number" data-gar-int value="0" aria-label="Modificador de Inteligência"></label></span>
            <button class="btn sm" data-gar-act="combate|${g.uid}" title="Libera o Reparo de Emergência${v.titan ? ", o Núcleo e as cargas de Arrancada" : ""}" data-nosfx>NOVO COMBATE</button>
            ${s.k !== "ok" || g.colapso != null ? `<button class="btn sm" data-gar-act="novo|${g.uid}" title="Volta aos PV máximos e limpa os estados" data-nosfx>CONSERTO COMPLETO</button>` : ""}
          </div>
          ${titan}
          <textarea class="ta gar-notas" data-gar-notas="${g.uid}" rows="3" placeholder="Anotações: dono, onde está, modificações, carga...">${E(g.notas)}</textarea>
        </div>
      </div>
    </article>`;
  }
  const gOf = uid => G.find(x => x.uid === uid) || (EXT && EXT.achar(uid)) || null;
  const ehExt = g => !!g && !G.includes(g);
  // piloto: ficha (operador) que está com o veículo. Some se a ficha foi apagada.
  const fichas = () => (typeof FICHAS !== "undefined" && FICHAS.list ? FICHAS.list() : []);
  const donoOk = g => !!(g.dono && typeof FICHAS !== "undefined" && FICHAS.has(g.dono));
  function donoNome(g) { if (!donoOk(g)) return ""; const s = FICHAS.summary(FICHAS.get(g.dono)); return s.cod; }
  function seletorPiloto(g) {
    if (ehExt(g)) return "";
    const L = fichas(), atual = donoOk(g) ? g.dono : "";
    return `<label class="gar-piloto"><span class="lbl">PILOTO</span><select class="sel" data-gar-dono="${g.uid}"><option value="">-- nenhum (fica só na garagem) --</option>${L.map(f => `<option value="${E(f.id)}"${f.id === atual ? " selected" : ""}>${E(f.cod)}${f.name ? " // " + E(f.name) : ""}</option>`).join("")}</select></label>`;
  }
  function dano(g, tipo, raiz) {
    const v = V(g), inp = raiz.querySelector("[data-gar-n]"), n = Math.max(0, parseInt(inp && inp.value) || 0);
    if (!n) { sfx("errado"); toast("DIGITE O VALOR", true); return; }
    if (tipo === "cura") {
      if (g.colapso != null) { sfx("errado"); toast("TITÃ EM COLAPSO // USE O CONSERTO COMPLETO", true); return; }
      const antes = g.pv; g.pv = Math.min(v.pv, g.pv + n); ultimo[g.uid] = `RECUPEROU ${g.pv - antes} PV.`; sfx("clique");
    } else {
      const col = g.colapso != null, B = col ? 0 : v.bld;
      const ign = tipo === "anti" ? (v.composta ? Math.floor(B / 2) : B) : tipo === "lanc" ? Math.floor(B / 2) : 0;
      const red = B - ign, real = Math.max(0, n - red);
      let entrou = false;
      if (col) g.colapso = Math.max(0, g.colapso - real);
      else { g.pv = Math.max(0, g.pv - real); if (g.pv === 0 && v.titan) { g.colapso = Math.floor(v.pv / 4); entrou = real > 0; } }
      ultimo[g.uid] = `SOFREU ${real}${red ? ` (${n} − ${red} DE BLINDAGEM)` : ""}${entrou ? " // ENTROU EM COLAPSO" : ""}.`;
      sfx(real ? "errado" : "clique");
    }
    if (inp) inp.value = "";
    salva(); atualiza();
  }
  function acao(cmd, uid, raiz) {
    const g = gOf(uid); if (!g) return;
    const v = V(g);
    if (["tiro", "lanc", "anti", "cura"].includes(cmd)) return dano(g, cmd, raiz);
    if (cmd === "edit") { if (ehExt(g)) return editorExterno(g, () => EXT && EXT.render()); if (!(el && el.classList.contains("show"))) abrir(true); return editor(g); }
    if (cmd === "file") return baixar(g);
    if (cmd === "img") return pedeImagem(uid);
    if (cmd === "semimg") { delete g.img; salva(); atualiza(); sfx("fechar"); return; }
    if (cmd === "pane") {
      const r = dado(6); if (r === 1) g.pane = true;
      ultimo[uid] = `TESTE DE PANE: ${r}${r === 1 ? " // O VEÍCULO ENTROU EM PANE E PAROU" : " // SEGUE FUNCIONANDO"}.`; sfx(r === 1 ? "errado" : "clique");
    }
    if (cmd === "rep") {
      const im = parseInt(raiz.querySelector("[data-gar-int]").value) || 0, a = dado(8), b = dado(8), tot = Math.max(0, a + b + im);
      const antes = g.pv; g.pv = Math.min(v.pv, g.pv + tot); g.pane = false; g.reparo = true;
      ultimo[uid] = `REPARO DE EMERGÊNCIA: ${a} + ${b}${im ? (im > 0 ? " + " : " − ") + Math.abs(im) : ""} = ${tot} // +${g.pv - antes} PV${antes === g.pv ? " (JÁ ESTAVA NO MÁXIMO)" : ""}. Só um por combate.`; sfx("clique");
    }
    if (cmd === "combate") { g.reparo = false; if (v.titan) { g.nucleo = false; g.arr = v.titan.arrancada; } ultimo[uid] = "NOVO COMBATE // REPARO DE EMERGÊNCIA LIBERADO."; sfx("clique"); }
    if (cmd === "novo") { g.pv = v.pv; g.pane = false; if (v.titan) g.colapso = null; ultimo[uid] = "CONSERTO COMPLETO // PV NO MÁXIMO."; sfx("clique"); }
    if (cmd === "arr1" && v.titan) { if (g.colapso != null) { sfx("errado"); toast("EM COLAPSO A ARRANCADA NÃO FUNCIONA", true); return; } g.arr = Math.min(v.titan.arrancada, g.arr + 1); sfx("clique"); }
    if (cmd === "del" && ehExt(g)) { if (EXT) EXT.remover(uid); return; }
    if (cmd === "del") {
      return ask(`Tirar ${g.apelido || v.nome} da garagem? As anotações dele somem.`, { top: "GARAGEM", yes: "TIRAR", no: "MANTER" }).then(ok => { if (!ok) return; G = G.filter(x => x !== g); delete ultimo[uid]; salva(); atualiza(); sfx("fechar"); });
    }
    salva(); atualiza();
  }

  // ---------- arquivo ----------
  function arquivo(g) {
    const v = V(g);
    return { projeto141: "veiculo", versao: 1, catalogo: g.custom ? undefined : g.id, veiculo: JSON.parse(JSON.stringify(v)),
      estado: { apelido: g.apelido || "", pv: g.pv, mun: g.mun || {}, notas: g.notas || "", base: g.base || undefined, img: g.img || undefined } };
  }
  async function baixar(g) {
    const v = V(g);
    try {
      const r = await FICHAS.exportJSON(arquivo(g), g.apelido || v.nome, { sufixo: "-veiculo141", desc: "Veículo do Projeto 1.4.1", titulo: "Enviar veículo" });
      if (r === "cancel") return;
      sfx("clique"); toast(r === "share" ? "ARQUIVO PRONTO PARA ENVIAR" : r === "saved" ? "ARQUIVO SALVO" : "ARQUIVO GERADO // ESTÁ NOS DOWNLOADS");
    } catch (e) { sfx("errado"); toast("NÃO FOI POSSÍVEL GERAR O ARQUIVO", true); }
  }
  // aceita o conteúdo de um arquivo; devolve o veículo novo, null se não for veículo, ou lança erro se estiver quebrado
  function importar(o, externo) {
    if (!o || o.projeto141 !== "veiculo") return null;
    if (!o.veiculo || typeof o.veiculo !== "object") throw new Error("formato");
    const ficha = limpaFicha(o.veiculo), st = o.estado || {};
    // do catálogo e sem mudanças: guarda só a referência (pega correções futuras do Guia)
    const c = o.catalogo && catV(o.catalogo);
    const igual = c && JSON.stringify(limpaFicha(fichaCat(c))) === JSON.stringify(ficha);
    const g = { uid: uidNovo(), apelido: String(st.apelido || "").slice(0, 40), notas: String(st.notas || "").slice(0, 4000), pane: false, reparo: false, mun: {} };
    if (igual) g.id = c.id; else { g.custom = ficha; if (st.base || c) g.base = String(st.base || c.nome).slice(0, 60); }
    if (imgOk(st.img)) g.img = st.img;
    const v = V(g);
    g.pv = Math.max(0, Math.min(v.pv, parseInt(st.pv) || v.pv));
    if (st.mun && typeof st.mun === "object") (v.armas || []).forEach(a => { if (a.mun && st.mun[a.id] != null) g.mun[a.id] = Math.max(0, Math.min(a.mun, parseInt(st.mun[a.id]) || 0)); });
    prepara(g); if (externo) return g; G.unshift(g); salva();
    return g;
  }
  const lerArq = f => new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => erro(r.error); r.readAsText(f); });
  async function abreArquivos(fs) {
    fs = [...fs]; if (!fs.length) return;
    let ok = 0, ruins = 0, ult = null;
    for (const f of fs) { try { const g = importar(JSON.parse(await lerArq(f))); if (g) { ok++; ult = g; } else ruins++; } catch (e) { ruins++; } }
    if (!ok) { sfx("errado"); toast(fs.length === 1 ? "ESTE ARQUIVO NÃO É UM VEÍCULO DO 141" : "NENHUM DESSES ARQUIVOS É UM VEÍCULO DO 141", true); return; }
    aba = "meus"; fechaDetSil(); render(); sfx("clique");
    toast(ok === 1 ? `${(ult.apelido || V(ult).nome).toUpperCase()} ESTÁ NA GARAGEM${ruins ? ` // ${ruins} ARQUIVO(S) IGNORADO(S)` : ""}` : `${ok} VEÍCULOS ADICIONADOS${ruins ? ` // ${ruins} IGNORADO(S)` : ""}`, !!ruins);
  }

  // ---------- editor (criar do zero, usar modelo, personalizar) ----------
  const VAZIO = () => ({ nome: "", tipo: "", cat: "Médio", amb: "Terrestre", ico: "carro", ca: 12, pv: 50, bld: 1, vel: 3, man: 0, desl: "30m", cap: "", cob: "Três quartos", desc: "", tracos: [], armas: [], composta: false, titan: null });
  function editor(g, modeloId) {
    // ED: { g (veículo sendo editado ou null), f (ficha em edição), base }
    const base = g ? V(g) : modeloId ? V({ id: modeloId }) : VAZIO();
    ED = { g: g || null, f: JSON.parse(JSON.stringify(base)), base: g ? (g.custom ? g.base : V(g).nome) : modeloId ? catV(modeloId).nome : "", img: g ? g.img || "" : "" };
    desenhaEditor();
  }
  function desenhaEditor() {
    const f = ED.f;
    const inp = (k, l, t = "text", ex = "") => `<label class="f"><span class="lbl">${l}</span><input class="in" data-ed="${k}" type="${t}" value="${E(f[k] ?? "")}" ${ex}></label>`;
    const sel = (k, l, ops) => `<label class="f"><span class="lbl">${l}</span><select class="sel" data-ed="${k}">${ops.map(([v, n]) => `<option value="${E(v)}"${String(f[k]) === String(v) ? " selected" : ""}>${E(n)}</option>`).join("")}</select></label>`;
    const modelos = `<option value="">-- começar de um veículo do catálogo --</option>` + VEIC_SECOES.map(s => `<optgroup label="${s.toUpperCase()}">${VEICULOS.filter(v => v.sec === s).map(v => `<option value="${v.id}">${E(v.nome)}</option>`).join("")}</optgroup>`).join("");
    const corpo = `${ED.g ? "" : `<label class="f"><span class="lbl">Modelo (opcional)</span><select class="sel" id="garEdMod">${modelos}</select></label>`}
      <div class="gar-ed-g">${inp("nome", "Nome do veículo", "text", 'maxlength="60" placeholder="ex.: Picape do Ferrugem"')}${inp("tipo", "Tipo", "text", 'maxlength="60" placeholder="ex.: Picape adaptada"')}
        ${sel("cat", "Categoria", CATS.map(c => [c, c]))}${sel("amb", "Ambiente", AMBS.map(a => [a, a]))}${sel("ico", "Ícone", Object.entries(ICOS))}${sel("cob", "Cobertura", [...new Set([...COBS, f.cob].filter(Boolean))].map(c => [c, c]))}</div>
      <div class="gar-ed-g n">${inp("ca", "CA", "number")}${inp("pv", "PV", "number", 'min="1"')}${inp("bld", "Blindagem", "number", 'min="0"')}${inp("vel", "Velocidade (1 a 6)", "number", 'min="0" max="9"')}${inp("man", "Manobra (-3 a +3)", "number", 'min="-5" max="5"')}${inp("desl", "Deslocamento", "text", 'maxlength="30"')}</div>
      <div class="gar-ed-g">${inp("cap", "Capacidade", "text", 'maxlength="80" placeholder="ex.: 5 | 300kg"')}<label class="f gar-ed-cks"><span class="lbl">Regras especiais</span><span><label class="gar-ck"><input type="checkbox" data-ed="composta"${f.composta ? " checked" : ""}> BLINDAGEM COMPOSTA</label><label class="gar-ck"><input type="checkbox" data-ed="titan"${f.titan ? " checked" : ""}> TITÃ</label>${f.titan ? `<label class="gar-ck">CARGAS DE ARRANCADA <input class="in" type="number" min="1" max="6" data-ed="arr" value="${f.titan.arrancada}"></label>` : ""}</span></label></div>
      <div class="f"><span class="lbl">Imagem (opcional, aparece no lugar do ícone)</span><div class="gar-ed-img">${ED.img ? `<img src="${E(ED.img)}" alt="">` : ico(f.ico)}<button class="btn sm" data-ed-img data-nosfx>${ED.img ? "TROCAR IMAGEM" : "ESCOLHER IMAGEM"}</button>${ED.img ? '<button class="btn sm" data-ed-semimg data-nosfx>TIRAR</button>' : ""}</div></div>
      <label class="f"><span class="lbl">Descrição</span><textarea class="ta" data-ed="desc" rows="2" maxlength="600">${E(f.desc)}</textarea></label>
      <div class="gar-sec-t">TRAÇOS <button class="add" data-ed-add="tr" data-nosfx>+ TRAÇO</button></div>
      ${f.tracos.map((t, i) => `<div class="gar-ed-row"><input class="in" data-ed-tr="${i}|n" value="${E(t.n)}" placeholder="Nome do traço" maxlength="80"><textarea class="ta" data-ed-tr="${i}|d" rows="2" placeholder="O que ele faz" maxlength="1200">${E(t.d)}</textarea><button class="btn ico" data-ed-del="tr|${i}" title="Remover traço" data-nosfx>×</button></div>`).join("") || '<p class="note">Nenhum traço.</p>'}
      <div class="gar-sec-t">ARMAS MONTADAS <button class="add" data-ed-add="ar" data-nosfx>+ ARMA</button></div>
      ${f.armas.map((a, i) => `<div class="gar-ed-row ar"><div class="gar-ed-g a"><input class="in" data-ed-ar="${i}|nome" value="${E(a.nome)}" placeholder="Nome" maxlength="80"><input class="in" data-ed-ar="${i}|dano" value="${E(a.dano)}" placeholder="Dano (ex.: 2d12 perfurante)" maxlength="80"><input class="in" data-ed-ar="${i}|disparos" value="${E(a.disparos)}" placeholder="Disparos" maxlength="10"><input class="in" data-ed-ar="${i}|alcance" value="${E(a.alcance)}" placeholder="Alcance" maxlength="40"><input class="in" type="number" min="0" data-ed-ar="${i}|mun" value="${E(a.mun ?? "")}" placeholder="Munição (vazio = sem limite)"></div><textarea class="ta" data-ed-ar="${i}|esp" rows="2" placeholder="Especial" maxlength="600">${E(a.esp)}</textarea><button class="btn ico" data-ed-del="ar|${i}" title="Remover arma" data-nosfx>×</button></div>`).join("") || '<p class="note">Nenhuma arma montada.</p>'}
      ${ED.g && !ED.g.custom && !ED.ext ? '<p class="note">Ao salvar, este veículo vira um veículo próprio: deixa de seguir o catálogo e passa a usar os números que você colocar aqui. PV atuais, munição e anotações continuam.</p>' : ""}`;
    painel(ED.g ? "✎ EDITAR VEÍCULO" : "+ CRIAR VEÍCULO", corpo, `<div class="gar-det-b"><button class="btn" data-gar-detx data-nosfx>CANCELAR</button><button class="btn acc" data-ed-salvar data-nosfx>${ED.g ? "SALVAR FICHA" : ED.ext ? "+ COLOCAR NO CANVAS" : "+ ADICIONAR À GARAGEM"}</button></div>`);
  }
  function edDigita(t) {
    const f = ED.f;
    if (t.dataset.ed) {
      const k = t.dataset.ed;
      if (k === "composta") f.composta = t.checked;
      else if (k === "titan") { f.titan = t.checked ? { arrancada: 2 } : null; guardaRolagem(desenhaEditor); }
      else if (k === "arr") { if (f.titan) f.titan.arrancada = parseInt(t.value) || 2; }
      else { f[k] = t.value; if (k === "ico" && !ED.img) { const p = el.querySelector(".gar-ed-img .gar-ic"); if (p) p.outerHTML = ico(f.ico); } }
      return true;
    }
    if (t.dataset.edTr) { const [i, k] = t.dataset.edTr.split("|"); f.tracos[+i][k] = t.value; return true; }
    if (t.dataset.edAr) { const [i, k] = t.dataset.edAr.split("|"); f.armas[+i][k] = k === "mun" ? (parseInt(t.value) > 0 ? parseInt(t.value) : undefined) : t.value; return true; }
    if (t.id === "garEdMod" && t.value) { const nome = ED.f.nome; ED.f = JSON.parse(JSON.stringify(V({ id: t.value }))); ED.base = catV(t.value).nome; if (nome) ED.f.nome = nome; desenhaEditor(); sfx("clique"); return true; }
    return false;
  }
  function guardaRolagem(fn) { const sc = el.querySelector(".gar-det-sc"), y = sc ? sc.scrollTop : 0; fn(); const n = el.querySelector(".gar-det-sc"); if (n) n.scrollTop = y; }
  function edSalvar() {
    const f = limpaFicha(ED.f);
    if (!String(ED.f.nome || "").trim()) { sfx("errado"); toast("DÊ UM NOME AO VEÍCULO", true); const n = el.querySelector('[data-ed="nome"]'); if (n) n.focus(); return; }
    if (ED.ext) {
      let g = ED.g;
      if (g) { if (!g.custom) g.base = V(g).nome; g.custom = f; delete g.id; if (ED.img) g.img = ED.img; else delete g.img; prepara(g); }
      else { g = { uid: uidNovo(), custom: f, apelido: "", pane: false, reparo: false, mun: {}, notas: "" }; if (ED.img) g.img = ED.img; if (ED.base) g.base = ED.base; prepara(g); }
      const cb = ED.ext; fechaDetSil(); fechaSobre(); sfx("clique"); cb(g); return;
    }
    if (ED.g) {
      const g = ED.g; if (!g.custom) g.base = V(g).nome;
      g.custom = f; delete g.id; if (ED.img) g.img = ED.img; else delete g.img; prepara(g);
    } else {
      const g = { uid: uidNovo(), custom: f, apelido: "", pane: false, reparo: false, mun: {}, notas: "" };
      if (ED.img) g.img = ED.img;
      if (ED.base) g.base = ED.base;
      prepara(g); G.unshift(g);
    }
    salva(); const nome = f.nome; fechaDetSil(); aba = "meus"; render(); sfx("clique");
    toast(`${nome.toUpperCase()} SALVO NA GARAGEM`);
  }

  // ---------- regras (resumo do Livro do Jogador e do Guia dos Veículos) ----------
  const RG = [
    ["PILOTAR", ["Veículos terrestres e aquáticos usam a perícia Habilitação; aeronaves usam Aviação. Sem proficiência em Aviação, não dá para pilotar uma aeronave em combate, e pousar exige Aviação (CD 20).", "Teste de perseguição: d20 + Destreza + Proef (se proficiente) + Velocidade.", "Teste de manobra: d20 + Destreza + Proef (se proficiente) + Manobrabilidade.", "Fora de uma perseguição, o veículo age no turno do motorista: ele move até o Deslocamento e usa a Ação numa ação de motorista. Como Ação Bônus, pode disparar uma pistola ou SMG com uma mão, com Desvantagem.", "Quem ataca escolhe: o veículo (contra a CA) ou um ocupante (com a cobertura da ficha). Cobertura total não pode ser atingida diretamente."]],
    ["AÇÕES DO MOTORISTA", ["Acelerar: +2 no teste de perseguição desta rodada. Fora de perseguição, anda o dobro do Deslocamento.", "Frear ou Derrapar: manobra (CD 12). Na falha, derrapa e perde a ação do próximo turno.", "Manobra Ofensiva (Muito Próximo): manobra resistida. Quem vence causa o dano de colisão do seu veículo e sofre metade do dano do outro. Vencendo por 5+, o outro faz manobra (CD 15) ou perde o controle.", "Manobra Defensiva: sem teste, +2 de CA para o veículo e os ocupantes até o próximo turno do motorista.", "Salto Tático: manobra CD 13 (rampas e buracos) ou CD 16 (vão). Na falha, sofre o dano de colisão da própria categoria.", "Despistar (Média ou Longa): Habilitação/Aviação contra Percepção do outro motorista. Vencendo a Longa Distância, escapa."]],
    ["AÇÕES DOS PASSAGEIROS", ["Disparar do veículo: -2 de precisão por causa do balanço.", "Apoiar o motorista: Percepção (CD 12) dá Vantagem no próximo teste de manobra ou perseguição.", "Saltar para outro veículo (Muito Próximo): Atletismo (CD 15). Na falha, sofre o dano de colisão de um veículo Leve.", "Reparo de Emergência: Tecnologia (CD 13) com Kit de Reparo. Recupera 2d8 + Int PV e tira da pane. Um por veículo por combate.", "Operar arma montada: Proef + Des, com a própria Ação. Uma arma por operador por turno."]],
    ["PERSEGUIÇÃO", ["Faixas: Muito Próximo (0 a 5m, colisões e saltos), Curta (5 a 20m, todas as armas alcançam), Média (20 a 50m, armas de alcance Curta não alcançam), Longa (50 a 100m, só alcance Longa ou maior).", "No fim de cada rodada, teste de perseguição resistido: quem vence muda a distância uma faixa, ou duas vencendo por 5+. Fugitivo que vence já a Longa Distância escapa.", "Tráfego pesado: Velocidade de todos cai pela metade. Curva fechada: manobra (CD 14). Explosão ou barricada: manobra (CD 15) ou sofre a colisão da própria categoria. Interferência eletrônica: Hacker pode invadir veículos com sistemas."]],
    ["COLISÃO E ATROPELAMENTO", ["Leve: 2d10 de colisão, 2d6 de destruição nos ocupantes. Médio: 4d10 e 4d6. Pesado: 6d10 e 6d6. Militar: 8d10 e 6d6. Facção: 10d10 e 8d6.", "Atropelar: o alvo faz Destreza (CD 10 + Proef do motorista + Manobrabilidade). Na falha, sofre o dano de colisão."]],
    ["DANO E DESTRUIÇÃO", ["Blindagem reduz cada dano sofrido (mínimo 0). Lançadores ignoram metade; Antiblindagem ignora toda. Multiplicadores contra veículos (Rifles Antimaterial) entram antes da Blindagem.", "Dano Leve (menos de 75%): sem efeito mecânico. Dano Médio (menos de 50%): Velocidade -1 e manobra -2. Dano Grave (menos de 25%): Velocidade pela metade e teste de pane (1d6, com 1 para) no início de cada turno do motorista.", "Destruído (0): inutilizável, ocupantes fazem Destreza (CD 15) contra o dano de destruição. Com combustível, explode no fim da rodada seguinte: 6d6 incendiário a até 6m, Destreza (CD 15) para metade.", "Aeronaves a mais de 30m só são atingidas por armas de alcance Longa ou maior. Embarcações: ondas fortes e correnteza contam como terreno difícil."]],
    ["TITÃS E MECHAS", ["Pilotar: Habilitação. Sem proficiência, Desvantagem nos testes de manobra e nos ataques com as armas do Titã (Proef + Des, com a própria Ação).", "Soco: Ação, Proef + For do piloto, alcance 3m, 4d10 contundente; empurra 4,5m um alvo Grande ou menor.", "Embarque: Ação Bônus a até 1,5m. Arrancada: 2 cargas, recupera 1 no início do turno do piloto; Ação Bônus para 9m em linha reta ou Reação para 9m e impor Desvantagem num ataque.", "Núcleo: a partir da terceira rodada, Ação Bônus, uma vez por combate. IA de combate: sem piloto, segue o piloto e ataca com +5 (sem Núcleo).", "Colapso: em 0 PV, Blindagem 0 e PV de colapso iguais a 1/4 do máximo. Explode quando acabam ou no fim do segundo turno do piloto: 6d6 explosivo em 6m, Destreza (CD 15) para metade. Ejeção como Reação durante o Colapso.", "Abordagem: Atletismo (CD 15) para subir; montado, tem cobertura de três quartos e ignora a Blindagem. Arrancar a célula: Atletismo (CD 16), 3d10 ignorando a Blindagem e -1 carga de Arrancada. Sacudir: manobra do piloto contra Atletismo; o operador cai, 1d6 a cada 3m."]],
  ];
  function regras() {
    return `<div class="gar-rg">` + RG.map(([t, L]) => `<section class="gar-rg-b"><h3>${t}</h3>${L.map(x => { const i = x.indexOf(":"); return `<p>${i > 0 && i < 40 ? `<b>${E(x.slice(0, i))}:</b>${E(x.slice(i + 1))}` : E(x)}</p>`; }).join("")}</section>`).join("") + `<p class="note">Resumo das seções Veículos (Livro do Jogador) e Mechas (Guia dos Veículos). Em caso de dúvida, vale o texto dos livros.</p></div>`;
  }

  // ---------- eventos ----------
  // atualiza o que estiver na tela: a garagem (se aberta) e a caixa VEÍCULOS da ficha
  function atualiza() { if (el && el.classList.contains("show") && !sobre) render(); renderFicha(); if (EXT) EXT.render(); }
  function cliqueVeiculo(t) {
    const ac = t.closest("[data-gar-act]"); if (ac) { const [c, u] = ac.dataset.garAct.split("|"); acao(c, u, ac.closest(".gar-mv") || document); return true; }
    const mu = t.closest("[data-gar-mun]"); if (mu) { const [u, a, d] = mu.dataset.garMun.split("|"), g = gOf(u), A = g && (V(g).armas || []).find(x => x.id === a); if (!A) return true; g.mun[a] = Math.max(0, Math.min(A.mun, (g.mun[a] ?? A.mun) + +d)); salva(); atualiza(); sfx("hover"); return true; }
    const pp = t.closest("[data-gar-arr]"); if (pp) { const [u, i] = pp.dataset.garArr.split("|"), g = gOf(u); g.arr = (+i < g.arr) ? +i : +i + 1; salva(); atualiza(); sfx("clique"); return true; }
    return false;
  }
  function digitaVeiculo(e) {
    const t = e.target;
    if (t.dataset.garNick) { const g = gOf(t.dataset.garNick); g.apelido = t.value.slice(0, 40); salva(); return true; }
    if (t.dataset.garNotas) { const g = gOf(t.dataset.garNotas); g.notas = t.value; salva(); return true; }
    if (t.dataset.garNuc && e.type === "change") { const g = gOf(t.dataset.garNuc); g.nucleo = t.checked; salva(); sfx("clique"); return true; }
    if (t.dataset.garDono && e.type === "change") {
      const g = gOf(t.dataset.garDono); g.dono = t.value || undefined; if (!g.dono) delete g.dono; salva(); atualiza(); sfx("clique");
      toast(g.dono ? `${(g.apelido || V(g).nome).toUpperCase()} AGORA APARECE NA FICHA DE ${donoNome(g).toUpperCase()}` : "VEÍCULO VOLTOU SÓ PARA A GARAGEM"); return true;
    }
    return !!(t.dataset.garNick || t.dataset.garNotas || t.dataset.garNuc || t.dataset.garDono);
  }
  function clique(e) {
    const t = e.target;
    if (t.closest("[data-gar-x]")) return fechar();
    if (t.closest("[data-gar-criar]")) return editor(null);
    const tb = t.closest("[data-gar-tab]"); if (tb) { aba = tb.dataset.garTab; fechaDetSil(); render(); sfx("clique"); el.querySelector("#garBody").scrollTop = 0; return; }
    const f = t.closest("[data-gar-f]"); if (f) { if (f.dataset.garF === "s") fSec = f.dataset.v; else fAmb = f.dataset.v; render(); sfx("clique"); return; }
    if (t.closest("[data-gar-detx]") || t === $det()) return fechaDet();
    if (t.closest("[data-ed-salvar]")) return edSalvar();
    if (t.closest("[data-ed-img]")) return pedeImagem("ED");
    if (t.closest("[data-ed-semimg]") && ED) { ED.img = ""; guardaRolagem(desenhaEditor); sfx("fechar"); return; }
    const ea = t.closest("[data-ed-add]"); if (ea && ED) { if (ea.dataset.edAdd === "tr") ED.f.tracos.push({ n: "", d: "" }); else ED.f.armas.push({ id: "a" + uidNovo(), nome: "", dano: "", disparos: "", alcance: "", esp: "" }); guardaRolagem(desenhaEditor); sfx("clique"); return; }
    const ed = t.closest("[data-ed-del]"); if (ed && ED) { const [k, i] = ed.dataset.edDel.split("|"); (k === "tr" ? ED.f.tracos : ED.f.armas).splice(+i, 1); guardaRolagem(desenhaEditor); sfx("fechar"); return; }
    const md = t.closest("[data-gar-mod]"); if (md) return editor(null, md.dataset.garMod);
    const ad = t.closest("[data-gar-add]"); if (ad) { const g = novo(ad.dataset.garAdd); fechaDetSil(); aba = "meus"; render(); sfx("clique"); toast(`${V(g).nome} ESTÁ NA GARAGEM`); return; }
    const vr = t.closest("[data-gar-ver]"); if (vr) return abreDet(vr.dataset.garVer);
    if (cliqueVeiculo(t)) return;
  }
  function digita(e) {
    const t = e.target;
    if (ED && t.closest("#garDet") && edDigita(t)) return;
    if (digitaVeiculo(e)) return;
    if (t.id === "garQ" && e.type === "input") { q = t.value; const pos = t.selectionStart; render(); const n = el.querySelector("#garQ"); n.focus(); try { n.setSelectionRange(pos, pos); } catch (_) {} }
  }

  // ---------- caixa VEÍCULOS na ficha ----------
  function renderFicha() {
    const box = document.getElementById("list-veiculos"); if (!box) return;
    const id = typeof FICHAS !== "undefined" && FICHAS.current, L = id ? G.filter(g => g.dono === id) : [];
    if (window.MOD && MOD.mostraJanela) MOD.mostraJanela("veiculos", L.length > 0);
    if (!id) { box.innerHTML = '<div class="empty gar-fempty">SALVE O OPERADOR PARA PODER VINCULAR VEÍCULOS A ELE.</div>'; return; }
    box.innerHTML = L.length ? `<div class="gar-meus">${L.map(card).join("")}</div>` : `<div class="empty gar-fempty">NENHUM VEÍCULO COM ESTE OPERADOR // NA GARAGEM, ESCOLHA ELE COMO PILOTO DO VEÍCULO.</div>`;
    if (window.MOD && MOD.relayout) requestAnimationFrame(() => MOD.relayout());
  }
  let caixaLigada = false;
  function ligaCaixa() {
    if (caixaLigada) return; const box = document.getElementById("list-veiculos"); if (!box) return; caixaLigada = true;
    box.addEventListener("click", e => { cliqueVeiculo(e.target); });
    box.addEventListener("input", e => digitaVeiculo(e));
    box.addEventListener("change", e => digitaVeiculo(e));
    document.addEventListener("click", e => { if (e.target.closest("[data-gar-abrir]")) abrir(true); });
  }
  let veioDaFicha = false;
  function abrir(daFicha) {
    veioDaFicha = daFicha === true;
    if (!el) monta();
    el.querySelector(".gar-back").textContent = veioDaFicha ? "‹ VOLTAR À FICHA" : "‹ MENU";
    aba = G.length ? "meus" : "cat";
    render(); fechaDetSil();
    el.classList.add("show"); document.body.classList.add("gar-on"); sfx("abrir");
    el.querySelector("#garBody").scrollTop = 0;
    setTimeout(() => { const b = el.querySelector(".gar-back"); if (b && !matchMedia("(pointer:coarse)").matches) b.focus({ preventScroll: true }); }, 40);
  }
  function fechar() {
    if (!el || !el.classList.contains("show")) return;
    el.classList.remove("show"); document.body.classList.remove("gar-on"); sfx("fechar");
    renderFicha();
    if (!veioDaFicha) { const b = document.getElementById("garBtn"); if (b) b.focus({ preventScroll: true }); }
  }
  // usado pelo "carregar ficha" das Configurações quando o arquivo é de veículo
  function importarDeFora(o) { const g = importar(o); if (g) toast(`${(g.apelido || V(g).nome).toUpperCase()} FOI PARA A GARAGEM`); return g; }
  // ---------- editor por cima de outra tela (Modo Mestre) ----------
  let sobre = false;
  function editorExterno(g, aoSalvar, modeloId) {
    if (!el) monta();
    sobre = true; el.classList.add("show", "gar-sobre"); document.body.classList.add("gar-on");
    el.querySelector("#garBody").innerHTML = ""; el.querySelector("#garTabs").innerHTML = "";
    editor(g || null, modeloId); ED.ext = aoSalvar; desenhaEditor();
  }
  function fechaSobre() {
    if (!sobre) return; sobre = false;
    if (el) { el.classList.remove("show", "gar-sobre"); $det().hidden = true; }
    ED = null;
  }
  ligaCaixa();
  return { abrir, fechar, renderFicha, importar: importarDeFora, get aberta() { return !!(el && el.classList.contains("show")); },
    // usados pelo Modo Mestre
    externo(o) { EXT = o; },
    card: g => card(prepara(g)),
    nome: g => g.apelido || V(g).nome,
    ficha: g => V(g),
    icone: g => icoG(g, V(g)),
    novoDoCatalogo: id => catV(id) ? prepara({ uid: uidNovo(), id, apelido: "", pane: false, reparo: false, mun: {}, notas: "" }) : null,
    copia: uid => { const o = G.find(x => x.uid === uid); if (!o) return null; const g = JSON.parse(JSON.stringify(o)); g.uid = uidNovo(); delete g.dono; return prepara(g); },
    get meus() { return G.slice(); },
    importarExterno: o => importar(o, true),
    editorExterno,
    clique: t => cliqueVeiculo(t),
    digita: e => digitaVeiculo(e),
    reduzImagem };
})();
window.GARAGEM = GARAGEM;
