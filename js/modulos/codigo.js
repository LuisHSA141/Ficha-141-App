"use strict";
// =====================================================================
// 141 // CÓDIGO DE ITEM
// Transforma uma arma, equipamento, item, item de bolso, título, talento ou
// Habilidade Única num código de texto que outro jogador cola na ficha dele.
// Formato: 141.<tipo>.<z|j><dados em base64url>   (z = comprimido, j = puro)
// O mesmo item também viaja como arquivo .json:
//   { "projeto141": "item", "versao": 1, "lista": "weapons", "item": { ... } }
// =====================================================================
const CODIGO = (() => {
  const E = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const TIPO = { weapons: "A", equipment: "E", itens: "I", bolso: "B", titles: "T", talents: "L", traits: "H" };
  const LISTA = Object.fromEntries(Object.entries(TIPO).map(([k, v]) => [v, k]));
  // posição na maleta e onde está guardado não viajam com o item
  const FORA = new Set(["local", "invX", "invY", "invRot", "invIn"]);
  const ONDE = { weapons: "ARMAMENTO", equipment: "EQUIPAMENTOS", itens: "MALETA", bolso: "ITENS DE BOLSO", titles: "TÍTULOS", talents: "TALENTOS", traits: "HABILIDADES ÚNICAS" };

  // ---------- base64url <-> bytes ----------
  const b64 = u8 => { let s = ""; for (let i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const unb64 = t => { t = t.replace(/-/g, "+").replace(/_/g, "/"); while (t.length % 4) t += "="; const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) u[i] = s.charCodeAt(i); return u; };
  async function passa(u8, stream) { const r = new Blob([u8]).stream().pipeThrough(stream); return new Uint8Array(await new Response(r).arrayBuffer()); }

  function limpo(list, it) {
    const o = {};
    FIELDS[list].forEach(k => { if (!FORA.has(k) && it[k] != null && it[k] !== "") o[k] = it[k]; });
    return o;
  }
  // só os campos que a ficha conhece, sempre como texto
  function monta(list, raw) {
    if (!list || !raw || typeof raw !== "object" || Array.isArray(raw)) throw new Error("formato");
    const it = blank(list);
    FIELDS[list].forEach(k => { if (!FORA.has(k) && k in raw && raw[k] != null && typeof raw[k] !== "object") it[k] = String(raw[k]); });
    return { list, it };
  }
  const arquivo = (list, it) => ({ projeto141: "item", versao: 1, lista: list, tipo: NOUN[list], item: limpo(list, it) });
  // aceita o conteúdo de um arquivo de item; devolve null se for outra coisa (ex.: uma ficha inteira)
  function deArquivo(o) {
    if (!o || o.projeto141 !== "item") return null;
    if (!TIPO[o.lista]) throw new Error("formato");
    return monta(o.lista, o.item);
  }

  async function gerar(list, it) {
    const o = limpo(list, it);
    const bytes = new TextEncoder().encode(JSON.stringify(o));
    let corpo = "j" + b64(bytes);
    if (window.CompressionStream) { try { const z = await passa(bytes, new CompressionStream("deflate-raw")); const c = "z" + b64(z); if (c.length < corpo.length) corpo = c; } catch (e) {} }
    return `141.${TIPO[list]}.${corpo}`;
  }
  async function ler(txt) {
    const t = String(txt || "").trim();
    if (t[0] === "{") { const r = deArquivo(JSON.parse(t)); if (!r) throw new Error("formato"); return r; }
    const m = /141\.([AEIBTLH])\.([zj])([A-Za-z0-9_-]+)/.exec(String(txt || ""));
    if (!m) throw new Error("formato");
    const list = LISTA[m[1]];
    let bytes = unb64(m[3]);
    if (m[2] === "z") { if (!window.DecompressionStream) throw new Error("navegador"); bytes = await passa(bytes, new DecompressionStream("deflate-raw")); }
    return monta(list, JSON.parse(new TextDecoder().decode(bytes)));
  }
  async function salvarArquivo(list, it) {
    const nome = it.name || NOUN[list];
    return FICHAS.exportJSON(arquivo(list, it), nome, { sufixo: "-item141", desc: "Item do Projeto 1.4.1", titulo: "Enviar item" });
  }
  function adicionar({ list, it }, silencioso) {
    LISTS[list].push(it);
    let aviso = "";
    if (list === "itens" && typeof autoPlace === "function" && !autoPlace(it)) aviso = " // SEM ESPAÇO NA MALETA, FICOU FORA";
    renderList(list); if (typeof renderInv === "function") renderInv();
    if (!silencioso) { update(); changed(); toast(`${(it.name || NOUN[list]).toUpperCase()} ADICIONADO EM ${ONDE[list]}${aviso}`, !!aviso); }
    return aviso;
  }
  const lerArquivo = f => new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => erro(r.error); r.readAsText(f); });

  // ---------- janelas ----------
  function modal(id, html) {
    let m = document.getElementById(id);
    if (!m) {
      m = document.createElement("div"); m.className = "modal inter-m"; m.id = id;
      document.body.appendChild(m);
      m.addEventListener("click", e => { if (e.target === m || e.target.closest("[data-cx]")) fecha(m); });
      document.addEventListener("keydown", e => { if (e.key === "Escape" && m.classList.contains("show")) { e.stopImmediatePropagation(); fecha(m); } }, true);
    }
    m.innerHTML = `<div class="modal-box inter-box cod-box"><span class="corner c1"></span><span class="corner c2"></span><span class="corner c3"></span><span class="corner c4"></span>${html}</div>`;
    m.classList.add("show"); sfx("abrir");
    return m;
  }
  const toqueM = () => matchMedia("(pointer:coarse)").matches;
  function fecha(m) { if (m.classList.contains("show")) { m.classList.remove("show"); sfx("fechar"); } }
  async function copia(t) {
    try { await navigator.clipboard.writeText(t); return true; }
    catch (e) { const ta = document.createElement("textarea"); ta.value = t; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (er) {} ta.remove(); return ok; }
  }

  async function mostrar(list, it) {
    const cod = await gerar(list, it), nome = it.name || NOUN[list];
    const grande = cod.length > 15000;
    const m = modal("codOut", `<div class="inter-top"><span>⧉ CÓDIGO // ${E(NOUN[list])}</span><button class="fx-close" data-cx aria-label="Fechar" data-nosfx>×</button></div>
      <div class="cod-nome">${E(nome.toUpperCase())}</div>
      <p class="cod-txt">Mande o arquivo ou o código para outro jogador. Ele abre em <b>⇩ RECEBER</b> na ficha dele e o ${E(NOUN[list].toLowerCase())} aparece igualzinho${list === "weapons" ? ", com acessórios e números" : ""}.</p>
      <button class="btn acc full cod-arq" data-cod-file data-nosfx>${toqueM() ? "⇪ ENVIAR COMO ARQUIVO (.JSON)" : "⇩ SALVAR COMO ARQUIVO (.JSON)"}</button>
      <div class="cod-ou"><span>OU COPIE O CÓDIGO</span></div>
      <textarea class="in cod-ta" readonly spellcheck="false">${E(cod)}</textarea>
      ${grande ? '<p class="cod-aviso">CÓDIGO GRANDE: a imagem do item vai junto. Se o aplicativo de mensagem cortar o texto, prefira mandar como arquivo.</p>' : ""}
      <div class="modal-acts">${navigator.share && matchMedia("(pointer:coarse)").matches ? '<button class="btn" data-cod-share data-nosfx>COMPARTILHAR</button>' : ""}<button class="btn" data-cx data-nosfx>FECHAR</button><button class="btn" data-cod-copy data-nosfx>COPIAR CÓDIGO</button></div>`);
    const ta = m.querySelector(".cod-ta");
    ta.addEventListener("focus", () => ta.select());
    m.querySelector("[data-cod-copy]").onclick = async () => { if (await copia(cod)) { sfx("clique"); toast("CÓDIGO COPIADO // É SÓ COLAR NA CONVERSA"); fecha(m); } else { ta.focus(); ta.select(); toast("SELECIONE E COPIE O CÓDIGO", true); } };
    m.querySelector("[data-cod-file]").onclick = async () => {
      try { const r = await salvarArquivo(list, it); if (r === "cancel") return; sfx("clique"); toast(r === "share" ? "ARQUIVO PRONTO PARA ENVIAR" : r === "saved" ? "ARQUIVO SALVO" : "ARQUIVO GERADO // ESTÁ NOS DOWNLOADS"); fecha(m); }
      catch (e) { sfx("errado"); toast("NÃO FOI POSSÍVEL GERAR O ARQUIVO", true); }
    };
    const sh = m.querySelector("[data-cod-share]");
    if (sh) sh.onclick = () => navigator.share({ title: `141 // ${nome}`, text: cod }).catch(() => {});
  }

  function colar() {
    let achado = null;
    const m = modal("codIn", `<div class="inter-top"><span>⇩ RECEBER ITEM</span><button class="fx-close" data-cx aria-label="Fechar" data-nosfx>×</button></div>
      <p class="cod-txt">Abra o arquivo .json ou cole o código que outro jogador (ou o mestre) mandou. Vale para armas, equipamentos, itens da maleta, itens de bolso, títulos, talentos e Habilidades Únicas: a ficha coloca cada um no lugar certo.</p>
      <label class="file-in cod-arq">▸ ABRIR ARQUIVO DE ITEM (.JSON)<input type="file" id="codArq" accept=".json,application/json" multiple></label>
      <div class="cod-ou"><span>OU COLE O CÓDIGO</span></div>
      <textarea class="in cod-ta" id="codCola" placeholder="141.A.z..." spellcheck="false" autocomplete="off"></textarea>
      <div class="cod-prev" id="codPrev"></div>
      <div class="modal-acts"><button class="btn" data-cx data-nosfx>CANCELAR</button><button class="btn acc" id="codAdd" disabled data-nosfx>ADICIONAR À FICHA</button></div>`);
    const ta = m.querySelector("#codCola"), pv = m.querySelector("#codPrev"), bt = m.querySelector("#codAdd");
    let seq = 0;
    async function analisa() {
      const n = ++seq, t = ta.value.trim(); achado = null; bt.disabled = true;
      if (!t) { pv.innerHTML = ""; return; }
      try {
        const r = await ler(t); if (n !== seq) return;
        achado = r; bt.disabled = false; mostraPrev(r);
      } catch (e) {
        if (n !== seq) return;
        pv.innerHTML = `<div class="cod-err">${e.message === "navegador" ? "ESTE NAVEGADOR NÃO CONSEGUE ABRIR CÓDIGOS COMPRIMIDOS // ATUALIZE O NAVEGADOR" : "CÓDIGO INVÁLIDO OU INCOMPLETO // CONFIRA SE COPIOU TUDO"}</div>`;
      }
    }
    function mostraPrev(r) {
        const it = r.it, info = [
          r.list === "weapons" && it.damage && "DANO " + it.damage,
          it.tipo && it.tipo.toUpperCase(),
          it.pe && "P.E. " + String(it.pe).replace(".", ","),
          it.marca && it.marca.toUpperCase(),
          it.qty && it.qty !== "1" && "QTD. " + it.qty,
        ].filter(Boolean);
        pv.innerHTML = `<div class="cod-ok"><em>${E(NOUN[r.list])} // VAI PARA ${ONDE[r.list]}</em><b>${E((it.name || "SEM NOME").toUpperCase())}</b>${info.length ? `<small>${E(info.join(" // "))}</small>` : ""}</div>`;
    }
    ta.addEventListener("input", analisa);
    bt.onclick = () => {
      if (!achado) return;
      fecha(m); sfx("clique"); adicionar(achado);
    };
    // arquivo(s): escolhidos no botão ou arrastados para a janela
    async function arquivos(fs) {
      fs = [...fs].filter(Boolean); if (!fs.length) return;
      const ok = [], ruins = [];
      for (const f of fs) {
        try { const r = deArquivo(JSON.parse(await lerArquivo(f))); if (r) ok.push(r); else ruins.push(f.name); }
        catch (e) { ruins.push(f.name); }
      }
      if (!ok.length) { sfx("errado"); pv.innerHTML = `<div class="cod-err">${ruins.length === 1 ? "ESTE ARQUIVO NÃO É UM ITEM DO 141" : "NENHUM DESSES ARQUIVOS É UM ITEM DO 141"}${ruins.some(n => /projeto141/i.test(n)) ? " // PARA CARREGAR UMA FICHA INTEIRA, USE AS CONFIGURAÇÕES" : ""}</div>`; return; }
      if (ok.length === 1 && !ruins.length) {
        achado = ok[0]; ta.value = ""; seq++; bt.disabled = false;
        mostraPrev(ok[0]); return;
      }
      let avisos = 0; ok.forEach(r => { if (adicionar(r, true)) avisos++; });
      update(); changed(); fecha(m); sfx("clique");
      toast(`${ok.length} ITENS ADICIONADOS${ruins.length ? ` // ${ruins.length} ARQUIVO(S) IGNORADO(S)` : ""}${avisos ? " // ALGUNS FICARAM FORA DA MALETA" : ""}`, !!(ruins.length || avisos));
    }
    m.querySelector("#codArq").onchange = e => { arquivos(e.target.files); e.target.value = ""; };
    const box = m.querySelector(".cod-box");
    box.ondragover = e => { e.preventDefault(); box.classList.add("cod-drop"); };
    box.ondragleave = e => { if (!box.contains(e.relatedTarget)) box.classList.remove("cod-drop"); };
    box.ondrop = e => { e.preventDefault(); box.classList.remove("cod-drop"); arquivos(e.dataTransfer.files); };
    setTimeout(() => ta.focus(), 50);
  }

  // botões: ⧉ nas cartas e no detalhe da maleta, ⇩ COLAR CÓDIGO nos cabeçalhos
  document.addEventListener("click", e => {
    const g = e.target.closest("[data-code]");
    if (g) { const card = g.closest(".card"); if (!card) return; const l = card.dataset.list, it = LISTS[l] && LISTS[l][+card.dataset.i]; if (it) mostrar(l, it); return; }
    if (e.target.closest("[data-code-in]")) colar();
  });
  return { gerar, ler, mostrar, colar, deArquivo, adicionar };
})();
window.CODIGO = CODIGO;
