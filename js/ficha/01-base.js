"use strict";
// ================== BASE ==================
const $=id=>document.getElementById(id);
const ATTR_KEYS=Object.keys(ATTRIBUTES);
const ABBR={FOR:"FOR",DEX:"DES",CON:"CON",INT:"INT",SAB:"SAB",CHA:"CAR"};
const skillId=s=>"prof-skill-"+s.replace(/\s+/g,"");
const fmt=n=>(n>=0?"+":"")+n;
const modOf=s=>Math.floor((s-10)/2);
const num=(id,d=0)=>{const v=parseFloat($(id).value);return isNaN(v)?d:v;};
const nz=v=>{const n=parseFloat(v);return isNaN(n)?0:n;};
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const KEY_QUICK="projeto141Character";        // mesma chave da ficha antiga
const KEY_AUTO="projeto141Character_auto";
const KEY_VOL="ficha141_vol",KEY_VM="ficha141_vol_musica",KEY_VS="ficha141_vol_efeitos",KEY_MUTE="ficha141_mudo",KEY_CRT="ficha141_crt",KEY_TAB="ficha141_tab";
const THEME_KEY="ficha141_tema",THEME_CUSTOM_KEY="ficha141_tema_custom";
// TEMA PERSONALIZADO: o jogador escolhe 6 cores e o resto da paleta sai delas
const TEMA_CAMPOS=[["acc","Destaque (botões e marcações)"],["bg","Fundo"],["panel","Painéis"],["line","Bordas"],["txt","Texto"],["dim","Texto apagado"]];
const _hx=h=>{h=String(h||"#000").replace("#","");if(h.length===3)h=h.split("").map(c=>c+c).join("");const n=parseInt(h,16)||0;return [n>>16&255,n>>8&255,n&255];};
const _mix=(a,b,t)=>{const A=_hx(a),B=_hx(b);return "#"+A.map((v,i)=>Math.round(v+(B[i]-v)*t).toString(16).padStart(2,"0")).join("");};
const _rgb=h=>_hx(h).join(" ");
function temaVars(c){
  const {acc,bg,panel,line,txt,dim}=c;
  return {"--bg":bg,"--deep":_mix(bg,"#000000",.3),"--panel":panel,"--panel2":_mix(panel,txt,.03),"--inset":_mix(bg,panel,.5),
    "--hover":_mix(panel,acc,.18),"--hov2":_mix(panel,acc,.08),"--hov3":_mix(panel,acc,.24),"--sel":_mix(panel,acc,.12),
    "--line":line,"--line2":_mix(line,panel,.3),"--line3":_mix(line,panel,.5),"--btn":_mix(line,acc,.25),"--corner":_mix(acc,line,.35),
    "--dim":dim,"--dim2":_mix(dim,bg,.3),"--dim3":_mix(dim,bg,.55),
    "--acc":acc,"--acc2":_mix(acc,"#000000",.3),"--acc-lt":_mix(acc,"#ffffff",.5),"--txt":txt,"--txt2":_mix(txt,bg,.18),"--spec":_mix(acc,"#ffffff",.35),
    "--acc-rgb":_rgb(acc),"--acc2-rgb":_rgb(_mix(acc,"#000000",.3)),"--panel-rgb":_rgb(panel),"--inset-rgb":_rgb(_mix(bg,panel,.5)),"--bg-rgb":_rgb(bg),
    "--item-rgb":_rgb(_mix(panel,acc,.1)),"--itemw-rgb":_rgb(_mix(panel,acc,.2))};
}
function aplicaTemaVars(c){const r=document.documentElement.style;if(!c){Object.keys(temaVars({acc:"#000",bg:"#000",panel:"#000",line:"#000",txt:"#000",dim:"#000"})).forEach(k=>r.removeProperty(k));return;}Object.entries(temaVars(c)).forEach(([k,v])=>r.setProperty(k,v));}
try{const t=localStorage.getItem(THEME_KEY);if(t) document.documentElement.dataset.theme=t;
  if(t==="custom"){const c=JSON.parse(localStorage.getItem(THEME_CUSTOM_KEY)||"null");if(c) aplicaTemaVars(c);}}catch(e){}
const store={
  get(k){try{return localStorage.getItem(k);}catch(e){return null;}},
  set(k,v){try{localStorage.setItem(k,v);return true;}catch(e){return false;}},
  del(k){try{localStorage.removeItem(k);}catch(e){}}
};

document.addEventListener("click",e=>{
  const b=e.target.closest("[data-huse]");if(!b) return;
  e.preventDefault();e.stopPropagation();
  const row=b.closest(".fuse"),id=row.dataset.uid,max=+row.dataset.max,used=HABUSOS[id]||0,d=+b.dataset.huse;
  const nu=Math.max(0,Math.min(max,used-d));
  if(nu===used){sfx("errado");toast(d<0?"SEM USOS // DESCANSE":"JÁ ESTÁ CHEIO",d<0);return;}
  if(nu) HABUSOS[id]=nu; else delete HABUSOS[id];
  sfx("clique");updateFeatures(true);changed(true);
});
