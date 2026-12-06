"use strict";
// 141 // Ficha de Operador para PC (Electron)
// O site fica em ./site e é servido pelo endereço app://ficha/ (origem segura e fixa:
// assim as fichas salvas, o Modo Mestre e a garagem ficam guardados entre uma abertura e outra).
const { app, BrowserWindow, protocol, net, shell, Menu, nativeImage } = require("electron");
const path = require("path");
const { pathToFileURL } = require("url");

const SITE = path.join(__dirname, "site");
protocol.registerSchemesAsPrivileged([{ scheme: "app", privileges: { standard: true, secure: true, supportFetchAPI: true, corsEnabled: true, stream: true } }]);

// uma janela só: abrir de novo traz a que já está aberta
if (!app.requestSingleInstanceLock()) app.quit();
let win = null;
app.on("second-instance", () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

function cria() {
  win = new BrowserWindow({
    width: 1440, height: 900, minWidth: 360, minHeight: 500, show: false,
    backgroundColor: "#0a0405", title: "Ficha 141",
    icon: nativeImage.createFromPath(path.join(SITE, "app-icons", "icon-512.png")),
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, sandbox: true, spellcheck: false, autoplayPolicy: "no-user-gesture-required" },
  });
  Menu.setApplicationMenu(null);
  win.once("ready-to-show", () => { win.maximize(); win.show(); });
  // links externos abrem no navegador
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:/i.test(url)) shell.openExternal(url); return { action: "deny" }; });
  win.webContents.on("will-navigate", (e, url) => { if (!url.startsWith("app://")) { e.preventDefault(); if (/^https?:/i.test(url)) shell.openExternal(url); } });
  // F11 tela cheia, Ctrl+R recarrega, F12 ferramentas (para investigar problemas)
  win.webContents.on("before-input-event", (e, i) => {
    if (i.type !== "keyDown") return;
    if (i.key === "F11") { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    else if (i.key === "F12") { win.webContents.toggleDevTools(); e.preventDefault(); }
    else if ((i.control || i.meta) && i.key.toLowerCase() === "r") { win.webContents.reload(); e.preventDefault(); }
    else if ((i.control || i.meta) && (i.key === "=" || i.key === "+")) { win.webContents.setZoomLevel(win.webContents.getZoomLevel() + .5); e.preventDefault(); }
    else if ((i.control || i.meta) && i.key === "-") { win.webContents.setZoomLevel(win.webContents.getZoomLevel() - .5); e.preventDefault(); }
    else if ((i.control || i.meta) && i.key === "0") { win.webContents.setZoomLevel(0); e.preventDefault(); }
  });
  win.loadURL("app://ficha/index.html");
  if (process.env.FICHA141_TESTE) {
    win.webContents.on("did-finish-load", () => setTimeout(async () => {
      const img = await win.webContents.capturePage(); require("fs").writeFileSync(process.env.FICHA141_TESTE, img.toPNG());
      const r = await win.webContents.executeJavaScript("JSON.stringify({estado: typeof state !== 'undefined' ? state : null, seguro: isSecureContext, sub: !!(crypto && crypto.subtle), ls: (localStorage.setItem('t141','1'), localStorage.getItem('t141'))})");
      console.log("TESTE", r); app.quit();
    }, 2500));
  }
}

app.whenReady().then(() => {
  protocol.handle("app", req => {
    const u = new URL(req.url);
    let rel = decodeURIComponent(u.pathname).replace(/^\/+/, "") || "index.html";
    const alvo = path.normalize(path.join(SITE, rel));
    if (!alvo.startsWith(SITE)) return new Response("negado", { status: 403 });
    return net.fetch(pathToFileURL(alvo).toString());
  });
  cria();
  app.on("activate", () => { if (!BrowserWindow.getAllWindows().length) cria(); });
});
app.on("window-all-closed", () => app.quit());
