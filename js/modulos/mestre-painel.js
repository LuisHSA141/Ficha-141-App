"use strict";
// =====================================================================
// 141 // MODO MESTRE (painel aberto depois da senha)
// Primeiro a lista de TABELAS DO MESTRE (cada uma é um canvas próprio, com nome, imagem e descrição).
// No canvas: painéis ENCONTRO, BESTIÁRIO, CRIAR INIMIGO, LOJA, REGRAS e NOTAS, mais caixas soltas de
// nota, ficha de operador, veículo (usa a ficha da Garagem), item e ficha de inimigo.
// Dados: mestre-dados.js. Tudo fica salvo neste aparelho (localStorage).
// =====================================================================
const MESTRE_PAINEL = (() => {
  const KEY = "ficha141_mestre";
  const E = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const norm = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const dado = n => { const a = new Uint32Array(1); crypto.getRandomValues(a); return 1 + a[0] % n; };
  const uidNovo = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const num = (x, d = 0) => { const n = parseInt(String(x).replace("−", "-")); return isNaN(n) ? d : n; };
  const sinal = n => (n >= 0 ? "+" : "") + n;
  const ATR = ["FOR", "DES", "CON", "INT", "SAB", "CAR"];

  // ---------- estado salvo ----------
  // RAIZ (o que vai para o aparelho): { meus: inimigos criados (valem para todas as tabelas), tabelas: [...], atual }
  // Cada TABELA DO MESTRE é um canvas próprio: { id, nome, desc, img, criada, mod, enc, grupo, notas, cv }.
  // S é a tabela aberta "desembrulhada" (S.enc, S.cv...), para o resto do código não precisar saber de tabelas.
  // LITE (senha dos jogadores): sem LOJA, BESTIÁRIO e ENCONTRO, e com tabelas guardadas à parte (outra chave),
  // para o que o mestre prepara não aparecer para quem entra no Lite no mesmo aparelho.
  let LITE = false, modoCarregado = null;
  const KEY_LITE = "ficha141_mestre_lite";
  const BLOQ = new Set(["enc", "best", "loja"]);
  const bloq = k => LITE && BLOQ.has(k);
  let RAIZ = { meus: [], tabelas: [], atual: null };
  let S = { enc: { rodada: 1, vez: 0, lista: [] }, meus: RAIZ.meus, grupo: { n: "", na: 1 }, notas: "", cv: null };
  let T = null;   // tabela aberta
  function carregaRaiz() {
    RAIZ = { meus: [], tabelas: [], atual: null };
    try { const o = JSON.parse(localStorage.getItem(LITE ? KEY_LITE : KEY) || "null"); if (o && typeof o === "object") RAIZ = Object.assign(RAIZ, o); } catch (e) {}
    if (!Array.isArray(RAIZ.meus)) RAIZ.meus = [];
    if (!Array.isArray(RAIZ.tabelas)) RAIZ.tabelas = [];
    // versão antiga (um canvas só): vira a primeira tabela
    if (!RAIZ.tabelas.length && (RAIZ.enc || RAIZ.cv || RAIZ.notas)) {
      RAIZ.tabelas.push({ id: "t" + Date.now().toString(36), nome: "MESA PRINCIPAL", desc: "", img: "", criada: Date.now(), mod: Date.now(), enc: RAIZ.enc, grupo: RAIZ.grupo, notas: RAIZ.notas || "", cv: RAIZ.cv });
    }
    ["enc", "grupo", "notas", "cv"].forEach(k => delete RAIZ[k]);
    S = { enc: { rodada: 1, vez: 0, lista: [] }, meus: RAIZ.meus, grupo: { n: "", na: 1 }, notas: "", cv: null };
    T = null; B = null; modoCarregado = LITE ? "lite" : "mestre";
  }
  const tbOf = id => RAIZ.tabelas.find(t => t.id === id);
  let avisouCheio = false;
  const salva = () => {
    if (T) { T.encs = S.encs; T.encAtual = S.enc && S.enc.id; delete T.enc; T.grupo = S.grupo; T.notas = S.notas; T.cv = S.cv; T.mod = Date.now(); }
    RAIZ.meus = S.meus;
    try { localStorage.setItem(LITE ? KEY_LITE : KEY, JSON.stringify(RAIZ)); avisouCheio = false; }
    catch (e) { if (!avisouCheio) { avisouCheio = true; sfx("errado"); toast("ARMAZENAMENTO CHEIO // APAGUE IMAGENS OU TABELAS ANTIGAS", true); } }
  };
  const novoEnc = n => ({ id: "e-" + uidNovo(), nome: "ENCONTRO " + n, rodada: 1, vez: 0, lista: [] });
  let salvaT = 0; const salvaLogo = () => { clearTimeout(salvaT); salvaT = setTimeout(salva, 350); };
  function carregaTabela(t) {
    T = t; RAIZ.atual = t ? t.id : null;
    if (!t) return;
    // vários encontros por tabela (antes era um só: t.enc)
    S.encs = Array.isArray(t.encs) && t.encs.length ? t.encs : [Object.assign(novoEnc(1), t.enc && Array.isArray(t.enc.lista) ? t.enc : {})];
    S.encs.forEach((e, i) => { if (!e.id) e.id = "e-" + uidNovo() + i; if (!e.nome) e.nome = "ENCONTRO " + (i + 1); if (!Array.isArray(e.lista)) e.lista = []; if (!e.rodada) e.rodada = 1; if (e.vez == null) e.vez = 0; });
    S.enc = S.encs.find(e => e.id === t.encAtual) || S.encs[0];
    S.grupo = t.grupo && typeof t.grupo === "object" ? t.grupo : { n: "", na: 1 };
    S.notas = t.notas || "";
    S.cv = t.cv && Array.isArray(t.cv.caixas) ? t.cv : cvPadrao();
    if (LITE) S.cv.caixas.forEach(c => { if (c.tipo === "painel" && BLOQ.has(c.painel)) c.fechado = true; });
    Object.keys(padrao()).forEach(k => { if (!S.cv.caixas.some(c => c.painel === k)) { const [x, y, w, h] = padrao()[k]; S.cv.caixas.push({ id: "p-" + k, tipo: "painel", painel: k, x, y, w, h, min: 0, fechado: true }); } });
  }

  let el = null, q = "", fSec = "", fPat = "", lojaAba = 0, lojaQ = "", lojaDisp = "", ajuste = 0, B = null, ultimo = "";

  // ---------- regras numéricas (Guia dos Inimigos) ----------
  const PAT = {
    Bucha: { mult: 0, ca: -1, atk: 0, vale: .25, her: 0 }, Soldado: { mult: 1, ca: 0, atk: 0, vale: 1, her: 0 }, Elite: { mult: 1.5, ca: 1, atk: 1, vale: 2, her: 0 },
    Tenente: { mult: 2, ca: 1, atk: 1, vale: 4, her: 1 }, Chefe: { mult: 3.5, ca: 2, atk: 2, vale: "ops", her: 2 }, Calamidade: { mult: 6, ca: 3, atk: 3, vale: "2ops", her: 3 },
    Esquadrão: { mult: 1.5, ca: 0, atk: 0, vale: 1.5, her: 0 },
  };
  const TURNOS = { Chefe: [0, -10], Calamidade: [0, -10, -20] };
  const linhaNA = na => { const L = INI_TABELAS.construcao.slice(1).map(r => r.map(x => x)); const r = L.find(x => num(x[0]) === na) || L[0]; return { na: num(r[0]), proef: num(r[1]), ca: num(r[2]), pv: num(r[3]), atk: num(r[4]), cd: num(r[5]) }; };
  const todos = () => [...S.meus, ...INIMIGOS];
  const iniOf = id => todos().find(x => x.id === id);
  function valeDe(pat, na, nOps, naG) {
    const p = PAT[pat] || PAT.Soldado; let v = p.vale === "ops" ? nOps : p.vale === "2ops" ? 2 * nOps : p.vale;
    return v * Math.pow(2, (na - naG) / 2);   // 2 NA acima vale o dobro; 2 abaixo, metade
  }

  // ---------- montagem ----------
  function monta() {
    el = document.createElement("div"); el.id = "mestre"; el.className = "gar mst";
    el.innerHTML = `<i class="th-stripes" aria-hidden="true"></i>
      <header class="gar-top">
        <button class="gar-back" data-mst-x data-nosfx>‹ MENU</button>
        <div class="gar-tt"><small id="mstSub">141 // DOCUMENTO DO MESTRE</small><b id="mstTit">MODO MESTRE</b></div>
        <div class="gar-code" aria-hidden="true"><i class="th-sl"></i><span>Æ</span></div>
      </header>
      <section class="mst-home" id="mstHome" hidden></section>
      <div class="mst-tool" id="mstTool">
        <div class="gar-chips mst-paineis" id="mstPaineis"></div>
        <span class="mst-sp"></span>
        <span class="mst-addw"><button class="btn sm acc" data-cv="menu" aria-haspopup="true" title="Colocar algo no canvas" data-nosfx>+ ADICIONAR ▾</button>
          <span class="mst-addm" id="mstAddM" hidden>
            <button class="btn sm" data-cv="nota" data-nosfx>✎ NOTA</button>
            <button class="btn sm" data-cv="addop" data-nosfx>◆ FICHA DE OPERADOR</button>
            <button class="btn sm" data-cv="addveic" data-nosfx>⛟ VEÍCULO</button>
            <button class="btn sm" data-cv="additem" data-nosfx>⬡ ITEM / ARMA / EQUIPAMENTO</button>
            <button class="btn sm mst-so-mestre" data-cv="painel|best" data-nosfx>☠ INIMIGO (BESTIÁRIO)</button>
            <button class="btn sm" data-cv="painel|criar" data-nosfx>✚ CRIAR INIMIGO</button>
          </span></span>
        <button class="btn sm mst-modosel" data-cv="modosel" title="No toque: arrastar o fundo seleciona caixas e tocar no topo marca a caixa" data-nosfx>⬚ SELECIONAR</button>
        <button class="btn sm" data-cv="organizar" title="Volta os painéis abertos para a posição padrão" data-nosfx>ORGANIZAR</button>
        <span class="mst-zoom"><button class="btn sm" data-cv="zm" title="Afastar (Ctrl + roda)" data-nosfx>−</button><b id="mstZ">100%</b><button class="btn sm" data-cv="zp" title="Aproximar (Ctrl + roda)" data-nosfx>+</button></span>
        <button class="btn sm" data-cv="centro" title="Enquadrar tudo" data-nosfx>⌖ ENQUADRAR</button>
      </div>
      <section class="mst-cv" id="mstCv"><div class="mst-world" id="mstWorld"><div class="mst-grps" id="mstGrps"></div><svg class="mst-lns" id="mstLns" width="1" height="1" aria-hidden="true"></svg></div>
        <div class="mst-marq" id="mstMarq" hidden></div><div class="mst-selbar" id="mstSel" hidden></div>
        <p class="mst-cv-dica">ARRASTE O FUNDO PARA SELECIONAR // ESPAÇO + ARRASTAR OU BOTÃO DO MEIO PARA MOVER // CTRL + RODA PARA ZOOM // PUXE A BOLINHA DA BORDA PARA LIGAR CAIXAS</p></section>
      <div class="gar-det" id="mstDet" hidden></div>
      <input type="file" id="mstImg" accept="image/*" hidden><input type="file" id="mstArq" accept=".json,application/json" hidden multiple>`;
    document.body.appendChild(el);
    ligaCanvas();
    el.addEventListener("click", clique);
    el.addEventListener("input", digita);
    el.addEventListener("change", digita);
    el.querySelector("#mstImg").addEventListener("change", e => { const f = e.target.files[0]; e.target.value = ""; if (f && imgCb) recebeImg(f); });
    el.querySelector("#mstArq").addEventListener("change", e => { const fs = [...e.target.files]; e.target.value = ""; if (fs.length && arqCb) arqCb(fs); });
    document.addEventListener("keydown", e => {
      if (!el.classList.contains("show")) return;
      if (document.querySelector(".modal.show, .acat.show") || (window.GARAGEM && GARAGEM.aberta)) return;   // janelas por cima (código do item, editor de veículo)
      if (e.key === "Escape") {
        if (e.target.closest && e.target.closest(".mcb-t[contenteditable=true]")) return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (!$d().hidden) fechaDet(); else if (!el.querySelector("#mstAddM").hidden) el.querySelector("#mstAddM").hidden = true; else if (vista === "cv") vaiHome(); else fechar();
      }
    }, true);
    if (window.GARAGEM && GARAGEM.externo) GARAGEM.externo({
      achar: uid => { const c = S.cv && S.cv.caixas.find(x => x.tipo === "veiculo" && x.g && x.g.uid === uid); return c ? c.g : null; },
      salvar: salvaLogo,
      render: () => { if (el.classList.contains("show") && vista === "cv") render(); },
      remover: uid => removeVeic(S.cv.caixas.find(x => x.tipo === "veiculo" && x.g && x.g.uid === uid)),
    });
  }
  function removeVeic(c) {
    if (!c) return;
    ask(`Tirar ${GARAGEM.nome(c.g)} do canvas? A ficha dele (PV, munição, anotações) some desta tabela.`, { top: "MODO MESTRE", yes: "TIRAR", no: "MANTER" }).then(ok => { if (!ok) return; S.cv.caixas = S.cv.caixas.filter(x => x !== c); salva(); render(); sfx("fechar"); });
  }
  const $d = () => el.querySelector("#mstDet");
  // ===================== CANVAS LIVRE =====================
  // Cada painel (Encontro, Bestiário...) é uma caixa solta num quadro infinito, como o Canvas do Obsidian:
  // arrasta pelo topo, redimensiona pelo canto, minimiza, fecha. Dá para soltar notas e fichas de inimigo.
  // No celular (tela estreita) as caixas viram uma coluna, sem arrastar.
  const ABAS = [["enc", "ENCONTRO"], ["best", "BESTIÁRIO"], ["criar", "CRIAR INIMIGO"], ["loja", "LOJA"], ["regras", "REGRAS"], ["notas", "NOTAS"]];
  const FUNC = { enc: () => encontro(), best: () => bestiario(), criar: () => criar(), loja: () => loja(), regras: () => regras(), notas: () => notas() };
  const PADRAO = { enc: [24, 24, 860, 700, 0], best: [908, 24, 620, 700, 0], notas: [24, 748, 420, 300, 0], criar: [1552, 24, 980, 760, 1], loja: [908, 748, 900, 560, 1], regras: [1552, 808, 700, 600, 1] };
  const CORES = ["", "c1", "c2", "c3", "c4"];
  const PADRAO_LITE = { notas: [24, 24, 420, 340, 0], criar: [468, 24, 980, 760, 0], regras: [1472, 24, 700, 600, 1], enc: [24, 400, 860, 700, 1], best: [24, 1120, 620, 700, 1], loja: [24, 1840, 900, 560, 1] };
  const padrao = () => LITE ? PADRAO_LITE : PADRAO;
  function cvPadrao() { return { x: 0, y: 0, z: .8, caixas: Object.entries(padrao()).map(([k, [x, y, w, h, f]]) => ({ id: "p-" + k, tipo: "painel", painel: k, x, y, w, h, min: 0, fechado: !!f })) }; }
  let zTopo = 10;
  const fluxo = () => matchMedia("(max-width:700px)").matches;
  const $cv = () => el.querySelector("#mstCv"), $w = () => el.querySelector("#mstWorld");
  const cxOf = id => S.cv.caixas.find(c => c.id === id);
  function aplicaVista() {
    const w = $w(); if (!w) return;
    if (fluxo()) { w.style.transform = "none"; $cv().classList.add("flow"); }
    else { $cv().classList.remove("flow"); w.style.transform = `translate(${S.cv.x}px,${S.cv.y}px) scale(${S.cv.z})`; $cv().style.backgroundPosition = `${S.cv.x}px ${S.cv.y}px`; $cv().style.backgroundSize = `${32 * S.cv.z}px ${32 * S.cv.z}px`; }
    const zz = el.querySelector("#mstZ"); if (zz) zz.textContent = Math.round(S.cv.z * 100) + "%";
  }
  function tituloCx(c) {
    if (c.tipo === "painel") return (ABAS.find(a => a[0] === c.painel) || [, ""])[1] + (c.painel === "enc" && S.enc.lista.length ? ` // ${S.enc.lista.length}` : "");
    if (c.tipo === "ficha") { const o = iniOf(c.ref); return o ? o.nome : "FICHA"; }
    if (c.tipo === "comb") { const k = cOf(c.uid), e = k && encDe(k); return k ? `⚔ ${k.nome}${e && S.encs.length > 1 ? " // " + e.nome : ""}` : "COMBATENTE"; }
    if (c.tipo === "op") { const d = opDados(c); return d ? "◆ " + FICHAS.summary(d).cod : "FICHA APAGADA"; }
    if (c.tipo === "veiculo") return c.g && window.GARAGEM ? "⛟ " + GARAGEM.nome(c.g) : "VEÍCULO";
    if (c.tipo === "item") return (c.it && c.it.f.name) || "ITEM";
    return c.titulo || "NOTA";
  }
  function corpoCx(c) {
    if (c.tipo === "painel") return FUNC[c.painel]();
    if (c.tipo === "ficha") {
      const o = iniOf(c.ref); if (!o) return '<p class="note">Este inimigo foi apagado.</p>';
      const meu = S.meus.some(x => x.id === o.id);
      const bt = LITE ? (meu ? `<button class="btn sm" data-mst-meued="${E(o.id)}" data-nosfx>✎ EDITAR NO CRIADOR</button>` : "") : `<button class="btn sm acc" data-mst-add1="${E(o.id)}" data-nosfx>+ ENCONTRO</button>`;
      return blocoInimigo(o) + (bt ? `<div class="gar-det-b">${bt}</div>` : "");
    }
    if (c.tipo === "op") return opCorpo(c);
    if (c.tipo === "comb") return combCorpo(c);
    if (c.tipo === "veiculo") return c.g && window.GARAGEM ? GARAGEM.card(c.g) : "";
    if (c.tipo === "item") return itemCorpo(c);
    return `<textarea class="ta mst-nota-ta" data-cv-nota="${c.id}" placeholder="Escreva aqui...">${E(c.txt || "")}</textarea>`;
  }
  function posiciona(node, c) {
    node.style.left = c.x + "px"; node.style.top = c.y + "px"; node.style.width = c.w + "px"; node.style.height = c.min ? "" : c.h + "px";
    node.classList.toggle("min", !!c.min);
    if (c.tipo === "item") node.classList.toggle("com-img", !!(c.it && c.it.img));
    node.className = node.className.replace(/\bcor-c\d\b/g, "").trim() + (c.cor ? " cor-" + c.cor : "");
  }
  function criaNo(c) {
    const n = document.createElement("div"); n.className = "mcb t-" + c.tipo + (c.painel ? " p-" + c.painel : ""); n.dataset.bid = c.id;
    const extra = c.tipo === "item" ? `<button class="btn ico" data-cv="iinfo|${c.id}" title="Ver as informações" data-nosfx>i</button>` : c.tipo === "op" && !LITE ? `<button class="btn ico" data-cv="openc|${c.id}" title="Pôr no encontro" data-nosfx>⚔</button>` : "";
    n.innerHTML = `<div class="mcb-h"><span class="mcb-t"${c.tipo === "nota" ? ' title="Dois cliques para renomear"' : ""}></span><span class="mcb-acts">${extra}${c.tipo === "nota" ? `<button class="btn ico" data-cv="cor|${c.id}" title="Trocar a cor" data-nosfx>◐</button>` : ""}<button class="btn ico" data-cv="min|${c.id}" title="Minimizar" data-nosfx>–</button><button class="btn ico" data-cv="x|${c.id}" title="${c.tipo === "painel" ? "Fechar painel (abre de novo na barra de cima)" : "Tirar do canvas"}" data-nosfx>×</button></span></div>
      <div class="mcb-b"></div><i class="mcb-rs" aria-hidden="true"></i>${["t", "r", "b", "l"].map(l => `<i class="mcb-pt pt-${l}" data-lado="${l}" title="Arraste até outra caixa para ligar"></i>`).join("")}`;
    $w().appendChild(n); return n;
  }
  function render() {
    if (!el || !S.cv || vista !== "cv") return;
    el.querySelector("#mstPaineis").innerHTML = ABAS.filter(([k]) => !bloq(k)).map(([k, n]) => { const c = S.cv.caixas.find(x => x.painel === k); return `<button class="gar-chip${c && !c.fechado ? " on" : ""}" data-cv="painel|${k}" title="${c && !c.fechado ? "Ir até o painel" : "Abrir o painel"}" data-nosfx>${n}${k === "enc" && S.enc.lista.length ? ` <em>${S.enc.lista.length}</em>` : ""}</button>`; }).join("");
    S.cv.caixas = S.cv.caixas.filter(b => b.tipo !== "comb" || cOf(b.uid));
    const w = $w(), vivos = new Set();
    const ordemCx = fluxo() ? [...S.cv.caixas].sort((a, b) => (a.y - b.y) || (a.x - b.x)) : S.cv.caixas;
    ordemCx.forEach((c, i) => {
      if (c.fechado) return;
      vivos.add(c.id);
      let n = w.querySelector(`[data-bid="${c.id}"]`) || criaNo(c);
      n.style.order = i;
      posiciona(n, c);
      n.querySelector(".mcb-t").textContent = tituloCx(c);
      if (c.min) return;
      const b = n.querySelector(".mcb-b");
      if (c.tipo === "nota" && b.firstChild) return;   // não reescreve a nota enquanto o mestre digita
      const y = b.scrollTop; b.innerHTML = corpoCx(c); b.scrollTop = y;
    });
    w.querySelectorAll(".mcb").forEach(n => { if (!vivos.has(n.dataset.bid)) { sel.delete(n.dataset.bid); n.remove(); } });
    w.querySelectorAll(".mcb").forEach(n => n.classList.toggle("mcb-sel", sel.has(n.dataset.bid)));
    desenhaGrupos(); desenhaLinhas(); barraSel();
    aplicaVista();
  }

  // ===================== GRUPOS, SELEÇÃO E LINHAS (como no Canvas do Obsidian) =====================
  // S.cv.grupos: [{ id, nome, cor, x, y, w, h }]  retângulo atrás das caixas; arrastar o topo leva junto o que está dentro
  // S.cv.linhas: [{ id, de, ladoDe, ate, ladoAte, cor, rot }]  ligação entre duas caixas, com seta e rótulo
  const CORES_G = ["", "c1", "c2", "c3", "c4", "c5", "c6"];
  const sel = new Set(); let selLinha = null, espaco = false, modoSel = false;
  const grupos = () => (S.cv.grupos = Array.isArray(S.cv.grupos) ? S.cv.grupos : []);
  const linhas = () => (S.cv.linhas = Array.isArray(S.cv.linhas) ? S.cv.linhas : []);
  const gOf = id => grupos().find(g => g.id === id);
  const altura = c => { if (!c.min) return c.h; const n = $w().querySelector(`[data-bid="${c.id}"]`); return n ? n.offsetHeight : 40; };
  function desenhaGrupos() {
    const box = el.querySelector("#mstGrps"), vivos = new Set();
    grupos().forEach(g => {
      vivos.add(g.id);
      let n = box.querySelector(`[data-gid="${g.id}"]`);
      if (!n) {
        n = document.createElement("div"); n.className = "mcg"; n.dataset.gid = g.id;
        n.innerHTML = `<div class="mcg-h"><span class="mcg-t" title="Dois cliques para renomear"></span><span class="mcg-acts"><button class="btn ico" data-cv="gnome|${g.id}" title="Renomear o grupo" data-nosfx>✎</button><button class="btn ico" data-cv="gcor|${g.id}" title="Trocar a cor do grupo" data-nosfx>◐</button><button class="btn ico" data-cv="gx|${g.id}" title="Desfazer o grupo (as caixas ficam)" data-nosfx>×</button></span></div><i class="mcg-rs" aria-hidden="true"></i>`;
        box.appendChild(n);
      }
      posGrupo(n, g);
      const t = n.querySelector(".mcg-t"); if (t.contentEditable !== "true") t.textContent = g.nome || "GRUPO";
    });
    box.querySelectorAll(".mcg").forEach(n => { if (!vivos.has(n.dataset.gid)) n.remove(); });
  }
  function posGrupo(n, g) {
    n.style.left = g.x + "px"; n.style.top = g.y + "px"; n.style.width = g.w + "px"; n.style.height = g.h + "px";
    n.className = "mcg" + (g.cor ? " cor-" + g.cor : "");
  }
  // ponto de saída na borda da caixa e a direção em que a linha sai
  const DIR = { t: [0, -1], r: [1, 0], b: [0, 1], l: [-1, 0] };
  function ponto(c, lado) {
    const h = altura(c);
    return lado === "t" ? [c.x + c.w / 2, c.y] : lado === "b" ? [c.x + c.w / 2, c.y + h] : lado === "l" ? [c.x, c.y + h / 2] : [c.x + c.w, c.y + h / 2];
  }
  function ladoPerto(c, px, py) {
    let melhor = "l", d = Infinity;
    ["t", "r", "b", "l"].forEach(l => { const [x, y] = ponto(c, l), dd = Math.hypot(x - px, y - py); if (dd < d) { d = dd; melhor = l; } });
    return melhor;
  }
  // lados que se olham: a linha sai pela borda virada para a outra caixa (recalcula quando as caixas se mexem)
  function lados(a, b) {
    const ha = altura(a), hb = altura(b), dx = (b.x + b.w / 2) - (a.x + a.w / 2), dy = (b.y + hb / 2) - (a.y + ha / 2);
    const sepX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w)), sepY = Math.max(b.y - (a.y + ha), a.y - (b.y + hb));
    if (sepX > sepY) return dx > 0 ? ["r", "l"] : ["l", "r"];
    return dy > 0 ? ["b", "t"] : ["t", "b"];
  }
  function caminho(p1, d1, p2, d2) {
    const k = Math.max(40, Math.min(260, Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) * .4));
    const c1 = [p1[0] + d1[0] * k, p1[1] + d1[1] * k], c2 = d2 ? [p2[0] + d2[0] * k, p2[1] + d2[1] * k] : p1;
    // seta: segue a direção da curva no fim
    const vx = p2[0] - c2[0], vy = p2[1] - c2[1], L = Math.hypot(vx, vy) || 1, ux = vx / L, uy = vy / L, s = 12;
    const a = [p2[0] - ux * s - uy * s * .55, p2[1] - uy * s + ux * s * .55], b = [p2[0] - ux * s + uy * s * .55, p2[1] - uy * s - ux * s * .55];
    const t = .5, mt = 1 - t, mx = mt ** 3 * p1[0] + 3 * mt * mt * t * c1[0] + 3 * mt * t * t * c2[0] + t ** 3 * p2[0], my = mt ** 3 * p1[1] + 3 * mt * mt * t * c1[1] + 3 * mt * t * t * c2[1] + t ** 3 * p2[1];
    return { d: `M${p1[0]},${p1[1]} C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`, seta: `M${p2[0]},${p2[1]} L${a[0]},${a[1]} L${b[0]},${b[1]} Z`, meio: [mx, my] };
  }
  function desenhaLinhas(temp) {
    const svg = el.querySelector("#mstLns"); if (!svg) return;
    const existe = new Set(S.cv.caixas.map(c => c.id));
    S.cv.linhas = linhas().filter(l => existe.has(l.de) && existe.has(l.ate));
    let h = "";
    linhas().forEach(l => {
      const a = cxOf(l.de), b = cxOf(l.ate); if (!a || !b || a.fechado || b.fechado) return;
      const [la, lb] = lados(a, b);
      const P = caminho(ponto(a, la), DIR[la], ponto(b, lb), DIR[lb]);
      h += `<g class="mln${l.cor ? " cor-" + l.cor : ""}${selLinha === l.id ? " mln-on" : ""}" data-lid="${l.id}"><path class="mln-hit" d="${P.d}"/><path class="mln-p" d="${P.d}"/><path class="mln-s" d="${P.seta}"/>${l.rot ? `<text x="${P.meio[0]}" y="${P.meio[1]}" text-anchor="middle" dominant-baseline="middle">${E(l.rot)}</text>` : ""}</g>`;
    });
    if (temp) { const P = caminho(temp.p1, temp.d1, temp.p2, null); h += `<g class="mln tmp"><path class="mln-p" d="${P.d}"/><path class="mln-s" d="${P.seta}"/></g>`; }
    svg.innerHTML = h;
  }
  function barraSel() {
    const b = el.querySelector("#mstSel"); if (!b) return;
    const l = selLinha && linhas().find(x => x.id === selLinha);
    if (l) {
      b.innerHTML = `<span>LINHA</span><input class="in" id="mstLRot" value="${E(l.rot || "")}" maxlength="40" placeholder="rótulo (opcional)"><button class="btn sm" data-cv="lcor" title="Trocar a cor" data-nosfx>◐ COR</button><button class="btn sm" data-cv="linv" title="Inverter a direção da seta" data-nosfx>⇄</button><button class="btn sm danger" data-cv="lx" title="Apagar a linha (Delete)" data-nosfx>× APAGAR</button><button class="btn sm" data-cv="semsel" data-nosfx>OK</button>`;
      b.hidden = false; return;
    }
    if (sel.size && !fluxo()) {
      b.innerHTML = `<span><b>${sel.size}</b> CAIXA${sel.size === 1 ? "" : "S"} SELECIONADA${sel.size === 1 ? "" : "S"}</span>${sel.size > 1 ? '<button class="btn sm acc" data-cv="grupo" title="Cria um grupo em volta das caixas selecionadas" data-nosfx>⬚ CRIAR GRUPO</button>' : '<small>SHIFT + CLIQUE OU ARRASTE PARA PEGAR MAIS</small>'}<button class="btn sm" data-cv="semsel" data-nosfx>LIMPAR</button>`;
      b.hidden = false; return;
    }
    b.hidden = true; b.innerHTML = "";
  }
  function marcaSel() { $w().querySelectorAll(".mcb").forEach(n => n.classList.toggle("mcb-sel", sel.has(n.dataset.bid))); barraSel(); }
  function limpaSel() { if (!sel.size && !selLinha) return; sel.clear(); selLinha = null; marcaSel(); desenhaLinhas(); }
  function criaGrupo() {
    const L = [...sel].map(cxOf).filter(c => c && !c.fechado); if (L.length < 2) return;
    const pad = 30, x0 = Math.min(...L.map(c => c.x)) - pad, y0 = Math.min(...L.map(c => c.y)) - pad - 34, x1 = Math.max(...L.map(c => c.x + c.w)) + pad, y1 = Math.max(...L.map(c => c.y + altura(c))) + pad;
    const g = { id: "g-" + uidNovo(), nome: "GRUPO", cor: "", x: Math.round(x0), y: Math.round(y0), w: Math.round(x1 - x0), h: Math.round(y1 - y0) };
    grupos().push(g); sel.clear(); salva(); render(); sfx("clique");
    renomeiaGrupo(g.id);
  }
  function renomeiaGrupo(id) {
    const g = gOf(id), t = el.querySelector(`[data-gid="${id}"] .mcg-t`); if (!g || !t) return;
    t.contentEditable = "true"; t.focus(); document.getSelection().selectAllChildren(t);
    const fim = () => { t.contentEditable = "false"; g.nome = (t.textContent.trim() || "GRUPO").slice(0, 60); t.textContent = g.nome; salva(); t.removeEventListener("blur", fim); };
    t.addEventListener("blur", fim); t.onkeydown = ev => { if (ev.key === "Enter" || ev.key === "Escape") { ev.preventDefault(); t.blur(); } };
  }
  function acaoGrupoLinha(k, id) {
    if (k === "grupo") return criaGrupo();
    if (k === "semsel") return limpaSel();
    if (k === "gnome") return renomeiaGrupo(id);
    if (k === "gcor") { const g = gOf(id); if (!g) return; g.cor = CORES_G[(CORES_G.indexOf(g.cor || "") + 1) % CORES_G.length]; salva(); desenhaGrupos(); sfx("hover"); return; }
    if (k === "gx") { S.cv.grupos = grupos().filter(g => g.id !== id); salva(); desenhaGrupos(); sfx("fechar"); return; }
    const l = selLinha && linhas().find(x => x.id === selLinha); if (!l) return;
    if (k === "lcor") { l.cor = CORES_G[(CORES_G.indexOf(l.cor || "") + 1) % CORES_G.length]; salva(); desenhaLinhas(); sfx("hover"); return; }
    if (k === "linv") { [l.de, l.ate] = [l.ate, l.de]; [l.ladoDe, l.ladoAte] = [l.ladoAte, l.ladoDe]; salva(); desenhaLinhas(); sfx("clique"); return; }
    if (k === "lx") { S.cv.linhas = linhas().filter(x => x !== l); selLinha = null; salva(); desenhaLinhas(); barraSel(); sfx("fechar"); return; }
  }
  // traz uma caixa para a frente e a vista até ela
  function foca(c) {
    const n = $w().querySelector(`[data-bid="${c.id}"]`); if (!n) return;
    n.style.zIndex = ++zTopo;
    if (fluxo()) { n.scrollIntoView({ block: "start", behavior: "smooth" }); return; }
    const r = $cv().getBoundingClientRect(), vx = (c.x + c.w / 2) * S.cv.z + S.cv.x, vy = (c.y + Math.min(c.h, 400) / 2) * S.cv.z + S.cv.y;
    if (vx < 0 || vx > r.width || vy < 0 || vy > r.height || c.x * S.cv.z + S.cv.x < 0 || c.y * S.cv.z + S.cv.y < 0) {
      S.cv.x = r.width / 2 - (c.x + c.w / 2) * S.cv.z; S.cv.y = 40 - c.y * S.cv.z; aplicaVista(); salva();
    }
    n.classList.add("mcb-pisca"); setTimeout(() => n.classList.remove("mcb-pisca"), 700);
  }
  function abrePainel(k) {
    if (bloq(k)) { sfx("errado"); toast("NÃO DISPONÍVEL NO MODO LITE", true); return; }
    const c = S.cv.caixas.find(x => x.painel === k); if (!c) return;
    c.fechado = false; c.min = 0; salva(); render(); foca(c); sfx("clique");
  }
  function centroVista() { const r = $cv().getBoundingClientRect(); return { x: (r.width / 2 - S.cv.x) / S.cv.z, y: (r.height / 2 - S.cv.y) / S.cv.z }; }
  // caixa nova: perto do centro da vista, no primeiro lugar livre (anda em espiral até achar)
  function lugarLivre(w, h) {
    const m = centroVista(), x0 = Math.round(m.x - w / 2), y0 = Math.round(m.y - h / 2), pad = 16;
    const L = S.cv.caixas.filter(c => !c.fechado).map(c => ({ x: c.x - pad, y: c.y - pad, r: c.x + c.w + pad, b: c.y + (c.min ? 40 : c.h) + pad }));
    const livre = (x, y) => !L.some(q => x < q.r && x + w > q.x && y < q.b && y + h > q.y);
    if (fluxo() || livre(x0, y0)) return { x: x0, y: y0 };
    const passo = 80;
    for (let anel = 1; anel < 40; anel++) for (let i = -anel; i <= anel; i++) for (const [dx, dy] of [[i, -anel], [anel, i], [i, anel], [-anel, i]]) {
      const x = x0 + dx * passo, y = y0 + dy * passo; if (livre(x, y)) return { x, y };
    }
    return { x: x0 + 30, y: y0 + 30 };
  }
  function novaCaixa(o) { const w = o.w || 320, h = o.h || 240, pos = lugarLivre(w, h); const c = Object.assign({ id: "c-" + uidNovo(), x: pos.x, y: pos.y, min: 0 }, o); S.cv.caixas.push(c); salva(); render(); foca(c); return c; }
  function enquadra() {
    const L = [...S.cv.caixas.filter(c => !c.fechado), ...grupos()]; if (!L.length || fluxo()) return;
    const x0 = Math.min(...L.map(c => c.x)), y0 = Math.min(...L.map(c => c.y)), x1 = Math.max(...L.map(c => c.x + c.w)), y1 = Math.max(...L.map(c => c.y + (c.min ? 40 : c.h)));
    const r = $cv().getBoundingClientRect(), z = Math.max(.25, Math.min(1.2, Math.min((r.width - 40) / (x1 - x0), (r.height - 40) / (y1 - y0))));
    S.cv.z = z; S.cv.x = (r.width - (x1 - x0) * z) / 2 - x0 * z; S.cv.y = 20 - y0 * z; aplicaVista(); salva();
  }
  function zoomEm(f, px, py) {
    const r = $cv().getBoundingClientRect(); if (px == null) { px = r.width / 2; py = r.height / 2; }
    const z = Math.max(.25, Math.min(2, S.cv.z * f)), k = z / S.cv.z;
    S.cv.x = px - (px - S.cv.x) * k; S.cv.y = py - (py - S.cv.y) * k; S.cv.z = z; aplicaVista();
    clearTimeout(zoomEm.t); zoomEm.t = setTimeout(salva, 300);
  }
  function acaoCanvas(cmd) {
    const [k, id] = cmd.split("|");
    const m = el.querySelector("#mstAddM");
    if (k === "menu") { m.hidden = !m.hidden; sfx("hover"); return; }
    m.hidden = true;
    if (k === "painel") { if (bloq(id)) return abrePainel(id); const c = S.cv.caixas.find(x => x.painel === id); if (c && !c.fechado) { c.min = 0; render(); foca(c); sfx("clique"); } else abrePainel(id); return; }
    if (k === "nota") { novaCaixa({ tipo: "nota", titulo: "NOTA", txt: "", w: 320, h: 240 }); sfx("clique"); return; }
    if (k === "addop") return escolheFichas();
    if (k === "addveic") return escolheVeiculo();
    if (k === "additem") return editorItem(null);
    if (k === "organizar") { Object.entries(padrao()).forEach(([p, [x, y, w, h]]) => { const c = S.cv.caixas.find(q => q.painel === p); if (c) Object.assign(c, { x, y, w, h, min: 0 }); }); let i = 0; S.cv.caixas.filter(c => c.tipo !== "painel" && !c.fechado).forEach(c => { c.x = 2560 + (i % 3) * 460; c.y = 24 + Math.floor(i / 3) * 560; i++; }); salva(); render(); enquadra(); sfx("clique"); return; }
    if (k === "zm") return zoomEm(1 / 1.2);
    if (k === "zp") return zoomEm(1.2);
    if (k === "centro") { enquadra(); sfx("clique"); return; }
    if (k === "modosel") { modoSel = !modoSel; el.querySelector(".mst-modosel").classList.toggle("acc", modoSel); if (!modoSel) limpaSel(); sfx("clique"); return; }
    if (["grupo", "semsel", "gnome", "gcor", "gx", "lcor", "linv", "lx"].includes(k)) return acaoGrupoLinha(k, id);
    const c = cxOf(id); if (!c) return;
    if (k === "min") { c.min = c.min ? 0 : 1; salva(); render(); sfx("clique"); return; }
    if (k === "iinfo") return infoItem(c);
    if (k === "openc") { if (LITE) return; const d = opDados(c); if (!d) return; addOperador({ id: c.ref || "", data: d }); toast(`${FICHAS.summary(d).cod} ENTROU NO ENCONTRO`); sfx("clique"); render(); return; }
    if (k === "cor") { c.cor = CORES[(CORES.indexOf(c.cor || "") + 1) % CORES.length]; salva(); posiciona($w().querySelector(`[data-bid="${c.id}"]`), c); return; }
    if (k === "x") {
      if (c.tipo === "painel") { c.fechado = true; salva(); render(); sfx("fechar"); return; }
      const apaga = () => { S.cv.caixas = S.cv.caixas.filter(x => x !== c); salva(); render(); sfx("fechar"); };
      if (c.tipo === "veiculo") return removeVeic(c);
      if (c.tipo === "item") return ask(`Tirar ${c.it.f.name || "este item"} do canvas?`, { top: "MODO MESTRE", yes: "TIRAR", no: "MANTER" }).then(ok => { if (ok) apaga(); });
      if (c.tipo === "nota" && (c.txt || "").trim()) return ask("Apagar esta nota do canvas?", { top: "MODO MESTRE", yes: "APAGAR", no: "MANTER" }).then(ok => { if (ok) apaga(); });
      apaga();
    }
  }
  function ligaCanvas() {
    const cv = $cv(), toques = new Map(); let pinca = null;
    const mundo = (cx, cy) => { const r = cv.getBoundingClientRect(); return [(cx - r.left - S.cv.x) / S.cv.z, (cy - r.top - S.cv.y) / S.cv.z]; };
    // arrasta algo e chama mv(dx, dy) em unidades do canvas; fim() ao soltar
    function arrasta(e, alvo, mv, fim) {
      const sx = e.clientX, sy = e.clientY; let mexeu = false;
      alvo.setPointerCapture(e.pointerId);
      const m = ev => { const dx = (ev.clientX - sx) / S.cv.z, dy = (ev.clientY - sy) / S.cv.z; if (Math.abs(ev.clientX - sx) + Math.abs(ev.clientY - sy) > 3) mexeu = true; mv(dx, dy, ev); };
      const up = ev => { alvo.removeEventListener("pointermove", m); alvo.removeEventListener("pointerup", up); alvo.removeEventListener("lostpointercapture", up); fim(mexeu, ev); };
      alvo.addEventListener("pointermove", m); alvo.addEventListener("pointerup", up); alvo.addEventListener("lostpointercapture", up);
    }
    function pan(e) {
      toques.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (toques.size === 2) { const [a, b] = [...toques.values()]; pinca = { d: Math.hypot(a.x - b.x, a.y - b.y), z: S.cv.z }; return; }
      const sx = e.clientX - S.cv.x, sy = e.clientY - S.cv.y, x0 = e.clientX, y0 = e.clientY; let mexeu = false;
      cv.classList.add("panning"); cv.setPointerCapture(e.pointerId);
      const mv = ev => { if (toques.has(ev.pointerId)) toques.set(ev.pointerId, { x: ev.clientX, y: ev.clientY });
        if (pinca && toques.size === 2) { const [a, b] = [...toques.values()], r = cv.getBoundingClientRect(); zoomEm((pinca.z * Math.hypot(a.x - b.x, a.y - b.y) / pinca.d) / S.cv.z, (a.x + b.x) / 2 - r.left, (a.y + b.y) / 2 - r.top); return; }
        if (Math.abs(ev.clientX - x0) + Math.abs(ev.clientY - y0) > 4) mexeu = true;
        S.cv.x = ev.clientX - sx; S.cv.y = ev.clientY - sy; aplicaVista(); };
      const up = ev => { toques.delete(ev.pointerId); if (toques.size < 2) pinca = null; if (toques.size) return; cv.classList.remove("panning"); cv.removeEventListener("pointermove", mv); cv.removeEventListener("pointerup", up); cv.removeEventListener("pointercancel", up); if (!mexeu) limpaSel(); salva(); };
      cv.addEventListener("pointermove", mv); cv.addEventListener("pointerup", up); cv.addEventListener("pointercancel", up);
    }
    // retângulo de seleção (mouse no fundo)
    function laco(e) {
      const mq = el.querySelector("#mstMarq"), r = cv.getBoundingClientRect(), x0 = e.clientX - r.left, y0 = e.clientY - r.top, base = e.shiftKey ? new Set(sel) : new Set();
      if (!e.shiftKey && selLinha) { selLinha = null; desenhaLinhas(); barraSel(); }
      arrasta(e, cv, (dx, dy, ev) => {
        const x1 = ev.clientX - r.left, y1 = ev.clientY - r.top, L = Math.min(x0, x1), T = Math.min(y0, y1), W = Math.abs(x1 - x0), H = Math.abs(y1 - y0);
        Object.assign(mq.style, { left: L + "px", top: T + "px", width: W + "px", height: H + "px" }); mq.hidden = W + H < 4;
        const a = [(L - S.cv.x) / S.cv.z, (T - S.cv.y) / S.cv.z], b = [(L + W - S.cv.x) / S.cv.z, (T + H - S.cv.y) / S.cv.z];
        sel.clear(); base.forEach(id => sel.add(id));
        if (W + H >= 4) S.cv.caixas.forEach(c => { if (!c.fechado && c.x < b[0] && c.x + c.w > a[0] && c.y < b[1] && c.y + altura(c) > a[1]) sel.add(c.id); });
        marcaSel();
      }, mexeu => { mq.hidden = true; if (!mexeu && !e.shiftKey) limpaSel(); });
    }
    cv.addEventListener("pointerdown", e => {
      if (e.target.closest(".mst-selbar")) return;
      if (fluxo()) { const b = e.target.closest(".mcb"); if (b) b.style.zIndex = ++zTopo; return; }
      // linha: clique seleciona
      const ln = e.target.closest(".mln[data-lid]");
      if (ln && e.button === 0) { selLinha = ln.dataset.lid; sel.clear(); marcaSel(); desenhaLinhas(); e.preventDefault(); return; }
      const box = e.target.closest(".mcb"), grp = !box && e.target.closest(".mcg-h, .mcg-rs");
      const fundo = (!box && !grp) || e.button === 1;
      if (fundo) {
        e.preventDefault();
        if ((e.pointerType === "mouse" && e.button === 0 && !espaco) || (modoSel && e.pointerType !== "mouse" && toques.size === 0)) return laco(e);
        return pan(e);
      }
      if (e.button !== 0) return;
      // grupo: topo arrasta o grupo e o que está dentro; canto redimensiona
      if (grp) {
        if (e.target.closest("button,[contenteditable=true]")) return;
        const g = gOf(grp.closest(".mcg").dataset.gid); if (!g) return;
        const no = grp.closest(".mcg");
        if (grp.classList.contains("mcg-rs")) { const o = { w: g.w, h: g.h }; arrasta(e, no, (dx, dy) => { g.w = Math.max(160, Math.round(o.w + dx)); g.h = Math.max(100, Math.round(o.h + dy)); posGrupo(no, g); }, () => salva()); e.preventDefault(); return; }
        const dentro = c => { const cx = c.x + c.w / 2, cy = c.y + altura(c) / 2; return cx > g.x && cx < g.x + g.w && cy > g.y && cy < g.y + g.h; };
        const cxs = S.cv.caixas.filter(c => !c.fechado && dentro(c)).map(c => ({ c, x: c.x, y: c.y, n: $w().querySelector(`[data-bid="${c.id}"]`) }));
        const gs = grupos().filter(o => o !== g && o.x >= g.x && o.y >= g.y && o.x + o.w <= g.x + g.w && o.y + o.h <= g.y + g.h).map(o => ({ g: o, x: o.x, y: o.y, n: el.querySelector(`[data-gid="${o.id}"]`) }));
        const o = { x: g.x, y: g.y }; no.classList.add("dragging");
        arrasta(e, no, (dx, dy) => {
          g.x = Math.round(o.x + dx); g.y = Math.round(o.y + dy); posGrupo(no, g);
          cxs.forEach(q => { q.c.x = Math.round(q.x + dx); q.c.y = Math.round(q.y + dy); if (q.n) posiciona(q.n, q.c); });
          gs.forEach(q => { q.g.x = Math.round(q.x + dx); q.g.y = Math.round(q.y + dy); if (q.n) posGrupo(q.n, q.g); });
          desenhaLinhas();
        }, () => { no.classList.remove("dragging"); salva(); });
        e.preventDefault(); return;
      }
      // ⇱ de um combatente: arrastar para fora do Encontro abre a ficha numa caixa ali
      const dh = e.target.closest(".mst-c-drag");
      if (dh && !LITE) {
        const k = cOf(dh.closest(".mst-c").dataset.uid); if (!k) return;
        const fant = document.createElement("div"); fant.className = "mst-fant"; fant.textContent = "⇱ " + k.nome; document.body.appendChild(fant);
        const pos = ev => { fant.style.left = ev.clientX + 12 + "px"; fant.style.top = ev.clientY + 8 + "px"; };
        pos(e); let fora = false;
        arrasta(e, dh, (dx, dy, ev) => { pos(ev); const r = box.getBoundingClientRect(); fora = ev.clientX < r.left || ev.clientX > r.right || ev.clientY < r.top || ev.clientY > r.bottom; fant.classList.toggle("ok", fora); },
          (mexeu, ev) => { fant.remove(); if (!mexeu) return; arrastouExp = Date.now(); if (fora) expande(k, mundo(ev.clientX, ev.clientY)); });
        e.preventDefault(); return;
      }
      box.style.zIndex = ++zTopo;
      const c = cxOf(box.dataset.bid); if (!c) return;
      // bolinha da borda: puxa uma linha até outra caixa
      const pt = e.target.closest(".mcb-pt");
      if (pt) {
        const lado = pt.dataset.lado, p1 = ponto(c, lado); let alvo = null;
        cv.classList.add("ligando");
        arrasta(e, pt, (dx, dy, ev) => {
          const p2 = mundo(ev.clientX, ev.clientY);
          const sob = document.elementFromPoint(ev.clientX, ev.clientY), nb = sob && sob.closest(".mcb");
          $w().querySelectorAll(".mcb.alvo").forEach(n => n.classList.remove("alvo"));
          alvo = nb && nb !== box ? nb : null; if (alvo) alvo.classList.add("alvo");
          desenhaLinhas({ p1, d1: DIR[lado], p2 });
        }, (mexeu, ev) => {
          cv.classList.remove("ligando"); $w().querySelectorAll(".mcb.alvo").forEach(n => n.classList.remove("alvo"));
          const b = alvo && cxOf(alvo.dataset.bid);
          if (b) { const p2 = mundo(ev.clientX, ev.clientY), l = { id: "l-" + uidNovo(), de: c.id, ladoDe: lado, ate: b.id, ladoAte: ladoPerto(b, p2[0], p2[1]), cor: "", rot: "" }; linhas().push(l); selLinha = l.id; sel.clear(); salva(); marcaSel(); sfx("clique"); }
          desenhaLinhas();
        });
        e.preventDefault(); return;
      }
      const h = e.target.closest(".mcb-h"), rs = e.target.closest(".mcb-rs");
      // shift + clique no topo: entra/sai da seleção
      if (h && (e.shiftKey || (modoSel && e.pointerType !== "mouse")) && !e.target.closest("button,[contenteditable=true]")) { if (sel.has(c.id)) sel.delete(c.id); else sel.add(c.id); selLinha = null; marcaSel(); desenhaLinhas(); e.preventDefault(); return; }
      if (!sel.has(c.id) && (sel.size || selLinha)) limpaSel();
      if (!(h || rs) || e.target.closest("button,input,[contenteditable=true]")) return;
      if (rs) {
        const o = { w: c.w, h: c.h }; box.classList.add("resizing");
        arrasta(e, box, (dx, dy) => { c.w = Math.max(240, Math.round(o.w + dx)); c.h = Math.max(120, Math.round(o.h + dy)); posiciona(box, c); desenhaLinhas(); }, () => { box.classList.remove("resizing"); salva(); });
        e.preventDefault(); return;
      }
      // move a caixa (ou todas as selecionadas)
      const grupoMov = sel.has(c.id) && sel.size > 1 ? [...sel].map(cxOf).filter(Boolean) : [c];
      const ini = grupoMov.map(q => ({ c: q, x: q.x, y: q.y, n: $w().querySelector(`[data-bid="${q.id}"]`) }));
      box.classList.add("dragging");
      // fichas, inimigos e combatentes podem ser soltos dentro do Encontro
      const soltavel = !LITE && ini.length === 1 && ["comb", "op", "ficha"].includes(c.tipo);
      const encNo = () => { const b = S.cv.caixas.find(x => x.painel === "enc"); return b && !b.fechado ? $w().querySelector(`[data-bid="${b.id}"]`) : null; };
      const sobreEnc = ev => { const n = encNo(); if (!n) return false; const r = n.getBoundingClientRect(); return ev.clientX > r.left && ev.clientX < r.right && ev.clientY > r.top && ev.clientY < r.bottom; };
      arrasta(e, box, (dx, dy, ev) => { ini.forEach(q => { q.c.x = Math.round(q.x + dx); q.c.y = Math.round(q.y + dy); if (q.n) posiciona(q.n, q.c); }); desenhaLinhas(); if (soltavel) { const n = encNo(); if (n) n.classList.toggle("alvo", sobreEnc(ev)); } },
        (mexeu, ev) => { box.classList.remove("dragging"); const n = soltavel && encNo(); if (n) n.classList.remove("alvo"); if (soltavel && mexeu && ev && sobreEnc(ev) && soltaNoEncontro(c)) return; salva(); });
      e.preventDefault();
    });
    cv.addEventListener("dblclick", e => {
      const gt = e.target.closest(".mcg-t"); if (gt) return renomeiaGrupo(gt.closest(".mcg").dataset.gid);
      if (e.target.closest(".mln[data-lid]")) { const i = el.querySelector("#mstLRot"); if (i) { i.focus(); i.select(); } }
    });
    // Espaço segurado: arrastar o fundo move o canvas. Delete apaga a linha selecionada.
    document.addEventListener("keydown", e => {
      if (!el.classList.contains("show") || vista !== "cv") return;
      const digitando = e.target.closest && e.target.closest("input,textarea,select,[contenteditable=true]");
      if (e.code === "Space" && !digitando) { espaco = true; cv.classList.add("mao"); e.preventDefault(); }
      if ((e.key === "Delete" || e.key === "Backspace") && selLinha && !digitando) { e.preventDefault(); acaoGrupoLinha("lx"); }
      if (e.key === "Escape" && (sel.size || selLinha) && !digitando && $d().hidden) { e.preventDefault(); e.stopImmediatePropagation(); limpaSel(); }
    }, true);
    document.addEventListener("keyup", e => { if (e.code === "Space") { espaco = false; cv.classList.remove("mao"); } });
    window.addEventListener("blur", () => { espaco = false; cv.classList.remove("mao"); });
    cv.addEventListener("wheel", e => {
      if (fluxo()) return;
      if (e.ctrlKey || e.metaKey) { e.preventDefault(); const r = cv.getBoundingClientRect(); zoomEm(Math.exp(-e.deltaY * .0015), e.clientX - r.left, e.clientY - r.top); return; }
      const b = e.target.closest(".mcb-b");
      if (b && b.scrollHeight > b.clientHeight + 1) return;   // rolagem dentro da caixa
      e.preventDefault(); S.cv.x -= e.shiftKey ? e.deltaY : e.deltaX; S.cv.y -= e.shiftKey ? 0 : e.deltaY; aplicaVista(); clearTimeout(zoomEm.t); zoomEm.t = setTimeout(salva, 300);
    }, { passive: false });
    // título da nota: dois cliques para renomear
    cv.addEventListener("dblclick", e => {
      const t = e.target.closest(".t-nota .mcb-t"); if (!t) return;
      const c = cxOf(t.closest(".mcb").dataset.bid); t.contentEditable = "true"; t.focus(); document.getSelection().selectAllChildren(t);
      const fim = () => { t.contentEditable = "false"; c.titulo = (t.textContent.trim() || "NOTA").slice(0, 60); t.textContent = c.titulo; salva(); t.removeEventListener("blur", fim); };
      t.addEventListener("blur", fim); t.onkeydown = ev => { if (ev.key === "Enter") { ev.preventDefault(); t.blur(); } };
    });
    matchMedia("(max-width:700px)").addEventListener("change", () => { if (el.classList.contains("show")) render(); });
  }
  function painel(titulo, corpo, acoes) {
    const d = $d();
    d.innerHTML = `<div class="gar-det-in"><span class="corner c1"></span><span class="corner c2"></span><span class="corner c3"></span><span class="corner c4"></span>
      <div class="gar-det-top"><span>${titulo}</span><button class="btn ico" data-mst-detx title="Fechar" data-nosfx>×</button></div>
      <div class="gar-det-sc">${corpo}</div>${acoes ? `<div class="gar-det-acts">${acoes}</div>` : ""}</div>`;
    d.hidden = false; sfx("abrir"); d.querySelector(".gar-det-sc").scrollTop = 0;
  }
  function fechaDet() { const d = $d(); if (d.hidden) return; d.hidden = true; sfx("fechar"); }

  // ---------- ficha de inimigo (bloco de estatísticas) ----------
  const patCls = p => "p-" + norm(p || "soldado").replace(/[^a-z]/g, "");
  function blocoInimigo(o) {
    const cel = (l, x) => `<div><small>${l}</small><b>${x}</b></div>`;
    const at = o.attrs ? `<div class="mst-attrs">${ATR.map(a => o.attrs[a] ? `<div><small>${a}</small><b>${o.attrs[a][0]}</b><em>${sinal(o.attrs[a][1])}</em></div>` : "").join("")}</div>` : "";
    const v = o.veic ? Object.entries(o.veic).map(([k, x]) => cel(k.toUpperCase(), E(x))).join("") : "";
    return `<div class="mst-bh"><div><b>${E(o.nome)}</b><small>${E([o.tipo, o.patenteTxt || o.patente, o.funcao].filter(Boolean).join(" // "))}</small></div><span class="mst-na ${patCls(o.patente)}">NA ${o.na}</span></div>
      ${o.desc ? `<p class="gar-desc">${E(o.desc)}</p>` : ""}
      <div class="gar-cells">${cel("CA", o.ca)}${cel("PV", E(o.pvTxt || o.pv))}${o.veic ? "" : cel("PVON", o.pvon == null ? "—" : o.pvon)}${o.desl ? cel("DESLOCAMENTO", E(o.desl)) : ""}${v}</div>
      ${at}
      ${(o.info || []).map(([k, x]) => `<p class="mst-info"><b>${E(k)}:</b> ${E(x)}</p>`).join("")}
      ${(o.blocos || []).map(b => `<div class="gar-sec-t">${E(b.t.toUpperCase())}</div>` + b.itens.map(i => `<div class="gar-tr"><b>${E(i.n)}</b><p>${E(i.d)}</p></div>`).join("")).join("")}
      ${o.armas && o.armas.length ? `<div class="gar-sec-t">ARMAMENTO</div>` + o.armas.map(r => `<div class="gar-wp"><b>${E(r[0])}</b><span class="gar-wp-s"><i>${E(r[1])}</i><i>${E(r[2])} DISP.</i><i>${E(String(r[3]).toUpperCase())}</i></span><p>${E(r[4])}</p></div>`).join("") : ""}`;
  }
  function abreInimigo(id) {
    const o = iniOf(id); if (!o) return;
    const meu = id.startsWith("meu-");
    painel(meu ? "INIMIGO CRIADO POR VOCÊ" : "GUIA DOS INIMIGOS", blocoInimigo(o),
      `<div class="gar-det-b mst-addq"><label>QUANTIDADE <input class="in" type="number" min="1" max="20" value="1" id="mstQtd"></label>${meu ? `<button class="btn" data-mst-meudel="${E(id)}" data-nosfx>APAGAR</button><button class="btn" data-mst-meued="${E(id)}" data-nosfx>✎ EDITAR</button>` : `<button class="btn" data-mst-modelo="${E(id)}" data-nosfx>✎ USAR COMO BASE</button>`}<button class="btn" data-mst-fixar="${E(id)}" title="Deixa a ficha aberta como uma caixa no canvas" data-nosfx>⊞ FIXAR NO CANVAS</button><button class="btn acc" data-mst-add="${E(id)}" data-nosfx>+ AO ENCONTRO</button></div>`);
  }

  // ---------- ENCONTRO ----------
  const nOps = () => { const n = num(S.grupo.n, 0); return n > 0 ? n : Math.max(1, S.enc.lista.filter(c => c.k === "op").length); };
  function dificuldade() {
    const ops = nOps(), naG = Math.max(1, num(S.grupo.na, 1));
    const soma = S.enc.lista.filter(c => c.k === "ini" && (c.pv > 0)).reduce((t, c) => t + valeDe(c.patente, num(c.na, naG), ops, naG), 0);
    const r = soma / ops;
    const nivel = r <= 0 ? ["—", "vazio"] : r < .75 ? ["FÁCIL", "facil"] : r < 1.25 ? ["PADRÃO", "padrao"] : r < 1.75 ? ["DIFÍCIL", "dificil"] : ["MORTAL", "mortal"];
    return { soma, ops, naG, r, nivel };
  }
  function addInimigo(id, qtd = 1) {
    const o = iniOf(id); if (!o) return 0;
    const iguais = S.enc.lista.filter(c => c.ref === id).length;
    for (let i = 0; i < qtd; i++) {
      const p = PAT[o.patente] || PAT.Soldado, mod = o.attrs && o.attrs.DES ? o.attrs.DES[1] : 0;
      S.enc.lista.push({ uid: uidNovo(), k: "ini", ref: id, nome: o.nome + (iguais + qtd > 1 ? " " + (iguais + i + 1) : ""), ini: null, mod, ca: o.ca, pv: o.pv, pvMax: o.pv, pvon: o.pvon, pvonMax: o.pvon,
        patente: o.patente, na: o.na, membros: o.membros || 0, pvMembro: o.pvMembro || 0, her: p.her, herUsada: 0, cond: [], nota: "" });
    }
    salva(); return qtd;
  }
  function addOperador(f) {
    let nome = "OPERADOR", pv = 10, pvMax = 10, pvon = 10, ca = 10, mod = 0, ref = "";
    if (f) {
      const d = f.data || {}, I = d.inputs || {}, R = d.resumo || {};
      ref = f.id; nome = (I["char-codename"] || I["char-name"] || "OPERADOR").toUpperCase();
      pvMax = num(I["char-hp-max"], 10); pv = I["char-hp-current"] === "" || I["char-hp-current"] == null ? pvMax : num(I["char-hp-current"], pvMax);
      pvon = num(I["char-pvon"], num(R.pvonMax, 10)); ca = num(R.ca, 10); mod = num(R.ini, 0);
    }
    S.enc.lista.push({ uid: uidNovo(), k: "op", ref, nome, ini: null, mod, ca, pv, pvMax, pvon, pvonMax: f ? num((f.data.resumo || {}).pvonMax, pvon) : pvon, cond: [], nota: "" });
    salva();
  }
  // ordem de turnos: cada combatente ocupa 1 lugar (Chefe 2, Calamidade 3: iniciativa, -10, -20)
  function ordem() {
    const L = [];
    S.enc.lista.forEach(c => { if (c.ini == null) return; (c.k === "ini" && TURNOS[c.patente] || [0]).forEach((d, i) => L.push({ c, v: c.ini + d, n: i + 1, de: (TURNOS[c.patente] || [0]).length })); });
    return L.sort((a, b) => b.v - a.v || (b.c.mod - a.c.mod) || (a.c.k === "op" ? -1 : 1));
  }
  const vivo = c => c.k === "op" || c.pv > 0;
  function passa(dir) {
    const O = ordem(); if (!O.length) { sfx("errado"); toast("ROLE A INICIATIVA PRIMEIRO", true); return; }
    let v = S.enc.vez, voltas = 0;
    do { v += dir; if (v >= O.length) { v = 0; S.enc.rodada++; } if (v < 0) { v = O.length - 1; S.enc.rodada = Math.max(1, S.enc.rodada - 1); } voltas++; } while (!vivo(O[v].c) && voltas <= O.length);
    S.enc.vez = v;
    const atual = O[v]; ultimo = `RODADA ${S.enc.rodada} // VEZ DE ${atual.c.nome}${atual.de > 1 ? ` (TURNO ${atual.n} DE ${atual.de})` : ""}${atual.c.cond.includes("perde o turno") ? " // ELE PERDE ESTE TURNO" : ""}`;
    salva(); render(); sfx("clique");
    const row = el.querySelector(`[data-uid="${atual.c.uid}"]`); if (row) row.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }
  function rolaIniciativa(todosOs) {
    const sorteio = [];
    S.enc.lista.forEach(c => { if (todosOs || c.ini == null) { if (c.k === "op" && !todosOs) return; const r = dado(20); c.ini = r + (c.mod || 0); sorteio.push(c); } });
    S.enc.vez = 0; S.enc.rodada = Math.max(1, S.enc.rodada);
    const faltam = S.enc.lista.filter(c => c.ini == null).length;
    ultimo = sorteio.length ? `INICIATIVA ROLADA PARA ${sorteio.length} // ${faltam ? `${faltam} OPERADOR(ES) SEM INICIATIVA: DIGITE O VALOR DELES` : "ORDEM PRONTA"}` : faltam ? "DIGITE A INICIATIVA DOS OPERADORES" : "TODOS JÁ TÊM INICIATIVA";
    salva(); render(); sfx("clique");
  }
  function encontro() {
    const D = dificuldade(), O = ordem(), atual = O[S.enc.vez];
    const Lord = [...S.enc.lista].sort((a, b) => (b.ini ?? -99) - (a.ini ?? -99) || (b.mod - a.mod));
    const linhas = Lord.map(c => caixaComb(c.uid) ? compacto(c, atual) : combatente(c, atual)).join("");
    return `<div class="mst-enc">
      <div class="mst-encs">${S.encs.map(e => `<button class="gar-chip${e === S.enc ? " on" : ""}" data-mst-enc="${e.id}" data-nosfx>${E(e.nome)} <em>${e.lista.length}</em></button>`).join("")}
        <button class="btn sm" data-mst-encx="novo" title="Cria outro encontro nesta tabela" data-nosfx>+ ENCONTRO</button>
        <span class="mst-sp"></span>
        <input class="in mst-enc-nome" id="mstEncNome" value="${E(S.enc.nome)}" maxlength="40" aria-label="Nome do encontro">
        ${S.encs.length > 1 ? `<button class="btn ico danger" data-mst-encx="del" title="Apagar este encontro" data-nosfx>×</button>` : ""}</div>
      <div class="mst-enc-top">
        <div class="mst-rod"><small>RODADA</small><b>${S.enc.rodada}</b></div>
        <div class="mst-turno">${atual ? `<small>VEZ DE</small><b>${E(atual.c.nome)}</b>${atual.de > 1 ? `<em>TURNO ${atual.n} DE ${atual.de}</em>` : ""}` : `<small>ORDEM</small><b>${S.enc.lista.length ? "ROLE A INICIATIVA" : "ADICIONE COMBATENTES"}</b>`}</div>
        <div class="mst-enc-acts">
          <button class="btn sm" data-mst-act="ant" data-nosfx>‹ ANTERIOR</button>
          <button class="btn sm acc" data-mst-act="prox" data-nosfx>PRÓXIMO TURNO ›</button>
          <button class="btn sm" data-mst-act="ini" title="Rola d20 + Des para quem ainda não tem iniciativa" data-nosfx>⚄ ROLAR INICIATIVA</button>
          <button class="btn sm" data-mst-act="iniTodos" title="Rola de novo para todos, operadores incluídos" data-nosfx>⚄ REROLAR TODOS</button>
        </div>
      </div>
      <div class="mst-dif d-${D.nivel[1]}">
        <span>OPERADORES <input class="in" type="number" min="1" max="12" id="mstOps" value="${E(S.grupo.n)}" placeholder="${D.ops}"></span>
        <span>NA DO GRUPO <input class="in" type="number" min="1" max="20" id="mstNA" value="${E(S.grupo.na)}"></span>
        <span class="mst-dif-v">VALOR DOS INIMIGOS <b>${(Math.round(D.soma * 100) / 100).toString().replace(".", ",")}</b> / ${D.ops} OPERADORES</span>
        <span class="mst-dif-n">${D.nivel[0]}</span>
        <i class="mst-dif-bar"><u style="width:${Math.min(100, D.r / 2 * 100)}%"></u><s style="left:25%"></s><s style="left:50%"></s><s style="left:75%"></s></i>
      </div>
      ${ultimo ? `<p class="gar-log">${E(ultimo)}</p>` : ""}
      <div class="mst-lista">${linhas || `<div class="gar-vazio"><b>NENHUM COMBATENTE</b><p>Adicione os operadores e escolha inimigos no <b>BESTIÁRIO</b> (ou crie um em <b>CRIAR INIMIGO</b>). Depois role a iniciativa e use <b>PRÓXIMO TURNO</b>.</p></div>`}</div>
      <div class="mst-enc-add">
        <button class="btn sm acc" data-mst-act="ops" data-nosfx>+ OPERADORES SALVOS</button>
        <button class="btn sm" data-mst-act="opManual" data-nosfx>+ OPERADOR (MANUAL)</button>
        <button class="btn sm" data-mst-tab="best" data-nosfx>+ INIMIGO DO BESTIÁRIO</button>
        <span class="mst-sp"></span>
        <button class="btn sm" data-mst-act="limpaIni" data-nosfx>TIRAR INIMIGOS</button>
        <button class="btn sm" data-mst-act="novo" data-nosfx>NOVO COMBATE</button>
      </div>
    </div>`;
  }
  // combatente que está aberto numa caixa do canvas: no encontro fica só uma linha curta
  function compacto(c, atual) {
    const morto = !vivo(c), vez = atual && atual.c === c, pct = c.pvMax ? Math.max(0, Math.min(100, c.pv / c.pvMax * 100)) : 0;
    return `<article class="mst-c mst-c-exp k-${c.k}${morto ? " morto" : ""}${vez ? " vez" : ""}" data-uid="${c.uid}">
      <div class="mst-c-ini"><input class="in" type="number" data-mst-f="${c.uid}|ini" value="${c.ini ?? ""}" placeholder="—" aria-label="Iniciativa"><small>${sinal(c.mod || 0)}</small></div>
      <div class="mst-c-main"><div class="mst-c-h"><b class="mst-c-n">${E(c.nome)}</b>${vez ? '<span class="mst-tag vez">▶ VEZ</span>' : ""}${morto ? '<span class="mst-tag morto">FORA DE COMBATE</span>' : ""}<span class="mst-tag">↗ NO CANVAS</span><span class="mst-sp"></span>
        <span class="mst-c-pv">PV ${c.pv}/${c.pvMax}</span><button class="btn sm" data-mst-act="ver|${c.uid}" title="Ir até a caixa" data-nosfx>VER</button><button class="btn sm" data-mst-act="rec|${c.uid}" title="Fecha a caixa e volta a ficha para o encontro" data-nosfx>↙ RECOLHER</button></div>
        <div class="mst-bar"><i style="width:${pct}%"></i></div></div>
    </article>`;
  }
  function combatente(c, atual, naCaixa) {
    const o = c.k === "ini" ? iniOf(c.ref) : null, morto = !vivo(c), vez = atual && atual.c === c;
    const pct = c.pvMax ? Math.max(0, Math.min(100, c.pv / c.pvMax * 100)) : 0;
    const extra = c.k === "ini" && TURNOS[c.patente] && c.ini != null ? `<small class="mst-x2">AGE TAMBÉM EM ${TURNOS[c.patente].slice(1).map(d => c.ini + d).join(" E ")}</small>` : "";
    const membros = c.membros && c.pvMembro ? `<span class="mst-tag">${Math.max(0, Math.ceil(c.pv / c.pvMembro))}/${c.membros} DE PÉ</span>` : "";
    const her = c.her ? `<span class="mst-her" title="Resistência Heroica: transforma um teste de resistência falho em sucesso">${Array.from({ length: c.her }, (_, i) => `<button class="gar-pip${i < c.her - c.herUsada ? " on" : ""}" data-mst-her="${c.uid}|${i}" data-nosfx></button>`).join("")}<small>R. HEROICA</small></span>` : "";
    const cond = c.cond.map(id => { const s = ESTADOS.find(x => x.id === id); return s ? `<button class="mst-cond" data-mst-semcond="${c.uid}|${id}" title="Tirar ${E(s.nome)}" style="--c:${s.cor}" data-nosfx><img src="${E(s.icon)}" alt="">${E(s.nome.toUpperCase())} ×</button>` : `<button class="mst-cond" data-mst-semcond="${c.uid}|${E(id)}" data-nosfx>${E(id)} ×</button>`; }).join("");
    return `<article class="mst-c k-${c.k}${morto ? " morto" : ""}${vez ? " vez" : ""}" data-uid="${c.uid}">
      <div class="mst-c-ini"><input class="in" type="number" data-mst-f="${c.uid}|ini" value="${c.ini ?? ""}" placeholder="—" aria-label="Iniciativa"><small>${sinal(c.mod || 0)}</small></div>
      <div class="mst-c-main">
        <div class="mst-c-h">
          <input class="in mst-nome" data-mst-f="${c.uid}|nome" value="${E(c.nome)}" aria-label="Nome">
          ${c.k === "ini" ? `<span class="mst-tag ${patCls(c.patente)}">${E((c.patente || "").toUpperCase())} // NA ${c.na}</span>` : `<span class="mst-tag op">OPERADOR</span>`}
          ${membros}${vez ? '<span class="mst-tag vez">▶ VEZ</span>' : ""}${morto ? '<span class="mst-tag morto">FORA DE COMBATE</span>' : ""}
          <span class="mst-sp"></span>
          ${o ? `<button class="btn ico" data-mst-ver="${E(c.ref)}" title="Ver ficha do inimigo" data-nosfx>☰</button>` : ""}
          ${naCaixa ? "" : `<button class="btn ico mst-c-drag" data-mst-act="exp|${c.uid}" title="Expandir: arraste para fora do encontro (ou clique) e a ficha completa abre numa caixa no canvas" data-nosfx>⇱</button>`}
          <button class="btn ico" data-mst-act="dup|${c.uid}" title="Duplicar" data-nosfx>⧉</button>
          <button class="btn ico" data-mst-act="del|${c.uid}" title="Tirar do encontro" data-nosfx>×</button>
        </div>
        ${extra}
        <div class="mst-c-st">
          <label>CA <input class="in" type="number" data-mst-f="${c.uid}|ca" value="${c.ca}"></label>
          <label class="mst-pv">PV <input class="in" type="number" data-mst-f="${c.uid}|pv" value="${c.pv}"><span>/</span><input class="in" type="number" data-mst-f="${c.uid}|pvMax" value="${c.pvMax}"></label>
          ${c.pvon != null ? `<label>PVON <input class="in" type="number" data-mst-f="${c.uid}|pvon" value="${c.pvon}"><span>/ ${c.pvonMax ?? "—"}</span></label>` : `<span class="mst-tag">SEM PVON</span>`}
          ${her}
        </div>
        <div class="mst-bar"><i style="width:${pct}%"></i></div>
        <div class="mst-c-act">
          <input class="in" type="number" min="0" inputmode="numeric" data-mst-n placeholder="valor" aria-label="Valor">
          <button class="btn sm" data-mst-act="dano|${c.uid}" data-nosfx>DANO</button>
          <button class="btn sm" data-mst-act="cura|${c.uid}" data-nosfx>CURA</button>
          ${c.pvon != null ? `<button class="btn sm" data-mst-act="sopro|${c.uid}" title="Dano de Sopro: tira PVon" data-nosfx>SOPRO</button>` : ""}
          <select class="sel mst-addcond" data-mst-cond="${c.uid}" aria-label="Adicionar estado"><option value="">+ ESTADO</option>${ESTADOS.filter(s => !c.cond.includes(s.id)).map(s => `<option value="${s.id}">${E(s.nome)}</option>`).join("")}</select>
        </div>
        ${cond ? `<div class="mst-conds">${cond}</div>` : ""}
        <input class="in mst-nota" data-mst-f="${c.uid}|nota" value="${E(c.nota)}" placeholder="anotação rápida (posição, alvo, recarga...)">
      </div>
    </article>`;
  }
  const cOf = uid => { for (const e of (S.encs || [S.enc])) { const c = e.lista.find(x => x.uid === uid); if (c) return c; } return null; };
  const encDe = c => (S.encs || [S.enc]).find(e => e.lista.includes(c)) || S.enc;
  function danoEm(c, tipo, raiz) {
    const inp = raiz.querySelector("[data-mst-n]"), n = Math.max(0, num(inp && inp.value, 0));
    if (!n) { sfx("errado"); toast("DIGITE O VALOR", true); return; }
    if (tipo === "cura") { c.pv = Math.min(c.pvMax, c.pv + n); ultimo = `${c.nome} RECUPEROU ${n} PV.`; sfx("clique"); }
    else if (tipo === "sopro") {
      c.pvon = Math.max(0, (c.pvon || 0) - n);
      if (c.pvon === 0) {
        if (c.k === "ini" && TURNOS[c.patente]) { c.pvon = Math.floor((c.pvonMax || 0) / 2); if (!c.cond.includes("perde o turno")) c.cond.push("perde o turno"); ultimo = `${c.nome} ZEROU O PVON: PERDE O PRÓXIMO TURNO E VOLTA COM METADE (${c.pvon}).`; }
        else if (c.k === "ini" && c.patente === "Bucha") { c.pv = 0; ultimo = `${c.nome} CAIU (BUCHA).`; }
        else { if (!c.cond.includes("inconsciente")) c.cond.push("inconsciente"); ultimo = `${c.nome} ZEROU O PVON E FICOU INCONSCIENTE.`; }
      } else ultimo = `${c.nome} PERDEU ${n} PVON.`;
      sfx("errado");
    } else {
      const antes = c.pv;
      c.pv = c.k === "ini" && c.patente === "Bucha" ? 0 : Math.max(0, c.pv - n);
      ultimo = c.k === "ini" && c.patente === "Bucha" ? `${c.nome} CAIU (BUCHA CAI COM QUALQUER DANO).` : `${c.nome} SOFREU ${antes - c.pv}${c.pv === 0 ? " E CAIU" : ""}.`;
      if (c.membros && c.pvMembro) { const de = Math.ceil(antes / c.pvMembro), ag = Math.ceil(c.pv / c.pvMembro); if (de !== ag) ultimo += ` ${de - ag} MEMBRO(S) CAÍRAM.`; }
      if (c.k === "ini" && antes > c.pvMax / 2 && c.pv <= c.pvMax / 2 && c.pv > 0 && TURNOS[c.patente]) ultimo += " CHEGOU À METADE DOS PV: GATILHO DE FASE.";
      sfx("errado");
    }
    salva(); render();
  }
  function escolheOperadores() {
    const L = typeof FICHAS !== "undefined" ? FICHAS.list() : [];
    if (!L.length) { sfx("errado"); toast("NENHUM OPERADOR SALVO NESTE APARELHO // USE O MANUAL", true); return; }
    const ja = new Set(S.enc.lista.filter(c => c.k === "op").map(c => c.ref));
    painel("OPERADORES SALVOS", `<p class="note">Escolha quem está na cena. CA, PV, PVon e o bônus de iniciativa vêm da ficha salva (fichas antigas podem precisar ser abertas e salvas uma vez para trazer a CA e a iniciativa).</p>
      <div class="mst-opsel">${L.map(f => `<label class="mst-opit"><input type="checkbox" class="ck" value="${E(f.id)}"${ja.has(f.id) ? " disabled" : ""}><b>${E(f.cod)}</b><small>${E([f.name, f.sub].filter(Boolean).join(" // "))}${ja.has(f.id) ? " // JÁ NO ENCONTRO" : ""}</small></label>`).join("")}</div>`,
      `<div class="gar-det-b"><button class="btn" data-mst-detx data-nosfx>CANCELAR</button><button class="btn acc" data-mst-opsok data-nosfx>+ ADICIONAR</button></div>`);
  }

  // ---------- BESTIÁRIO ----------
  function bestiario() {
    const k = norm(q).trim(), L = todos();
    const secs = ["Meus", ...new Set(INIMIGOS.map(x => x.sec))];
    const vis = L.filter(o => (!fSec || (fSec === "Meus" ? o.id.startsWith("meu-") : o.sec === fSec)) && (!fPat || o.patente === fPat) && (!k || norm(o.nome + " " + o.tipo + " " + o.funcao + " " + (o.grupo || "")).includes(k)));
    const chip = (g, v, t) => `<button class="gar-chip${(g === "s" ? fSec : fPat) === v ? " on" : ""}" data-mst-f2="${g}" data-v="${E(v)}" data-nosfx>${t}</button>`;
    return `<div class="gar-filt"><input class="in" id="mstQ" type="search" placeholder="Buscar inimigo, tipo ou função..." value="${E(q)}" autocomplete="off">
      <div class="gar-chips">${chip("s", "", "TODOS")}${secs.map(s => chip("s", s, s === "Meus" ? `MEUS <em>${S.meus.length}</em>` : s.toUpperCase())).join("")}</div>
      <div class="gar-chips">${chip("p", "", "QUALQUER PATENTE")}${Object.keys(PAT).map(p => chip("p", p, p.toUpperCase())).join("")}</div></div>
      <div class="gar-grid">${vis.sort((a, b) => a.na - b.na).map(o => `<div class="gar-card mst-card" data-mst-ver="${E(o.id)}" role="button" tabindex="0">
        <span class="mst-card-h"><b>${E(o.nome)}</b><span class="mst-na ${patCls(o.patente)}">NA ${o.na}</span></span>
        <small class="mst-card-t">${E(o.tipo)}${o.funcao ? " // " + E(o.funcao) : ""}</small>
        <span class="gar-tags"><span class="mst-tag ${patCls(o.patente)}">${E((o.patenteTxt || o.patente).toUpperCase())}</span>${o.id.startsWith("meu-") ? '<span class="gar-arm">MEU</span>' : ""}</span>
        <span class="gar-st"><i>CA <b>${o.ca}</b></i><i>PV <b>${o.pv}</b></i><i>PVON <b>${o.pvon ?? "—"}</b></i></span>
        <button class="btn sm acc mst-card-add" data-mst-add1="${E(o.id)}" title="Adicionar 1 ao encontro" data-nosfx>+ ENCONTRO</button>
      </div>`).join("") || '<div class="empty">NENHUM INIMIGO ENCONTRADO</div>'}</div>`;
  }

  // ---------- CRIAR INIMIGO ----------
  const TIPOS = ["Humanoide", "Construto", "Experimento", "Fera", "Anomalia"];
  const SUBS = ["Humano", "Replika", "Mecanizado", "Mutante", "Anima", "Sankta"];
  // traços, equipamentos, ações e reações criados pelo mestre (substituem os antigos traços de função)
  const PROP_T = [["Traços", "TRAÇO"], ["Equipamento", "EQUIPAMENTO"], ["Ações", "AÇÃO"], ["Reações", "REAÇÃO"]];
  const FAIXA_TXT = { curta: "Curta", media: "Média", longa: "Longa", extrema: "Extrema", corpo: "Corpo a corpo" };
  const armasCat = () => typeof ARMAS_CAT !== "undefined" ? ARMAS_CAT : [];
  const equipCat = () => [...(typeof EQUIP_CAT !== "undefined" ? EQUIP_CAT : []), ...(typeof BOLSO_CAT !== "undefined" ? BOLSO_CAT : [])];
  // deixa um inimigo em criação no formato novo (várias armas, itens próprios, ajustes); converte os salvos antes
  function normB(b) {
    // formato antigo (uma arma só em b.arma) ganha de qualquer padrão que tenha vindo junto
    if ("arma" in b) b.armas = b.arma ? [{ nome: b.arma, alcance: b.alcance || "", dano: b.dano || "" }] : [];
    if (!Array.isArray(b.armas)) b.armas = [];
    delete b.arma; delete b.alcance; delete b.dano;
    if (!Array.isArray(b.proprios)) b.proprios = [];
    if (Array.isArray(b.tracos) && b.tracos.length) b.tracos.forEach(n => { const it = INI_FUNCOES.flatMap(f => f.itens).find(i => i.n === n); if (it) b.proprios.push({ t: "Traços", n: it.n, d: it.d }); });
    b.tracos = [];
    b.aj = Object.assign({ ca: 0, pv: 0, pvon: 0, atk: 0 }, b.aj || {});
    return b;
  }
  function novoB(base) {
    if (base) {
      const o = iniOf(base) || base;
      const tipo = TIPOS.find(t => (o.tipo || "").startsWith(t)) || "Humanoide";
      return { id: o.id && o.id.startsWith("meu-") ? o.id : null, nome: o.id && o.id.startsWith("meu-") ? o.nome : (o.nome + " (VARIANTE)"), desc: o.desc || "", na: o.na, patente: PAT[o.patente] ? o.patente : "Soldado", tipo,
        sub: (SUBS.find(s => (o.tipo || "").includes(s)) || "Humano"), funcao: (INI_FUNCOES.find(f => (o.funcao || "").startsWith(f.nome)) || {}).nome || "Atirador", tracos: [], modelos: [],
        attrs: Object.fromEntries(ATR.map(a => [a, o.attrs && o.attrs[a] ? o.attrs[a][0] : 10])), armas: [], proprios: [], aj: { ca: 0, pv: 0, pvon: 0, atk: 0 }, desl: o.desl || "9m",
        extras: (o.blocos || []).flatMap(b => b.itens.map(i => ({ t: b.t, n: i.n, d: i.d }))), info: o.info || [], membros: o.membros || 5 };
    }
    return { id: null, nome: "", desc: "", na: Math.max(1, num(S.grupo.na, 1)), patente: "Soldado", tipo: "Humanoide", sub: "Humano", funcao: "Atirador", tracos: [], modelos: [],
      attrs: { FOR: 12, DES: 14, CON: 12, INT: 10, SAB: 10, CAR: 10 }, armas: [{ nome: "AK-74", alcance: "Média", dano: "3d8 + 3 perfurante" }], proprios: [], aj: { ca: 0, pv: 0, pvon: 0, atk: 0 }, desl: "9m", extras: [], info: [], membros: 5 };
  }
  const md = v => Math.floor((v - 10) / 2);
  // aplica as tabelas: devolve a ficha pronta no formato do bestiário
  function calcula(b) {
    normB(b);
    const vet = b.modelos.includes("Veterano"), na = Math.min(20, b.na + (vet ? 1 : 0)), L = linhaNA(na), p = PAT[b.patente] || PAT.Soldado;
    const m = Object.fromEntries(ATR.map(a => [a, md(num(b.attrs[a], 10))]));
    let ca = L.ca + p.ca + (b.modelos.includes("Blindado") ? 2 : 0) + (b.modelos.includes("Ciborgue") ? 1 : 0) + num(b.aj.ca, 0);
    let pv = b.patente === "Bucha" ? 1 : Math.round(L.pv * p.mult);
    if (b.modelos.includes("Mímico") && pv > 1) pv = Math.max(1, Math.round(pv / 4));
    if (b.patente !== "Bucha") pv = Math.max(1, pv + num(b.aj.pv, 0));
    const semPVon = b.tipo === "Construto" || (b.tipo === "Anomalia") || b.modelos.includes("Mímico");
    const pvon = b.patente === "Bucha" ? 1 : semPVon ? null : Math.max(1, 10 + m.CON + m.SAB + 2 * na + L.proef + num(b.aj.pvon, 0));
    const atk = L.atk + p.atk + num(b.aj.atk, 0), cd = L.cd + p.atk + num(b.aj.atk, 0);
    let desl = b.desl || "9m"; if (b.modelos.includes("Blindado")) { const n = num(desl, 9); desl = Math.max(1.5, n - 3) + "m"; }
    let tipo = b.tipo + (b.tipo === "Humanoide" ? ` (${b.modelos.includes("Ciborgue") ? "Mecanizado" : b.sub})` : "");
    if (b.modelos.includes("Mímico") || b.modelos.includes("Corrompido")) tipo += " e Anomalia";
    const blocos = [];
    const tr = [];
    b.modelos.forEach(n => { const mo = INI_MODELOS.find(x => x.nome === n); if (mo) tr.push({ n: `Modelo ${n}`, d: mo.itens.map(i => (i.n ? i.n + ": " : "") + i.d).join(" ") }); });
    if (b.patente === "Bucha") tr.unshift({ n: "Bucha", d: "cai com qualquer acerto que cause dano, inclusive dano de Sopro. Nunca sofre acerto crítico e não tem Reações." });
    if (b.patente === "Esquadrão") tr.unshift({ n: "Esquadrão", d: `${b.membros} membros. A cada ${Math.round(pv / b.membros)} PV perdidos, um membro cai. Efeitos de área causam o dobro do dano.` });
    if (p.her) tr.push({ n: `Resistência Heroica (${p.her} por combate)`, d: "transforma um teste de resistência falho em sucesso." });
    if (b.patente === "Chefe") tr.push({ n: "Regras de Chefe", d: "age duas vezes por rodada (na própria iniciativa e na iniciativa -10), tem um gatilho ao chegar a metade dos PV e não pode ser derrubado de uma vez por Atordoado ou Inconsciente: em vez disso, perde o próximo turno." });
    if (b.patente === "Calamidade") tr.push({ n: "Regras de Calamidade", d: "age três vezes por rodada, tem fases e ações de cenário. Os PV são divididos entre partes que podem ser destruídas separadamente." });
    b.extras.filter(x => x.t === "Traços").forEach(x => tr.push({ n: x.n, d: x.d }));
    b.proprios.filter(x => x.t === "Traços" && (x.n || x.d)).forEach(x => tr.push({ n: x.n || "Traço", d: x.d }));
    if (tr.length) blocos.push({ t: "Traços", itens: tr });
    const eq = b.proprios.filter(x => x.t === "Equipamento" && (x.n || x.d)).map(x => ({ n: x.n || "Equipamento", d: x.d }));
    if (eq.length) blocos.push({ t: "Equipamento", itens: eq });
    const acoes = [];
    b.armas.filter(a => a.nome || a.dano).forEach(a => {
      const dn = a.dano || "dano da arma", dm = b.patente === "Bucha" ? `metade de ${dn}` : b.patente === "Chefe" ? `${dn} (+1 dado)` : b.patente === "Calamidade" ? `${dn} (+2 dados)` : dn;
      acoes.push({ n: a.nome || "Arma", d: `Ataque ${/corpo/i.test(a.alcance) ? "corpo a corpo" : "à distância"} ${sinal(atk)}${a.alcance ? ", alcance " + a.alcance : ""}. Acerto: ${dm}.${b.patente === "Tenente" ? " Pode usar Rajada." : ""}` });
    });
    if (b.armas.length > 1) acoes.unshift({ n: "Troca de arma", d: `carrega ${b.armas.length} armas. Trocar de uma para outra gasta a interação com objeto do turno.` });
    b.extras.filter(x => x.t !== "Traços").forEach(x => acoes.push({ n: x.n, d: x.d, t: x.t }));
    b.proprios.filter(x => (x.t === "Ações" || x.t === "Reações") && (x.n || x.d)).forEach(x => acoes.push({ n: x.n || (x.t === "Ações" ? "Ação" : "Reação"), d: x.d, t: x.t }));
    const porT = {}; acoes.forEach(a => { const t = a.t || "Ações"; (porT[t] = porT[t] || []).push({ n: a.n, d: a.d }); });
    Object.entries(porT).forEach(([t, itens]) => blocos.push({ t, itens }));
    const pvTxt = b.patente === "Esquadrão" ? `${pv} (${Math.round(pv / b.membros)} por membro)` : String(pv);
    return { id: b.id || "meu-" + uidNovo(), nome: (b.nome || "INIMIGO SEM NOME").toUpperCase(), tipo, patente: b.patente, patenteTxt: b.patente === "Esquadrão" ? `Esquadrão (${b.membros} membros)` : b.patente,
      funcao: b.tipo === "Humanoide" ? b.funcao : "", na, sec: "Meus", grupo: "", desc: b.desc, ca, pv, pvTxt, pvon, desl, membros: b.patente === "Esquadrão" ? b.membros : undefined, pvMembro: b.patente === "Esquadrão" ? Math.round(pv / b.membros) : undefined,
      attrs: Object.fromEntries(ATR.map(a => [a, [num(b.attrs[a], 10), m[a]]])), info: [["Proef", `${sinal(L.proef)} // ataque ${sinal(atk)} // CD ${cd}`], ...b.info.filter(i => !["Proef"].includes(i[0]))], blocos, _b: JSON.parse(JSON.stringify(b)) };
  }
  function criar() {
    if (!B) B = novoB();
    normB(B);
    const o = calcula(B);
    const sel = (id, l, ops, v) => `<label class="f"><span class="lbl">${l}</span><select class="sel" data-mst-b="${id}">${ops.map(x => `<option${String(x) === String(v) ? " selected" : ""}>${E(x)}</option>`).join("")}</select></label>`;
    const inp = (id, l, v, t = "text", ex = "") => `<label class="f"><span class="lbl">${l}</span><input class="in" data-mst-b="${id}" type="${t}" value="${E(v)}" ${ex}></label>`;
    return `<div class="mst-criar">
      <div class="mst-form">
        <p class="note">Segue o "Montando um inimigo" do Guia: escolha o NA, a patente e o tipo; os números saem das tabelas de construção e de patente. Ajuste os atributos, coloque as armas, crie os traços e equipamentos dele, marque os modelos e ${LITE ? "fixe a ficha no canvas" : "salve no bestiário"}.</p>
        <div class="gar-ed-g">${inp("nome", "Nome", B.nome, "text", 'maxlength="60" placeholder="ex.: Sentinela da Ponte"')}${inp("na", "NA (1 a 20)", B.na, "number", 'min="1" max="20"')}${sel("patente", "Patente", Object.keys(PAT), B.patente)}${sel("tipo", "Tipo", TIPOS, B.tipo)}
        ${B.tipo === "Humanoide" ? sel("sub", "Subtipo", SUBS, B.sub) + sel("funcao", "Função", INI_FUNCOES.map(f => f.nome), B.funcao) : ""}${B.patente === "Esquadrão" ? inp("membros", "Membros (3 a 6)", B.membros, "number", 'min="3" max="6"') : ""}${inp("desl", "Deslocamento", B.desl, "text", 'maxlength="20"')}</div>
        <label class="f"><span class="lbl">Uma frase sobre ele</span><input class="in" data-mst-b="desc" value="${E(B.desc)}" maxlength="200" placeholder="o detalhe que deixa a cena memorável"></label>
        <div class="gar-sec-t">ATRIBUTOS <small class="note">principal em +3 (+4 ou +5 a partir do NA 9), o resto entre -1 e +2</small></div>
        <div class="mst-attr-ed">${ATR.map(a => `<label><small>${a}</small><input class="in" type="number" min="1" max="30" data-mst-ba="${a}" value="${E(B.attrs[a])}"><em>${sinal(md(num(B.attrs[a], 10)))}</em></label>`).join("")}</div>
        <div class="gar-sec-t">ARMAS <small class="note">quantas quiser; o nome puxa o dano e o alcance do Guia das Armas</small> <button class="add" data-mst-arma="add" data-nosfx>+ ARMA</button></div>
        <datalist id="mstArmasDL">${armasCat().map(a => `<option value="${E(a.name)}">${E(a.cat || "")}</option>`).join("")}</datalist>
        ${B.armas.map((a, i) => `<div class="mst-arma-row"><input class="in" list="mstArmasDL" data-mst-ar="${i}|nome" value="${E(a.nome)}" placeholder="Nome (ex.: AK-74, Faca de combate)" maxlength="60"><input class="in" data-mst-ar="${i}|alcance" value="${E(a.alcance)}" placeholder="Alcance" maxlength="30"><input class="in" data-mst-ar="${i}|dano" value="${E(a.dano)}" placeholder="Dano (ex.: 3d8 + 3 perfurante)" maxlength="60"><button class="btn ico" data-mst-arma="del|${i}" title="Tirar esta arma" data-nosfx>×</button></div>`).join("") || '<p class="note">Sem armas: ele só usa as ações que você criar abaixo.</p>'}
        <div class="gar-sec-t">TRAÇOS E EQUIPAMENTOS <small class="note">crie do zero; equipamentos podem vir do Guia dos Equipamentos</small></div>
        <div class="mst-prop-add">${PROP_T.map(([t, n]) => `<button class="btn sm" data-mst-prop="add|${t}" data-nosfx>+ ${n}</button>`).join("")}</div>
        <datalist id="mstEquipDL">${equipCat().map(x => `<option value="${E(x.name)}"></option>`).join("")}</datalist>
        ${B.proprios.map((x, i) => `<div class="mst-prop-row t-${norm(x.t).replace(/[^a-z]/g, "")}"><select class="sel" data-mst-pr="${i}|t">${PROP_T.map(([t, n]) => `<option value="${t}"${x.t === t ? " selected" : ""}>${n}</option>`).join("")}</select><input class="in" data-mst-pr="${i}|n" value="${E(x.n)}" placeholder="Nome" maxlength="80"${x.t === "Equipamento" ? ' list="mstEquipDL"' : ""}><button class="btn ico" data-mst-prop="del|${i}" title="Remover" data-nosfx>×</button><textarea class="ta" rows="2" data-mst-pr="${i}|d" placeholder="O que faz" maxlength="1500">${E(x.d)}</textarea></div>`).join("")}
        <div class="gar-sec-t">AJUSTES FINOS <small class="note">somados por cima das tabelas (use números negativos para tirar)</small></div>
        <div class="mst-aj">${[["ca", "CA"], ["pv", "PV"], ["pvon", "PVON"], ["atk", "ATAQUE E CD"]].map(([k, l]) => `<label><small>${l}</small><input class="in" type="number" data-mst-aj="${k}" value="${E(B.aj[k] || 0)}"></label>`).join("")}</div>
        <div class="gar-sec-t">MODELOS <small class="note">aplicados por cima da ficha; dá para usar mais de um, com bom senso</small></div>
        <div class="mst-mods">${INI_MODELOS.map(m => `<label class="mst-trk${B.modelos.includes(m.nome) ? " on" : ""}"><input type="checkbox" class="ck" data-mst-mod="${E(m.nome)}"${B.modelos.includes(m.nome) ? " checked" : ""}><span><b>${E(m.nome)}</b> ${E(m.desc)}</span></label>`).join("")}</div>
        ${B.extras.length ? `<div class="gar-sec-t">HABILIDADES DA BASE <small class="note">vieram do inimigo usado como base</small></div>${B.extras.map((x, i) => `<div class="gar-ed-row"><input class="in" value="${E(x.n)}" data-mst-ex="${i}|n"><textarea class="ta" rows="2" data-mst-ex="${i}|d">${E(x.d)}</textarea><button class="btn ico" data-mst-exdel="${i}" title="Remover" data-nosfx>×</button></div>`).join("")}` : ""}
      </div>
      <div class="mst-prev">
        <div class="gar-sec-t">PRÉVIA</div>
        <div class="mst-prev-in">${blocoInimigo(o)}</div>
        ${LITE ? `<div class="gar-det-b"><button class="btn" data-mst-act="bnovo" data-nosfx>LIMPAR</button>${B.id ? '<button class="btn" data-mst-act="bsalva" data-nosfx>SALVAR ALTERAÇÕES</button>' : ""}<button class="btn acc" data-mst-act="bfixa" data-nosfx>⊞ SALVAR E FIXAR NO CANVAS</button></div>`
          : `<div class="gar-det-b"><button class="btn" data-mst-act="bnovo" data-nosfx>LIMPAR</button><button class="btn" data-mst-act="bsalva" data-nosfx>${B.id ? "SALVAR ALTERAÇÕES" : "SALVAR NO BESTIÁRIO"}</button><button class="btn" data-mst-act="bfixa" data-nosfx>⊞ SALVAR E FIXAR</button><button class="btn acc" data-mst-act="bsalvaadd" data-nosfx>SALVAR E + ENCONTRO</button></div>`}
      </div>
    </div>`;
  }
  function salvaB(add) {
    if (!String(B.nome || "").trim()) { sfx("errado"); toast("DÊ UM NOME AO INIMIGO", true); return; }
    const o = calcula(B); B.id = o.id;
    const i = S.meus.findIndex(x => x.id === o.id);
    if (i >= 0) S.meus[i] = o; else S.meus.unshift(o);
    if (add === "fixa") { salva(); novaCaixa({ tipo: "ficha", ref: o.id, w: 440, h: 560 }); sfx("clique"); toast(`${o.nome} FIXADO NO CANVAS`); return; }
    if (add) addInimigo(o.id, 1);
    salva(); sfx("clique"); toast(add ? `${o.nome} SALVO E ADICIONADO AO ENCONTRO` : LITE ? `${o.nome} ATUALIZADO` : `${o.nome} SALVO EM MEUS INIMIGOS`);
    render(); if (add) abrePainel("enc");
  }

  // ---------- LOJA ----------
  function loja() {
    const A = PRECOS[lojaAba] || PRECOS[0], k = norm(lojaQ).trim();
    const esconde = new Set(["Multiplicador", "Valor base (DD)"]);
    const cols = A.cols.map((c, i) => [c, i]).filter(([c]) => c && !esconde.has(c));
    const iDisp = A.cols.indexOf("Disponibilidade"), iPreco = A.cols.indexOf("Preço de tabela (DD)"), iRev = A.cols.indexOf("Revenda (DD)");
    const disps = [...new Set(A.linhas.map(r => r[iDisp]).filter(Boolean))];
    const fmt = n => typeof n === "number" ? n.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) : E(n);
    const vis = A.linhas.filter(r => (!lojaDisp || r[iDisp] === lojaDisp) && (!k || norm(r.join(" ")).includes(k)));
    const mult = 1 + ajuste / 100;
    const pag = (PRECOS_LEIA.find(r => /Pagamento/.test(r[0])) || [])[1] || "";
    return `<div class="mst-loja">
      <div class="gar-chips mst-lojatabs">${PRECOS.map((p, i) => `<button class="gar-chip${i === lojaAba ? " on" : ""}" data-mst-loja="${i}" data-nosfx>${E(p.aba.toUpperCase())} <em>${p.linhas.length}</em></button>`).join("")}</div>
      <div class="mst-loja-f"><input class="in" id="mstLQ" type="search" placeholder="Buscar item..." value="${E(lojaQ)}" autocomplete="off">
        <div class="gar-chips">${["", ...disps].map(d => `<button class="gar-chip${lojaDisp === d ? " on" : ""}" data-mst-disp="${E(d)}" data-nosfx>${d ? E(d.toUpperCase()) : "QUALQUER DISPONIBILIDADE"}</button>`).join("")}</div>
        <label class="mst-ajuste"><span>AJUSTE DO MERCADOR <b>${sinal(ajuste)}%</b></span><input type="range" min="-50" max="200" step="10" value="${ajuste}" id="mstAj"></label></div>
      <p class="note">Preço de tabela = valor base × disponibilidade (Civil 1×, Restrito 2×, Militar 5×; Experimental não se compra). Revenda a 50%. ${pag ? `Pagamento de missão: ${E(pag)}` : ""}</p>
      <div class="mst-tab"><table><thead><tr>${cols.map(([c]) => `<th>${E(c)}</th>`).join("")}${ajuste ? "<th>COM AJUSTE</th>" : ""}</tr></thead><tbody>
      ${vis.map(r => `<tr>${cols.map(([c, i]) => `<td class="${i === iPreco ? "pr" : i === iRev ? "rv" : i === iDisp ? "dp d-" + norm(r[i]) : ""}">${fmt(r[i])}</td>`).join("")}${ajuste ? `<td class="pr aj">${typeof r[iPreco] === "number" ? fmt(Math.round(r[iPreco] * mult)) : "—"}</td>` : ""}</tr>`).join("") || `<tr><td colspan="${cols.length}">NADA ENCONTRADO</td></tr>`}
      </tbody></table></div></div>`;
  }

  // ---------- REGRAS e NOTAS ----------
  function tabela(rows) { return `<div class="mst-tab"><table><thead><tr>${rows[0].map(c => `<th>${E(c)}</th>`).join("")}</tr></thead><tbody>${rows.slice(1).map(r => `<tr>${r.map(c => `<td>${E(c)}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`; }
  function paras(L) { return L.map(t => t.startsWith("## ") ? `<h4>${E(t.slice(3))}</h4>` : `<p>${t.startsWith("• ") ? "▸ " : ""}${E(t.replace(/^• /, "")).replace(/^([^:]{2,40}):/, "<b>$1:</b>")}</p>`).join(""); }
  function regras() {
    const R = INI_REGRAS;
    return `<div class="gar-rg mst-rg">
      <section class="gar-rg-b"><h3>COMO LER UMA FICHA</h3>${paras(R.leitura)}</section>
      <section class="gar-rg-b"><h3>TIPOS</h3>${paras(R.tipos)}</section>
      <section class="gar-rg-b"><h3>PATENTES</h3>${tabela(INI_TABELAS.patentes)}${paras(R.patentes)}</section>
      <section class="gar-rg-b"><h3>TABELA DE CONSTRUÇÃO</h3>${tabela(INI_TABELAS.construcao)}${paras(R.construcao)}</section>
      <section class="gar-rg-b"><h3>DIFICULDADE DO ENCONTRO</h3>${tabela(INI_TABELAS.encontro)}<p>Um inimigo 2 NA acima do grupo vale o dobro; 2 NA abaixo, metade. A aba ENCONTRO faz essa conta sozinha.</p></section>
      <section class="gar-rg-b"><h3>FUNÇÕES</h3>${INI_FUNCOES.map(f => `<h4>${E(f.nome)} <small>${E(f.insp)}</small></h4>${f.itens.map(i => `<p><b>${E(i.n)}:</b> ${E(i.d)}</p>`).join("")}`).join("")}</section>
      <section class="gar-rg-b"><h3>MODELOS</h3>${INI_MODELOS.map(m => `<h4>${E(m.nome)}</h4><p><i>${E(m.desc)}</i></p>${m.itens.map(i => `<p><b>${E(i.n)}:</b> ${E(i.d)}</p>`).join("")}`).join("")}</section>
      <section class="gar-rg-b"><h3>MECHAS INIMIGOS</h3>${paras(R.mechas)}</section>
      <section class="gar-rg-b"><h3>VEÍCULOS INIMIGOS</h3>${paras(R.veiculos)}</section>
    </div>`;
  }
  function notas() {
    return `<div class="mst-notas"><p class="note">Anotações do mestre: ganchos, nomes de NPCs, o que cada jogador está devendo. Ficam salvas só neste aparelho.</p><textarea class="ta" id="mstNotas" rows="18" placeholder="Sessão 12: o grupo deve 4.000 DD ao Ferrugem...">${E(S.notas)}</textarea></div>`;
  }

  // ---------- eventos ----------
  function clique(e) {
    const t = e.target;
    if (t.closest("[data-mst-x]")) return vista === "cv" ? vaiHome() : fechar();
    if (!t.closest(".mst-addw")) { const m = el.querySelector("#mstAddM"); if (m && !m.hidden) m.hidden = true; }
    if (t.closest(".mcb .gar-mv") && window.GARAGEM && GARAGEM.clique(t)) return;
    const tbb = t.closest("[data-tb]"); if (tbb) return acaoTabela(tbb.dataset.tb);
    const tba = t.closest("[data-tb-abrir]"); if (tba) return abreTabela(tba.dataset.tbAbrir);
    const ec = t.closest("[data-mst-enc]"); if (ec) { const e = S.encs.find(x => x.id === ec.dataset.mstEnc); if (e && e !== S.enc) { S.enc = e; ultimo = ""; salva(); render(); sfx("clique"); } return; }
    const ex = t.closest("[data-mst-encx]"); if (ex) return acaoEnc(ex.dataset.mstEncx);
    const ix = t.closest("[data-mst-it]"); if (ix) return acaoItem(ix.dataset.mstIt);
    const ii = t.closest("[data-mst-iimg]"); if (ii) { const c = cxOf(ii.dataset.mstIimg); if (c) infoItem(c); return; }
    const ve = t.closest("[data-mst-veic]"); if (ve) return acaoVeiculo(ve.dataset.mstVeic);
    const fo = t.closest("[data-mst-fop]"); if (fo) return acaoFicha(fo.dataset.mstFop);
    const cvb = t.closest("[data-cv]"); if (cvb) return acaoCanvas(cvb.dataset.cv);
    const tb = t.closest("[data-mst-tab]"); if (tb) { if (!$d().hidden) $d().hidden = true; abrePainel(tb.dataset.mstTab); return; }
    const fx = t.closest("[data-mst-fixar]"); if (fx) { $d().hidden = true; novaCaixa({ tipo: "ficha", ref: fx.dataset.mstFixar, w: 440, h: 560 }); sfx("clique"); return; }
    if (t.closest("[data-mst-detx]") || t === $d()) return fechaDet();
    const f2 = t.closest("[data-mst-f2]"); if (f2) { if (f2.dataset.mstF2 === "s") fSec = f2.dataset.v; else fPat = f2.dataset.v; render(); sfx("clique"); return; }
    const a1 = t.closest("[data-mst-add1]"); if (a1) { e.stopPropagation(); addInimigo(a1.dataset.mstAdd1, 1); toast(`${iniOf(a1.dataset.mstAdd1).nome} ENTROU NO ENCONTRO`); sfx("clique"); render(); return; }
    const ad = t.closest("[data-mst-add]"); if (ad) { const n = Math.max(1, Math.min(20, num(el.querySelector("#mstQtd").value, 1))); addInimigo(ad.dataset.mstAdd, n); $d().hidden = true; toast(`${n}× ${iniOf(ad.dataset.mstAdd).nome} NO ENCONTRO`); sfx("clique"); render(); return; }
    const mo = t.closest("[data-mst-modelo]"); if (mo) { B = novoB(mo.dataset.mstModelo); $d().hidden = true; abrePainel("criar"); return; }
    const me = t.closest("[data-mst-meued]"); if (me) { const o = iniOf(me.dataset.mstMeued); B = o._b ? Object.assign(novoB(), JSON.parse(JSON.stringify(o._b)), { id: o.id }) : novoB(o.id); $d().hidden = true; abrePainel("criar"); return; }
    const mdl = t.closest("[data-mst-meudel]"); if (mdl) { const id = mdl.dataset.mstMeudel; return ask("Apagar este inimigo de MEUS INIMIGOS? Quem já está no encontro continua lá.", { top: "MODO MESTRE", yes: "APAGAR", no: "MANTER" }).then(ok => { if (!ok) return; S.meus = S.meus.filter(x => x.id !== id); salva(); $d().hidden = true; render(); }); }
    if (t.closest("[data-mst-opsok]")) { const ids = [...el.querySelectorAll(".mst-opsel input:checked")].map(i => i.value); ids.forEach(id => { const d = FICHAS.get(id); if (d) addOperador({ id, data: d }); }); $d().hidden = true; if (ids.length) toast(`${ids.length} OPERADOR(ES) NO ENCONTRO`); render(); sfx("clique"); return; }
    const vr = t.closest("[data-mst-ver]"); if (vr && !t.closest("button:not([data-mst-ver])")) return abreInimigo(vr.dataset.mstVer);
    const lj = t.closest("[data-mst-loja]"); if (lj) { lojaAba = +lj.dataset.mstLoja; lojaDisp = ""; render(); sfx("clique"); return; }
    const dp = t.closest("[data-mst-disp]"); if (dp) { lojaDisp = dp.dataset.mstDisp; render(); sfx("clique"); return; }
    const hr = t.closest("[data-mst-her]"); if (hr) { const [u, i] = hr.dataset.mstHer.split("|"), c = cOf(u); const disp = c.her - c.herUsada; c.herUsada = +i < disp ? c.her - +i : c.her - (+i + 1); salva(); render(); sfx("clique"); return; }
    const sc = t.closest("[data-mst-semcond]"); if (sc) { const [u, id] = sc.dataset.mstSemcond.split("|"), c = cOf(u); c.cond = c.cond.filter(x => x !== id); salva(); render(); sfx("fechar"); return; }
    const ma = t.closest("[data-mst-arma]"); if (ma && B) { const [k, i] = ma.dataset.mstArma.split("|"); if (k === "add") B.armas.push({ nome: "", alcance: "", dano: "" }); else B.armas.splice(+i, 1); render(); if (k === "add") { const n = el.querySelector(`[data-mst-ar="${B.armas.length - 1}|nome"]`); if (n) n.focus(); } sfx(k === "add" ? "clique" : "fechar"); return; }
    const mp = t.closest("[data-mst-prop]"); if (mp && B) { const [k, v] = mp.dataset.mstProp.split("|"); if (k === "add") B.proprios.push({ t: v, n: "", d: "" }); else B.proprios.splice(+v, 1); render(); if (k === "add") { const n = el.querySelector(`[data-mst-pr="${B.proprios.length - 1}|n"]`); if (n) n.focus(); } sfx(k === "add" ? "clique" : "fechar"); return; }
    const ed = t.closest("[data-mst-exdel]"); if (ed) { B.extras.splice(+ed.dataset.mstExdel, 1); render(); return; }
    const ac = t.closest("[data-mst-act]"); if (ac) return acao(ac.dataset.mstAct, ac);
  }
  function acao(s, btn) {
    const [cmd, uid] = s.split("|");
    if (cmd === "prox") return passa(1);
    if (cmd === "ant") return passa(-1);
    if (cmd === "ini") return rolaIniciativa(false);
    if (cmd === "iniTodos") return rolaIniciativa(true);
    if (cmd === "ops") return escolheOperadores();
    if (cmd === "opManual") { addOperador(null); render(); sfx("clique"); return; }
    if (cmd === "limpaIni") return ask("Tirar todos os inimigos do encontro? Os operadores ficam.", { top: "ENCONTRO", yes: "TIRAR", no: "CANCELAR" }).then(ok => { if (!ok) return; S.enc.lista = S.enc.lista.filter(c => c.k === "op"); S.enc.vez = 0; ultimo = ""; salva(); render(); });
    if (cmd === "novo") return ask("Começar um combate novo? A rodada volta para 1, as iniciativas e os estados são apagados e os inimigos saem. Os operadores ficam, com os PV atuais.", { top: "ENCONTRO", yes: "NOVO COMBATE", no: "CANCELAR" }).then(ok => { if (!ok) return; S.enc.lista = S.enc.lista.filter(c => c.k === "op").map(c => Object.assign(c, { ini: null, cond: [] })); S.enc.rodada = 1; S.enc.vez = 0; ultimo = "NOVO COMBATE"; salva(); render(); });
    if (cmd === "bnovo") { B = novoB(); render(); return; }
    if (cmd === "bsalva") return salvaB(false);
    if (cmd === "bsalvaadd") return salvaB(true);
    if (cmd === "bfixa") return salvaB("fixa");
    const c = cOf(uid); if (!c) return;
    if (["dano", "cura", "sopro"].includes(cmd)) return danoEm(c, cmd, btn.closest(".mst-c"));
    const en = encDe(c);
    if (cmd === "del") { en.lista = en.lista.filter(x => x !== c); if (en === S.enc) S.enc.vez = Math.min(S.enc.vez, Math.max(0, ordem().length - 1)); salva(); render(); sfx("fechar"); return; }
    if (cmd === "dup") { const n = JSON.parse(JSON.stringify(c)); n.uid = uidNovo(); n.ini = null; n.nome = c.nome.replace(/\s\d+$/, "") + " " + (en.lista.filter(x => x.ref === c.ref && c.ref).length + 1); en.lista.push(n); salva(); render(); sfx("clique"); return; }
    if (cmd === "exp") { if (Date.now() - arrastouExp < 500) return; return expande(c); }
    if (cmd === "rec") return recolhe(c.uid);
    if (cmd === "ver") { const b = caixaComb(c.uid); if (b) { b.min = 0; render(); foca(b); } return; }
  }
  function digita(e) {
    const t = e.target;
    if (t.closest(".mcb .gar-mv") && window.GARAGEM && GARAGEM.digita(e)) return;
    if (t.dataset.tbf && TBED) { TBED[t.dataset.tbf] = t.value; return; }
    if (IED && (t.dataset.itf || t.dataset.itk) && digitaItem(t, e)) return;
    if (t.dataset.mstF) {
      const [u, k] = t.dataset.mstF.split("|"), c = cOf(u); if (!c) return;
      if (k === "nome" || k === "nota") c[k] = t.value.slice(0, 120);
      else { const v = t.value === "" ? null : num(t.value, 0); c[k] = k === "ini" ? v : (v ?? 0); }
      salva();
      if (e.type === "change" && k !== "nome" && k !== "nota") render();
      return;
    }
    if (t.dataset.mstCond && e.type === "change" && t.value) { const c = cOf(t.dataset.mstCond); if (!c.cond.includes(t.value)) c.cond.push(t.value); salva(); render(); sfx("clique"); return; }
    if (t.id === "mstOps" || t.id === "mstNA") { if (t.id === "mstOps") S.grupo.n = t.value; else S.grupo.na = t.value; salva(); if (e.type === "change") render(); return; }
    if (t.id === "mstQ" && e.type === "input") { q = t.value; const p = t.selectionStart; render(); const n = el.querySelector("#mstQ"); n.focus(); try { n.setSelectionRange(p, p); } catch (_) {} return; }
    if (t.id === "mstLQ" && e.type === "input") { lojaQ = t.value; const p = t.selectionStart; render(); const n = el.querySelector("#mstLQ"); n.focus(); try { n.setSelectionRange(p, p); } catch (_) {} return; }
    if (t.id === "mstAj") { ajuste = num(t.value, 0); if (e.type === "change") render(); else { const b = t.parentElement.querySelector("b"); if (b) b.textContent = sinal(ajuste) + "%"; } return; }
    if (t.id === "mstNotas") { S.notas = t.value; salva(); return; }
    if (t.id === "mstEncNome") { S.enc.nome = (t.value.trim() || "ENCONTRO").slice(0, 40); salvaLogo(); if (e.type === "change") render(); return; }
    if (t.id === "mstLRot") { const l = linhas().find(x => x.id === selLinha); if (l) { l.rot = t.value.slice(0, 40); desenhaLinhas(); salvaLogo(); } return; }
    if (t.dataset.cvNota) { const c = cxOf(t.dataset.cvNota); if (c) { c.txt = t.value; clearTimeout(digita.t); digita.t = setTimeout(salva, 300); } return; }
    // criador
    if (t.dataset.mstB) { const k = t.dataset.mstB; B[k] = ["na", "membros"].includes(k) ? Math.max(1, Math.min(k === "na" ? 20 : 6, num(t.value, 1))) : t.value; 
      // só os seletores mudam a estrutura do formulário; o resto atualiza apenas a prévia (sem perder o foco)
      if (["patente", "tipo", "sub", "funcao"].includes(k) && e.type === "change") atualizaCriar(); else atualizaPrev(); return; }
    if (t.dataset.mstBa) { B.attrs[t.dataset.mstBa] = num(t.value, 10); const m = t.parentElement.querySelector("em"); if (m) m.textContent = sinal(md(num(t.value, 10))); atualizaPrev(); return; }
    if (t.dataset.mstAr) {
      const [i, k] = t.dataset.mstAr.split("|"), a = B.armas[+i]; if (!a) return; a[k] = t.value;
      // nome do Guia das Armas: completa dano e alcance que estiverem vazios
      if (k === "nome" && e.type === "change") { const c = armasCat().find(x => norm(x.name) === norm(t.value)); if (c) { if (!a.dano) a.dano = [c.damage, c.dmgTipo].filter(Boolean).join(" "); if (!a.alcance) a.alcance = FAIXA_TXT[c.faixa] || c.range || ""; atualizaCriar(); return; } }
      atualizaPrev(); return;
    }
    if (t.dataset.mstPr) {
      const [i, k] = t.dataset.mstPr.split("|"), x = B.proprios[+i]; if (!x) return; x[k] = t.value;
      if (k === "t" && e.type === "change") { atualizaCriar(); return; }
      if (k === "n" && e.type === "change" && x.t === "Equipamento" && !x.d) { const c = equipCat().find(q => norm(q.name) === norm(t.value)); if (c) { x.d = c.desc || ""; atualizaCriar(); return; } }
      atualizaPrev(); return;
    }
    if (t.dataset.mstAj) { B.aj[t.dataset.mstAj] = num(t.value, 0); atualizaPrev(); return; }
    if (t.dataset.mstMod != null && e.type === "change") { const n = t.dataset.mstMod; B.modelos = t.checked ? [...B.modelos, n] : B.modelos.filter(x => x !== n); t.closest(".mst-trk").classList.toggle("on", t.checked); atualizaPrev(); return; }
    if (t.dataset.mstEx) { const [i, k] = t.dataset.mstEx.split("|"); B.extras[+i][k] = t.value; atualizaPrev(); return; }
  }
  // no criador, redesenha mantendo o foco
  function atualizaCriar() { const a = document.activeElement, D = (a && a.dataset) || {}, sel = D.mstB ? `[data-mst-b="${D.mstB}"]` : D.mstBa ? `[data-mst-ba="${D.mstBa}"]` : D.mstAr ? `[data-mst-ar="${D.mstAr}"]` : D.mstPr ? `[data-mst-pr="${D.mstPr}"]` : D.mstAj ? `[data-mst-aj="${D.mstAj}"]` : null; render(); if (sel) { const n = el.querySelector(sel); if (n) n.focus(); } }
  function atualizaPrev() { const p = el.querySelector(".mst-prev-in"); if (p) p.innerHTML = blocoInimigo(calcula(B)); }

  // ===================== EXPANDIR COMBATENTES / VÁRIOS ENCONTROS =====================
  let arrastouExp = 0;
  const caixaComb = uid => S.cv && S.cv.caixas.find(b => b.tipo === "comb" && b.uid === uid);
  function combCorpo(b) {
    const c = cOf(b.uid); if (!c) return '<p class="note">Saiu do encontro.</p>';
    const en = encDe(c), atual = en === S.enc ? ordem()[S.enc.vez] : null;
    let ficha = "";
    if (c.k === "ini") { const o = iniOf(c.ref); ficha = o ? blocoInimigo(o) : ""; }
    else if (c.ref && temFichas() && FICHAS.has(c.ref)) ficha = opCorpo({ ref: c.ref, id: "", semEnc: true });
    return combatente(c, atual, true) + (ficha ? `<div class="mst-comb-f"><div class="gar-sec-t">FICHA COMPLETA</div>${ficha}</div>` : "")
      + `<div class="gar-det-b"><button class="btn sm" data-mst-act="rec|${c.uid}" data-nosfx>↙ RECOLHER AO ENCONTRO</button></div>`;
  }
  function expande(c, pos) {
    if (caixaComb(c.uid)) { const b = caixaComb(c.uid); b.min = 0; render(); foca(b); return; }
    const o = { tipo: "comb", uid: c.uid, w: 520, h: 640 };
    if (pos) Object.assign(o, { x: Math.round(pos[0] - 60), y: Math.round(pos[1] - 16) });
    if (pos) { const b = Object.assign({ id: "c-" + uidNovo(), min: 0 }, o); S.cv.caixas.push(b); salva(); render(); foca(b); }
    else novaCaixa(o);
    sfx("clique");
  }
  function recolhe(uid) {
    const b = caixaComb(uid); if (!b) return;
    S.cv.caixas = S.cv.caixas.filter(x => x !== b); salva(); render(); sfx("fechar");
  }
  // caixa solta no Encontro: ficha de operador / inimigo entra no encontro; combatente expandido volta
  function soltaNoEncontro(b) {
    if (b.tipo === "comb") { recolhe(b.uid); toast("VOLTOU PARA O ENCONTRO"); return true; }
    if (b.tipo === "op") { const d = opDados(b); if (!d) return false; addOperador({ id: b.ref || "", data: d }); }
    else if (b.tipo === "ficha") { if (!iniOf(b.ref) || !addInimigo(b.ref, 1)) return false; }
    else return false;
    S.cv.caixas = S.cv.caixas.filter(x => x !== b); salva(); render(); sfx("clique");
    toast(`ENTROU EM ${S.enc.nome} // USE ⇱ PARA EXPANDIR DE NOVO`); return true;
  }
  function acaoEnc(k) {
    if (k === "novo") { const e = novoEnc(S.encs.length + 1); S.encs.push(e); S.enc = e; ultimo = ""; salva(); render(); sfx("clique"); const n = el.querySelector("#mstEncNome"); if (n) { n.focus(); n.select(); } return; }
    if (k === "del") {
      if (S.encs.length < 2) return;
      const e = S.enc;
      return ask(`Apagar o encontro ${e.nome}? Os ${e.lista.length} combatentes dele somem (as fichas salvas não).`, { top: "ENCONTRO", yes: "APAGAR", no: "MANTER" }).then(ok => {
        if (!ok) return; const uids = new Set(e.lista.map(c => c.uid)); S.encs = S.encs.filter(x => x !== e); S.enc = S.encs[0];
        S.cv.caixas = S.cv.caixas.filter(b => !(b.tipo === "comb" && uids.has(b.uid))); ultimo = ""; salva(); render(); sfx("fechar");
      });
    }
  }

  // ===================== TABELAS DO MESTRE =====================
  let vista = "home", TBED = null;
  function cabecalho() {
    el.querySelector(".gar-back").textContent = vista === "cv" ? "‹ TABELAS" : "‹ MENU";
    el.querySelector("#mstSub").textContent = vista === "cv" ? (LITE ? "141 // TABELA // MODO LITE" : "141 // TABELA DO MESTRE") : (LITE ? "141 // VERSÃO DOS JOGADORES" : "141 // DOCUMENTO DO MESTRE");
    el.querySelector("#mstTit").textContent = vista === "cv" && T ? T.nome : LITE ? "MODO LITE" : "MODO MESTRE";
    el.classList.toggle("mst-lite", LITE);
    el.querySelector("#mstHome").hidden = vista !== "home";
    el.querySelector("#mstTool").hidden = el.querySelector("#mstCv").hidden = vista !== "cv";
  }
  const dataCurta = ms => { try { return new Date(ms).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "2-digit", hour: "2-digit", minute: "2-digit" }); } catch (e) { return ""; } };
  function home() {
    const L = [...RAIZ.tabelas].sort((a, b) => (b.mod || 0) - (a.mod || 0));
    const nCx = t => ((t.cv && t.cv.caixas) || []).filter(c => !c.fechado).length, nEnc = t => (t.encs || (t.enc ? [t.enc] : [])).reduce((n, e) => n + ((e && e.lista) || []).length, 0);
    const txt = LITE ? "Versão para os jogadores: cada tabela é um canvas próprio para notas, fichas, veículos, itens e inimigos criados por vocês. Loja, bestiário e encontro ficam só com o mestre. Estas tabelas são separadas das do mestre."
      : "Cada tabela é um canvas próprio, com encontro, notas e caixas separados. Os inimigos que você cria no bestiário valem para todas.";
    el.querySelector("#mstHome").innerHTML = `<div class="mst-home-h"><div><b>${LITE ? "TABELAS // MODO LITE" : "TABELAS DO MESTRE"}</b><p>${txt}</p></div><div class="gar-det-b"><button class="btn" data-tb="trocar" title="Esquece a senha desta sessão e pede de novo" data-nosfx>⇄ TROCAR ACESSO</button><button class="btn acc" data-tb="nova" data-nosfx>+ NOVA TABELA</button></div></div>
      <div class="mst-tbs">${L.map(t => `<article class="mst-tb${t.id === RAIZ.atual ? " ult" : ""}" data-tb-abrir="${t.id}" tabindex="0">
        <div class="mst-tb-img">${t.img ? `<img src="${E(t.img)}" alt="">` : `<span aria-hidden="true">Æ</span>`}${t.id === RAIZ.atual ? '<i class="mst-tb-tag">ÚLTIMA ABERTA</i>' : ""}</div>
        <div class="mst-tb-i"><b>${E(t.nome)}</b>${t.desc ? `<p>${E(t.desc)}</p>` : ""}<small>${nCx(t)} CAIXA${nCx(t) === 1 ? "" : "S"}${nEnc(t) ? ` // ${nEnc(t)} EM ${(t.encs || [1]).length > 1 ? (t.encs.length + " ENCONTROS") : "ENCONTRO"}` : ""} // ${E(dataCurta(t.mod))}</small></div>
        <div class="mst-tb-a"><button class="btn ico" data-tb="edit|${t.id}" title="Editar nome, imagem e descrição" data-nosfx>✎</button><button class="btn ico danger" data-tb="del|${t.id}" title="Excluir a tabela" data-nosfx>×</button></div>
      </article>`).join("")}
      <button class="mst-tb mst-tb-nova" data-tb="nova" data-nosfx><span>+</span><b>NOVA TABELA</b><small>NOME, IMAGEM E UMA DESCRIÇÃO CURTA</small></button></div>`;
  }
  function vaiHome() {
    if (vista === "cv") salva();
    vista = "home"; $d().hidden = true; cabecalho(); home(); sfx("clique");
  }
  function abreTabela(id) {
    const t = tbOf(id); if (!t) return;
    carregaTabela(t); salva();
    vista = "cv"; $d().hidden = true; cabecalho();
    el.querySelectorAll("#mstWorld .mcb").forEach(n => n.remove()); sel.clear(); selLinha = null;
    render(); sfx("abrir");
    if (!S.cv.visto) { S.cv.visto = 1; requestAnimationFrame(() => { enquadra(); if (S.cv.z < .85) { S.cv.z = .85; S.cv.x = 20 - 24 * .85; S.cv.y = 20 - 24 * .85; aplicaVista(); salva(); } }); }
    else aplicaVista();
  }
  function formTabela() {
    const t = TBED;
    painel(t.id ? "✎ EDITAR TABELA" : LITE ? "+ NOVA TABELA" : "+ NOVA TABELA DO MESTRE", `
      <label class="f"><span class="lbl">Nome da tabela</span><input class="in" data-tbf="nome" value="${E(t.nome)}" maxlength="40" placeholder="ex.: Operação Ponte Quebrada"></label>
      <label class="f"><span class="lbl">Descrição curta</span><textarea class="ta" data-tbf="desc" rows="2" maxlength="140" placeholder="ex.: Arco 2, sessões 5 a 8. Grupo de 4, NA 5.">${E(t.desc)}</textarea></label>
      <div class="f"><span class="lbl">Imagem (capa da tabela)</span><div class="mst-tb-ed"><div class="mst-tb-img">${t.img ? `<img src="${E(t.img)}" alt="">` : '<span aria-hidden="true">Æ</span>'}</div><div class="gar-det-b"><button class="btn sm" data-tb="img" data-nosfx>${t.img ? "TROCAR IMAGEM" : "ESCOLHER IMAGEM"}</button>${t.img ? '<button class="btn sm" data-tb="semimg" data-nosfx>TIRAR</button>' : ""}</div></div></div>`,
      `<div class="gar-det-b"><button class="btn" data-mst-detx data-nosfx>CANCELAR</button><button class="btn acc" data-tb="salvar" data-nosfx>${t.id ? "SALVAR" : "CRIAR E ABRIR"}</button></div>`);
    if (!matchMedia("(pointer:coarse)").matches) setTimeout(() => { const n = el.querySelector('[data-tbf="nome"]'); if (n) n.focus(); }, 40);
  }
  function acaoTabela(cmd) {
    const [k, id] = cmd.split("|");
    if (k === "nova") { TBED = { nome: "", desc: "", img: "" }; return formTabela(); }
    if (k === "trocar") { fechar(); if (window.MESTRE && MESTRE.trocar) setTimeout(() => MESTRE.trocar(), 60); return; }
    if (k === "edit") { const t = tbOf(id); if (!t) return; TBED = { id, nome: t.nome, desc: t.desc || "", img: t.img || "" }; return formTabela(); }
    if (k === "img") return pedeImg(800, d => { if (TBED) { TBED.img = d; formTabela(); } });
    if (k === "semimg") { if (TBED) { TBED.img = ""; formTabela(); } sfx("fechar"); return; }
    if (k === "salvar" && TBED) {
      const nome = String(TBED.nome || "").trim();
      if (!nome) { sfx("errado"); toast("DÊ UM NOME À TABELA", true); const n = el.querySelector('[data-tbf="nome"]'); if (n) n.focus(); return; }
      if (TBED.id) { const t = tbOf(TBED.id); Object.assign(t, { nome: nome.slice(0, 40), desc: String(TBED.desc || "").slice(0, 140), img: TBED.img || "" }); t.mod = Date.now(); TBED = null; salva(); $d().hidden = true; if (vista === "cv") cabecalho(); else home(); sfx("clique"); return; }
      const t = { id: "t" + uidNovo(), nome: nome.slice(0, 40), desc: String(TBED.desc || "").slice(0, 140), img: TBED.img || "", criada: Date.now(), mod: Date.now(), encs: [novoEnc(1)], grupo: { n: "", na: 1 }, notas: "", cv: cvPadrao() };
      RAIZ.tabelas.push(t); TBED = null; salva(); toast(`TABELA ${t.nome.toUpperCase()} CRIADA`); return abreTabela(t.id);
    }
    if (k === "del") {
      const t = tbOf(id); if (!t) return;
      return ask(`Excluir a tabela ${t.nome}? O canvas, o encontro, as notas e as caixas dela somem. Não dá para desfazer.`, { top: "MODO MESTRE", yes: "EXCLUIR", no: "MANTER" }).then(ok => {
        if (!ok) return; RAIZ.tabelas = RAIZ.tabelas.filter(x => x !== t); if (T === t) { T = null; RAIZ.atual = null; } salva(); home(); sfx("fechar"); toast("TABELA EXCLUÍDA");
      });
    }
  }

  // ---------- imagens e arquivos ----------
  let imgCb = null, imgLado = 640, arqCb = null;
  function pedeImg(lado, cb) { imgCb = cb; imgLado = lado; const i = el.querySelector("#mstImg"); i.value = ""; i.click(); }
  async function recebeImg(f) {
    try { const red = window.GARAGEM && GARAGEM.reduzImagem; if (!red) throw new Error("ler"); const d = await red(f, imgLado); const cb = imgCb; imgCb = null; if (cb) cb(d); sfx("clique"); }
    catch (e) { sfx("errado"); toast(e.message === "grande" ? "IMAGEM GRANDE DEMAIS (MÁX. 15MB)" : "NÃO FOI POSSÍVEL USAR ESSA IMAGEM", true); }
  }
  function pedeArq(cb) { arqCb = cb; el.querySelector("#mstArq").click(); }
  const lerArq = f => new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => erro(r.error); r.readAsText(f); });
  const proporcao = src => new Promise(ok => { const im = new Image(); im.onload = () => ok(im.naturalHeight / Math.max(1, im.naturalWidth)); im.onerror = () => ok(1); im.src = src; });

  // ===================== FICHAS DE OPERADOR NO CANVAS =====================
  // ref: ficha salva neste aparelho (sempre mostra a versão mais nova); data: ficha que veio de um arquivo
  const temFichas = () => typeof FICHAS !== "undefined" && FICHAS.list;
  function opDados(c) { if (c.data) return c.data; return temFichas() && FICHAS.has(c.ref) ? FICHAS.get(c.ref) : null; }
  function opCorpo(c) {
    const d = opDados(c);
    if (!d) return '<p class="note">Esta ficha foi apagada do aparelho.</p>';
    const I = d.inputs || {}, Sl = d.selects || {}, K = d.checkboxes || {}, Rs = d.resumo || {}, DY = d.dynamic || {}, sm = FICHAS.summary(d);
    const lvl = Math.max(1, Math.min(20, num(I["char-level"], 1))), prof = Math.floor((lvl - 1) / 4) + 2;
    const keys = typeof ATTR_KEYS !== "undefined" ? ATTR_KEYS : ["FOR", "DEX", "CON", "INT", "SAB", "CHA"];
    const ab = k => (typeof ABBR !== "undefined" && ABBR[k]) || k;
    const mods = {}; keys.forEach(k => { mods[k] = md(num(I["score-" + k.toLowerCase()], 10)); });
    const pvM = num(I["char-hp-max"], 0), pv = I["char-hp-current"] === "" || I["char-hp-current"] == null ? pvM : num(I["char-hp-current"], 0), tmp = num(I["char-hp-temp"], 0);
    const pct = pvM ? Math.max(0, Math.min(100, pv / pvM * 100)) : 0;
    const cel = (l, v) => `<div><small>${l}</small><b>${E(v)}</b></div>`;
    const pericias = typeof SKILLS !== "undefined" ? Object.keys(SKILLS).filter(s => K[skillId(s)]).sort((a, b) => a.localeCompare(b, "pt")).map(s => `<span>${E(s)} <b>${sinal(mods[SKILLS[s]] + prof)}</b></span>`).join("") : "";
    const salv = keys.filter(k => K["prof-save-" + k.toLowerCase()]).map(k => `<span>${ab(k)} <b>${sinal(mods[k] + prof)}</b></span>`).join("");
    const lista = (l, f) => (DY[l] || []).map(f).filter(Boolean);
    const armas = lista("weapons", w => w.name ? `<li><b>${E(w.name)}</b>${w.damage ? ` <span>${E(w.damage)}${w.dmgTipo ? " " + E(w.dmgTipo) : ""}</span>` : ""}</li>` : "");
    const nomes = l => lista(l, x => x.name ? E(x.name) : "").join(" // ");
    const est = (d.estados || []).map(id => { const s = typeof ESTADOS !== "undefined" && ESTADOS.find(x => x.id === id); return s ? s.nome : id; });
    const classe = [Sl["char-class"], Sl["char-specialization"]].filter(Boolean).join(" // "), raca = [Sl["char-race"], Sl["char-subtype"], Sl["char-anima"]].filter(Boolean).join(" // ");
    const sec = (t, x) => x ? `<div class="mst-op-s"><h5>${t}</h5>${x}</div>` : "";
    return `<div class="mst-op">
      <div class="mst-op-h">${d.portraitSrc ? `<img class="mst-op-ft" src="${E(d.portraitSrc)}" alt="">` : '<span class="mst-op-ft">◆</span>'}
        <div><b>${E(sm.cod)}</b>${sm.name ? `<small>${E(sm.name)}</small>` : ""}<small>NÍVEL ${lvl}${classe ? " // " + E(classe) : ""}</small>${raca ? `<small>${E(raca)}</small>` : ""}</div>
        <span class="mst-tag ${c.data ? "" : "op"}">${c.data ? "DE ARQUIVO" : "SALVA"}</span></div>
      <div class="mst-op-pv"><span>PV <b>${pv}</b> / ${pvM}${tmp ? ` <em>+${tmp} TEMP</em>` : ""}</span><div class="mst-bar"><i style="width:${pct}%"></i></div></div>
      <div class="gar-cells mst-op-c">${cel("CA", Rs.ca || "--")}${cel("INICIATIVA", Rs.ini || "--")}${cel("PVON", `${I["char-pvon"] ?? "--"} / ${Rs.pvonMax || "--"}`)}${cel("DESLOC.", I["char-speed"] || "--")}${cel("PROEF", sinal(prof))}</div>
      <div class="mst-attrs">${keys.map(k => `<div><small>${ab(k)}</small><b>${num(I["score-" + k.toLowerCase()], 10)}</b><em>${sinal(mods[k])}</em></div>`).join("")}</div>
      ${est.length ? `<p class="mst-op-est">ESTADOS: ${E(est.join(", ").toUpperCase())}</p>` : ""}
      ${sec("RESISTÊNCIAS", salv ? `<div class="mst-op-tags">${salv}</div>` : "")}
      ${sec("PERÍCIAS", pericias ? `<div class="mst-op-tags">${pericias}</div>` : "")}
      ${sec("ARMAS", armas.length ? `<ul class="mst-op-l">${armas.join("")}</ul>` : "")}
      ${sec("EQUIPAMENTOS", nomes("equipment"))}${sec("ITENS DE BOLSO", nomes("bolso"))}${sec("MALETA", nomes("itens"))}
      ${sec("TÍTULOS", nomes("titles"))}${sec("TALENTOS", nomes("talents"))}${sec("HABILIDADES ÚNICAS", nomes("traits"))}
      ${LITE || c.semEnc ? "" : `<div class="gar-det-b"><button class="btn sm acc" data-cv="openc|${c.id}" data-nosfx>⚔ + ENCONTRO</button></div>`}
    </div>`;
  }
  function escolheFichas() {
    const L = temFichas() ? FICHAS.list() : [];
    const ja = new Set(S.cv.caixas.filter(c => c.tipo === "op" && c.ref).map(c => c.ref));
    painel("◆ FICHAS DE OPERADOR NO CANVAS", `<p class="note">Escolha as fichas salvas neste aparelho. A caixa mostra sempre a versão mais nova da ficha. Também dá para abrir o arquivo .json que um jogador mandou.</p>
      <div class="mst-opsel">${L.length ? L.map(f => `<label class="gar-ck"><input type="checkbox" value="${E(f.id)}"${ja.has(f.id) ? " disabled" : ""}> <b>${E(f.cod)}</b>${f.name ? " // " + E(f.name) : ""} <small>NV ${E(f.lvl)}${f.cls ? " // " + E(f.cls) : ""}${ja.has(f.id) ? " // JÁ ESTÁ NO CANVAS" : ""}</small></label>`).join("") : '<div class="empty">NENHUMA FICHA SALVA NESTE APARELHO</div>'}</div>`,
      `<div class="gar-det-b"><button class="btn" data-mst-fop="arq" data-nosfx>⇩ ABRIR ARQUIVO DE FICHA</button><button class="btn acc" data-mst-fop="ok" data-nosfx>+ COLOCAR NO CANVAS</button></div>`);
  }
  function acaoFicha(k) {
    if (k === "ok") {
      const ids = [...el.querySelectorAll(".mst-opsel input:checked")].map(i => i.value);
      if (!ids.length) { sfx("errado"); toast("MARQUE PELO MENOS UMA FICHA", true); return; }
      $d().hidden = true; ids.forEach(id => novaCaixa({ tipo: "op", ref: id, w: 460, h: 640 })); sfx("clique"); return;
    }
    if (k === "arq") return pedeArq(async fs => {
      let ok = 0;
      for (const f of fs) { try { const d = JSON.parse(await lerArq(f)); if (d && typeof d === "object" && (d.inputs || d.selects) && d.projeto141 !== "item" && d.projeto141 !== "veiculo") { novaCaixa({ tipo: "op", data: d, w: 460, h: 640 }); ok++; } } catch (e) {} }
      if (!ok) { sfx("errado"); toast("ESTE ARQUIVO NÃO É UMA FICHA DE OPERADOR", true); return; }
      $d().hidden = true; sfx("clique"); toast(ok === 1 ? "FICHA COLOCADA NO CANVAS" : `${ok} FICHAS COLOCADAS NO CANVAS`);
    });
  }

  // ===================== VEÍCULOS NO CANVAS =====================
  // usam a ficha e os botões da Garagem (PV, blindagem, pane, munição), mas ficam guardados na tabela, não na garagem do jogador
  function escolheVeiculo() {
    if (!window.GARAGEM || !GARAGEM.card) return;
    const meus = GARAGEM.meus;
    const ops = VEIC_SECOES.map(s => `<optgroup label="${E(s.toUpperCase())}">${VEICULOS.filter(v => v.sec === s).map(v => `<option value="${v.id}">${E(v.nome)}</option>`).join("")}</optgroup>`).join("");
    painel("⛟ VEÍCULO NO CANVAS", `<p class="note">O veículo fica guardado nesta tabela, com PV, munição e anotações próprios. Não entra na garagem dos jogadores.</p>
      <div class="gar-det-b mst-veic-a"><button class="btn acc" data-mst-veic="novo" data-nosfx>+ CRIAR DO ZERO</button><button class="btn" data-mst-veic="arq" data-nosfx>⇩ ABRIR ARQUIVO DE VEÍCULO</button></div>
      <div class="gar-sec-t">DO CATÁLOGO (GUIA DOS VEÍCULOS)</div>
      <div class="mst-veic-cat"><select class="sel" id="mstVeicCat">${ops}</select><button class="btn" data-mst-veic="cat" data-nosfx>+ COLOCAR</button><button class="btn" data-mst-veic="mod" title="Abre o editor com este veículo como base" data-nosfx>✎ USAR COMO MODELO</button></div>
      ${meus.length ? `<div class="gar-sec-t">CÓPIA DA GARAGEM DESTE APARELHO</div><div class="mst-veic-g">${meus.map(g => `<button class="btn sm" data-mst-veic="g|${g.uid}" data-nosfx>${GARAGEM.icone(g)} ${E(GARAGEM.nome(g))}</button>`).join("")}</div>` : ""}`);
  }
  const caixaVeic = g => { $d().hidden = true; novaCaixa({ tipo: "veiculo", g, w: 820, h: 640 }); sfx("clique"); toast(`${GARAGEM.nome(g).toUpperCase()} NO CANVAS`); };
  function acaoVeiculo(cmd) {
    const [k, id] = cmd.split("|");
    if (k === "novo") { $d().hidden = true; return GARAGEM.editorExterno(null, caixaVeic); }
    if (k === "mod") { const v = el.querySelector("#mstVeicCat").value; $d().hidden = true; return GARAGEM.editorExterno(null, caixaVeic, v); }
    if (k === "cat") { const g = GARAGEM.novoDoCatalogo(el.querySelector("#mstVeicCat").value); if (g) caixaVeic(g); return; }
    if (k === "g") { const g = GARAGEM.copia(id); if (g) caixaVeic(g); return; }
    if (k === "arq") return pedeArq(async fs => {
      let ok = 0;
      for (const f of fs) { try { const g = GARAGEM.importarExterno(JSON.parse(await lerArq(f))); if (g) { caixaVeic(g); ok++; } } catch (e) {} }
      if (!ok) { sfx("errado"); toast("ESTE ARQUIVO NÃO É UM VEÍCULO DO 141", true); }
    });
  }

  // ===================== ITENS NO CANVAS =====================
  // it: { list: weapons|equipment|itens|bolso, f: campos da ficha, img, ar (altura/largura da imagem), nota (só do mestre) }
  // Com imagem, a caixa vira só a imagem; as informações abrem no "i" ou tocando na imagem.
  const ITL = { weapons: "ARMA", equipment: "EQUIPAMENTO", itens: "ITEM (MALETA)", bolso: "ITEM DE BOLSO" };
  const ITCAMPOS = {
    weapons: [["damage", "Dano", "ex.: 3d8 + 3"], ["dmgTipo", "Tipo de dano", "ex.: perfurante"], ["disparos", "Disparos", ""], ["range", "Alcance", "ex.: 60m"], ["pe", "P.E.", ""], ["traco", "Traço", "", 1]],
    equipment: [["tipo", "Tipo", "ex.: Lançável"], ["acao", "Ação", "ex.: Ação Bônus"], ["pe", "P.E.", ""], ["melhorias", "Melhorias", "uma por linha", 1]],
    itens: [["qty", "Quantidade", ""], ["carga", "Carga", ""]],
    bolso: [["marca", "Marcação", "Ferramenta, Recarga ou Especial"], ["usosMax", "Usos (se Especial)", "ex.: 3"], ["acao", "Ação", ""], ["classe", "Classe", ""], ["melhorias", "Melhorias", "uma por linha", 1]],
  };
  const itCat = l => l === "weapons" ? (typeof ARMAS_CAT !== "undefined" ? ARMAS_CAT : []) : l === "equipment" ? (typeof EQUIP_CAT !== "undefined" ? EQUIP_CAT : []) : l === "bolso" ? (typeof BOLSO_CAT !== "undefined" ? BOLSO_CAT : []) : [];
  let IED = null;   // { c (caixa sendo editada ou null), it }
  function itemInfo(it) {
    const f = it.f, linhas = (ITCAMPOS[it.list] || []).filter(([k]) => f[k]).map(([k, l, , g]) => g ? `<div class="mst-it-g"><small>${E(l.toUpperCase())}</small><p>${E(f[k]).replace(/\n/g, "<br>")}</p></div>` : `<div><small>${E(l.toUpperCase())}</small><b>${E(f[k])}</b></div>`);
    return `<div class="mst-it"><div class="mst-it-h"><b>${E(f.name || "SEM NOME")}</b><span class="mst-tag">${ITL[it.list]}</span>${f.cat ? `<small>${E(f.cat)}</small>` : ""}</div>
      ${linhas.length ? `<div class="mst-it-c">${linhas.join("")}</div>` : ""}
      ${f.desc ? `<p class="mst-it-d">${E(f.desc).replace(/\n/g, "<br>")}</p>` : ""}
      ${it.nota ? `<div class="mst-it-n"><small>${LITE ? "ANOTAÇÕES (NÃO VÃO NO CÓDIGO)" : "SÓ DO MESTRE"}</small><p>${E(it.nota).replace(/\n/g, "<br>")}</p></div>` : ""}</div>`;
  }
  const itBotoes = c => `<div class="gar-det-b"><button class="btn sm" data-mst-it="edit|${c.id}" data-nosfx>✎ EDITAR</button><button class="btn sm" data-mst-it="dup|${c.id}" data-nosfx>⧉ DUPLICAR</button><button class="btn sm acc" data-mst-it="env|${c.id}" title="Gera o código ou arquivo para o jogador colocar na ficha" data-nosfx>⇪ ENTREGAR AO JOGADOR</button></div>`;
  function itemCorpo(c) {
    const it = c.it; if (!it) return "";
    if (it.img) return `<button class="mcb-img" data-mst-iimg="${c.id}" title="${E(it.f.name || "Item")}: tocar para ver as informações" data-nosfx><img src="${E(it.img)}" alt="${E(it.f.name || "")}" draggable="false"></button>`;
    return itemInfo(it) + itBotoes(c);
  }
  function infoItem(c) {
    if (!c || !c.it) return;
    painel(`⬡ ${ITL[c.it.list]}`, (c.it.img ? `<div class="mst-it-foto"><img src="${E(c.it.img)}" alt=""></div>` : "") + itemInfo(c.it), itBotoes(c));
  }
  function editorItem(c) {
    IED = { c: c || null, it: c ? JSON.parse(JSON.stringify(c.it)) : { list: "weapons", f: { name: "", desc: "" }, img: "", ar: 1, nota: "" } };
    desenhaItem();
  }
  function desenhaItem() {
    const it = IED.it, f = it.f, C = itCat(it.list);
    const campo = ([k, l, ph, grande]) => grande ? `<label class="f mst-it-full"><span class="lbl">${l}</span><textarea class="ta" data-itf="${k}" rows="3" placeholder="${E(ph)}">${E(f[k] || "")}</textarea></label>` : `<label class="f"><span class="lbl">${l}</span><input class="in" data-itf="${k}" value="${E(f[k] || "")}" placeholder="${E(ph)}"></label>`;
    painel(IED.c ? "✎ EDITAR ITEM" : "+ CRIAR ITEM", `
      <div class="gar-ed-g"><label class="f"><span class="lbl">Tipo</span><select class="sel" data-itk="list">${Object.entries(ITL).map(([k, n]) => `<option value="${k}"${it.list === k ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        ${C.length ? `<label class="f"><span class="lbl">Começar de um item do catálogo (opcional)</span><select class="sel" data-itk="cat"><option value="">-- do zero --</option>${C.map((x, i) => `<option value="${i}">${E(x.name)}${x.cat ? " // " + E(x.cat) : x.tipo && it.list !== "weapons" ? " // " + E(x.tipo) : ""}</option>`).join("")}</select></label>` : ""}</div>
      <label class="f"><span class="lbl">Nome</span><input class="in" data-itf="name" value="${E(f.name || "")}" maxlength="80" placeholder="ex.: Pistola do Capitão"></label>
      <div class="gar-ed-g">${(ITCAMPOS[it.list] || []).map(campo).join("")}</div>
      <label class="f"><span class="lbl">Descrição (vai para o jogador)</span><textarea class="ta" data-itf="desc" rows="4">${E(f.desc || "")}</textarea></label>
      <div class="f"><span class="lbl">Imagem (com imagem, a caixa no canvas mostra só ela)</span><div class="mst-tb-ed"><div class="mst-tb-img mst-it-prev">${it.img ? `<img src="${E(it.img)}" alt="">` : '<span aria-hidden="true">⬡</span>'}</div><div class="gar-det-b"><button class="btn sm" data-mst-it="img" data-nosfx>${it.img ? "TROCAR IMAGEM" : "ESCOLHER IMAGEM"}</button>${it.img ? '<button class="btn sm" data-mst-it="semimg" data-nosfx>TIRAR</button>' : ""}</div></div></div>
      <label class="f"><span class="lbl">${LITE ? "Anotações (não vão no código do item)" : "Anotações do mestre (não vão para o jogador)"}</span><textarea class="ta" data-itk="nota" rows="2" placeholder="ex.: está no cofre do 3º andar; vale 4.000 no mercado negro">${E(it.nota || "")}</textarea></label>`,
      `<div class="gar-det-b"><button class="btn" data-mst-detx data-nosfx>CANCELAR</button><button class="btn acc" data-mst-it="salvar" data-nosfx>${IED.c ? "SALVAR" : "+ COLOCAR NO CANVAS"}</button></div>`);
  }
  function digitaItem(t, e) {
    const it = IED.it;
    if (t.dataset.itf) { it.f[t.dataset.itf] = t.value; return true; }
    const k = t.dataset.itk;
    if (k === "nota") { it.nota = t.value; return true; }
    if (k === "list" && e.type === "change") { it.list = t.value; const keep = { name: it.f.name, desc: it.f.desc }; it.f = keep; guardaRol(desenhaItem); sfx("clique"); return true; }
    if (k === "cat" && e.type === "change" && t.value !== "") {
      const src = itCat(it.list)[+t.value]; if (!src) return true;
      const f = { name: src.name, desc: src.desc || "" };
      if (it.list === "weapons") { ["tipo", "attrOpc", "pe", "damage", "dmgTipo", "disparos", "municao", "modos", "faixa", "metros", "range", "recarga", "swap", "slots", "accMax", "prof", "traco", "cat"].forEach(x => { if (src[x] != null) f[x] = String(src[x]); }); if (src.img && !it.img) { it.img = src.img; proporcao(src.img).then(a => { if (IED && IED.it === it) it.ar = a; }); } }
      else if (it.list === "equipment") Object.assign(f, { tipo: src.tipo || "", acao: src.acao || "", pe: src.pe != null ? String(src.pe) : "", melhorias: src.melhorias || "", qtdMax: src.qtd || "", qtdAtual: src.qtd || "", cargasMax: src.cargas || "", cargasAtual: src.cargas || "", excl: (src.excl || []).join(", ") });
      else if (it.list === "bolso") Object.assign(f, { marca: src.marca || "", acao: src.acao || "", classe: src.classe || "", melhorias: src.melhorias || "" });
      it.f = f; guardaRol(desenhaItem); sfx("clique"); return true;
    }
    return false;
  }
  function guardaRol(fn) { const sc = el.querySelector("#mstDet .gar-det-sc"), y = sc ? sc.scrollTop : 0; fn(); const n = el.querySelector("#mstDet .gar-det-sc"); if (n) n.scrollTop = y; }
  // tamanho da caixa: com imagem, segue a proporção dela
  const tamItem = it => it.img ? { w: 300, h: Math.round(Math.max(120, Math.min(640, 300 * (it.ar || 1)))) + 34 } : { w: 360, h: 420 };
  function paraFicha(it) {
    const o = blank(it.list);
    Object.keys(it.f).forEach(k => { if (k in o && it.f[k] != null) o[k] = String(it.f[k]); });
    if ("imageSrc" in o && it.img) o.imageSrc = it.img;
    return o;
  }
  function acaoItem(cmd) {
    const [k, id] = cmd.split("|");
    if (k === "img" && IED) return pedeImg(900, async d => { if (!IED) return; IED.it.img = d; IED.it.ar = await proporcao(d); guardaRol(desenhaItem); });
    if (k === "semimg" && IED) { IED.it.img = ""; guardaRol(desenhaItem); sfx("fechar"); return; }
    if (k === "salvar" && IED) {
      const it = IED.it; it.f.name = String(it.f.name || "").trim();
      if (!it.f.name) { sfx("errado"); toast("DÊ UM NOME AO ITEM", true); const n = el.querySelector('[data-itf="name"]'); if (n) n.focus(); return; }
      const c = IED.c; IED = null; $d().hidden = true;
      if (c) { const tinha = !!c.it.img; c.it = it; if (!!it.img !== tinha || it.img) Object.assign(c, tamItem(it)); salva(); render(); sfx("clique"); return; }
      novaCaixa(Object.assign({ tipo: "item", it }, tamItem(it))); sfx("clique"); toast(`${it.f.name.toUpperCase()} NO CANVAS`); return;
    }
    const c = cxOf(id); if (!c || !c.it) return;
    if (k === "edit") return editorItem(c);
    if (k === "dup") { $d().hidden = true; novaCaixa(Object.assign({ tipo: "item", it: JSON.parse(JSON.stringify(c.it)) }, { w: c.w, h: c.h })); sfx("clique"); return; }
    if (k === "env") { if (window.CODIGO) CODIGO.mostrar(c.it.list, paraFicha(c.it)); return; }
  }

  function abrir(modo) {
    LITE = modo === "lite";
    if (modoCarregado !== (LITE ? "lite" : "mestre")) carregaRaiz();
    if (!el) monta();
    $d().hidden = true;
    vista = "home"; cabecalho(); home();
    el.classList.add("show"); document.body.classList.add("gar-on"); sfx("abrir");
  }
  function fechar() {
    if (!el || !el.classList.contains("show")) return;
    el.classList.remove("show"); document.body.classList.remove("gar-on"); sfx("fechar");
    const b = document.getElementById("gmBtn"); if (b) b.focus({ preventScroll: true });
  }
  return { abrir, fechar, get aberto() { return !!(el && el.classList.contains("show")); } };
})();
window.MESTRE_PAINEL = MESTRE_PAINEL;
