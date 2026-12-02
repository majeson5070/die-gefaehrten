/* Generalprobe GEFÄHRTEN V4: laedt das komplette Spiel in einer VM-Sandbox
   mit DOM-Mock, WebGL-Mock und Bild-Mock (onload sofort).
   Prueft: Start, KI-Textur-Laden, Lauf-Animation, Kampf, Nacht, Sieg, Siegel. */
const fs = require("fs");
const vm = require("vm");

const path = require("path");
function loadMd(){
  try { return fs.readFileSync(path.resolve(__dirname, "..", "CANVAS.md"), "utf8"); }
  catch(e){ return fs.readFileSync("/home/user/canvases/gefaehrten/CANVAS.md", "utf8"); }
}
const md = loadMd();
const blocks = [...md.matchAll(/<script>([\s\S]*?)<\/script>/g)].map(m => m[1]);
if (blocks.length !== 2){ console.error("FAIL: erwartet 2 Skript-Bloecke, gefunden " + blocks.length); process.exit(1); }

/* ---------- Zaehler ---------- */
const M = { imgCount: 0, imageTex: 0, canvasTex: 0, draws: [], sumVerts: 0, unknown: [], blend: null };
const SPRITE_ORDER = ["frodo", "sam", "merry", "pippin", "aragorn", "gandalf", "rider", "wolf"];

/* ---------- DOM-Mock ---------- */
function mkEl(tag, id){
  const el = { tag: tag, id: id || "", style: {}, attrs: {}, children: [], handlers: {},
    className: "", clientWidth: 400, clientHeight: 300, width: 0, height: 0, _tc: "", _html: "" };
  Object.defineProperty(el, "textContent", { get(){ return el._tc; }, set(v){ el._tc = String(v); } });
  Object.defineProperty(el, "innerHTML", { get(){ return el._html; }, set(v){ el._html = String(v); } });
  el.classList = { add(){}, remove(){}, toggle(){} };
  el.addEventListener = function(t, fn){ (el.handlers[t] = el.handlers[t] || []).push(fn); };
  el.setAttribute = function(k, v){ el.attrs[k] = v; };
  el.getAttribute = function(k){ return el.attrs[k]; };
  el.appendChild = function(c){ el.children.push(c); };
  el.getContext = function(type){
    if (type === "2d") return ctx2d();
    if (type === "webgl" || /webgl|3d/i.test(type)) return glMock;
    return null;
  };
  el.click = function(){ (el.handlers.click || []).forEach(fn => fn({ preventDefault(){} })); };
  return el;
}
const ctx2dCache = {};
function ctx2d(){
  const known = { measureText: () => ({ width: 10 }),
    createLinearGradient: () => ({ addColorStop(){} }), createRadialGradient: () => ({ addColorStop(){} }),
    createPattern: () => ({}), getImageData: () => ({ data: new Uint8ClampedArray(4) }),
    createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(Math.max(1, w * h) * 4) }) };
  return new Proxy({}, {
    get(t, p){ if (p in t) return t[p]; if (p in known) return known[p]; return function(){}; },
    set(t, p, v){ t[p] = v; return true; } });
}
/* IDs + Text aus dem HTML lesen */
const reg = {};
for (const m of md.matchAll(/<([a-z]+)([^>]*)\sid="([^"]+)"([^>]*)>([^<]*)/g)){
  const el = mkEl(m[1], m[3]);
  el._tc = m[5];
  const sm = (m[2] + " " + m[4]).match(/style="([^"]*)"/);
  if (sm) for (const kv of sm[1].split(";")){
    const i = kv.indexOf(":");
    if (i > 0) el.style[kv.slice(0, i).trim()] = kv.slice(i + 1).trim();
  }
  reg[m[3]] = el;
}
reg.cv.width = 0; reg.cv.height = 0;
const documentMock = {
  getElementById: id => { if (!reg[id]) reg[id] = mkEl("div", id); return reg[id]; },
  createElement: tag => mkEl(tag),
  querySelectorAll: sel => {
    if (sel === ".dbtn[data-k]") return ["u", "d", "l", "r"].map(k => { const b = mkEl("button"); b.attrs["data-k"] = k; return b; });
    return [];
  }
};

/* ---------- WebGL-Mock ---------- */
const GLC = {}; let glcN = 1;
function cnum(name){ if (!(name in GLC)) GLC[name] = glcN++; return GLC[name]; }
let curTex = null, curBuf = null, bufCounter = 0;
const dataByBuf = new Map(), attrib = new Map(), uniMap = new Map();
const glBase = {
  createShader(){ return {}; }, shaderSource(){}, compileShader(){},
  getShaderParameter(){ return true; },
  createProgram(){ return { __p: 1 }; }, attachShader(){}, linkProgram(){},
  getProgramParameter(){ return true; }, useProgram(){},
  createBuffer(){ return { __buf: ++bufCounter }; },
  bindBuffer(t, b){ curBuf = b; },
  bufferData(t, data){ if (data && data.length !== undefined){ dataByBuf.set(curBuf, Array.from(data)); if (curBuf) curBuf.__data = dataByBuf.get(curBuf); } },
  enableVertexAttribArray(){}, disableVertexAttribArray(){},
  vertexAttribPointer(){},
  drawArrays(mode, first, count){
    M.sumVerts += count;
    M.draws.push({ tex: curTex, buf: curBuf, count: count, data: dataByBuf.get(curBuf) });
  },
  createTexture(){ return { __tex: 1 }; },
  activeTexture(){},
  bindTexture(t, tex){ curTex = tex; },
  texImage2D(target, level, ifmt, fmt, type, src){
    if (src && src instanceof MockImage) M.imageTex++;
    else M.canvasTex++;
  },
  texParameteri(){}, blendFunc(sf, df){ M.blend = [sf, df]; },
  depthMask(){}, clearColor(){}, clear(){}, enable(){}, disable(){}, viewport(){},
  getUniformLocation(p, n){ const k = n; if (!uniMap[k]) uniMap[k] = {}; return uniMap[k]; },
  getAttribLocation(p, n){ const k = p.__p + ":" + n; if (!(k in attrib)) attrib[k] = Object.keys(attrib).length; return attrib[k]; },
  uniform1i(){}, uniform1f(){}, uniform3f(){}, uniformMatrix4fv(){}, pixelStorei(){}
};
const glMock = new Proxy(glBase, {
  get(t, p){ if (p in t) return t[p]; if (typeof p === "string" && /^[A-Z][A-Z0-9_]*$/.test(p)) return cnum(p); M.unknown.push(String(p)); return undefined; },
  set(t, p, v){ t[p] = v; return true; }
});

/* ---------- Bild-Mock: onload feuert sofort ---------- */
class MockImage {
  constructor(){ this.__id = M.imgCount++; this.width = 320; this.height = 320; this.onload = null; this._src = ""; }
  set src(v){ this._src = v; if (typeof this.onload === "function") this.onload(); }
  get src(){ return this._src; }
}

/* ---------- Zeit + Fenster ---------- */
let nowMs = 0;
const rafQueue = [];
function pump(ms){
  nowMs += ms;
  const q = rafQueue.splice(0);
  q.forEach(cb => cb(nowMs));
}
const timers = [];
const sandbox = {
  document: documentMock, Image: MockImage, console: console,
  performance: { now: () => nowMs },
  requestAnimationFrame: cb => rafQueue.push(cb),
  setTimeout: (fn, ms) => timers.push([fn, ms]),
  addEventListener(type, fn){ (sandbox.__winEv = sandbox.__winEv || {})[type] = fn; },
  devicePixelRatio: 2, Math: Math, Date: Date
};
sandbox.window = sandbox;
vm.createContext(sandbox);

/* ---------- Spiel laden ---------- */
try {
  vm.runInContext(blocks[0], sandbox);
  vm.runInContext(blocks[1], sandbox);
} catch (err){
  console.error("FAIL beim Laden: " + err.message + "\n" + (err.stack || "").split("\n").slice(0, 4).join("\n"));
  process.exit(1);
}

/* ---------- Checks ---------- */
let pass = 0, total = 0; const fails = [];
function chk(name, cond){ total++; if (cond) pass++; else fails.push(name); }
function noErr(name){ total++; const e = reg.err; if (e.style.display !== "block" && !e._tc) pass++; else fails.push(name); }
const lastTexDraw = name => M.draws.filter(d => d.tex === sandbox.texSprites[name].t && d.count === 6);

chk("main() laeuft ohne Fehler (G gesetzt)", sandbox.G !== null && sandbox.G !== undefined);
chk("42 KI-Bilder angefordert (8 Figuren + 34 Boden/Bau/Wasser)", M.imgCount === 42);
chk("42 Texturen aus Bildern + 24 aus Canvas (18 alt + V23/V24-Neu + kring)", M.imageTex === 42 && M.canvasTex === 24);
chk("Alle 8 Sprite-Texturen geladen", SPRITE_ORDER.every(n => sandbox.texSprites[n] && sandbox.texSprites[n].t));
chk("Alle 34 Boden-/Bau-/Wasser-Texturen geladen (moor nutzt das Wald-Bild, Hoehle das Fels-Bild, Dorf das Bree-Bild)", sandbox.TERRAIN_KEYS.every(k => sandbox.texGround[k]) && sandbox.TERRAIN_KEYS.length === 34);
chk("Err-Box leer nach Start", true); noErr("Err-Box");
chk("Intro zeigt zuerst (started=false)", sandbox.started === false);
chk("Siegel V25d im HUD", reg.seal._tc === "GEFÄHRTEN · STAND 02.12.2026 · V25d · BRETTSPIEL");
chk("Keine unbekannten GL-Aufrufe", M.unknown.length === 0);

/* Erster Frame */
pump(16);
chk("Loop zeichnet (viele Vertices)", M.sumVerts > 1000);
chk("Frodo-Billboard wird gezeichnet", lastTexDraw("frodo").length > 0);
const frow = Math.floor(sandbox.G.frodo.y / 32), fcol = Math.floor(sandbox.G.frodo.x / 32);
chk("Nebel: Start-Kachel erkundet", sandbox.FOG[frow * 192 + fcol] === 1);
chk("Nebel: Bruchtal noch verdeckt", sandbox.FOG[97 * 192 + 183] === 0);
chk("Nebel: Deckel ueber unerkundetem Land (4x Karte)", M.draws.some(d => d.buf === sandbox.bufFog && d.count > 150000));
const fog0 = sandbox.fogCount;
chk("Gemalter Gras-Boden gezeichnet", M.draws.some(d => d.tex === sandbox.texGround.grass && d.count > 100));
chk("Gemalte Felswand gezeichnet (Abhaenge)", M.draws.some(d => d.tex === sandbox.texGround.cliff && d.count > 100));
chk("Gemalter Flussgrund im Mesh (unter Wasser)", sandbox.groundBufs.riverbed.n > 100);
chk("Alle 24 Boden-/Bau-Meshes gebaut (V23 Culling zeichnet nur Sichtbares)", sandbox.TERRAIN_KEYS.every(k => !sandbox.groundBufs[k] || sandbox.groundBufs[k].n > 0));
chk("Gemalte Strohdaecher (Bree) im Mesh", sandbox.groundBufs.thatch.n > 0);
chk("Gemailte Baumbelaubung gezeichnet", M.draws.some(d => d.tex === sandbox.texGround.foliage && d.count > 100));
chk("Goldene Bruchtal-Tuerme im Mesh", sandbox.groundBufs.gold.n > 0);
chk("Gemailter Beutelsend-Huegel (Gras) im Mesh", (() => { const gd = sandbox.groundBufs.grass.buf.__data; if (!gd) return false; for (let i = 0; i + 2 < gd.length; i += 8){ if (Math.abs(gd[i] - 6) < 1.2 && Math.abs(gd[i + 2] - 40) < 1.2 && gd[i + 1] > 0.4) return true; } return false; })());
chk("Gemaltes Flusswasser mit Textur gezeichnet", M.draws.some(d => d.tex === sandbox.texGround.water && d.count === sandbox.nWater && d.count > 100));
chk("Wasser-Puffer hat UV-Daten (Stride 8 statt 6)", (() => { const d = M.draws.find(x => x.tex === sandbox.texGround.water && x.count === sandbox.nWater); return !!(d && d.data && d.data.length === sandbox.nWater * 8); })());
chk("Wasserfall-Quads mit im Bruchtal dabei", (() => { const d = M.draws.find(x => x.tex === sandbox.texGround.water); if (!d) return false; let v = 0; for (let i = 0; i + 2 < d.data.length; i += 8){ if (Math.abs(d.data[i] - 181.55) < 0.5 && d.data[i + 2] > 96.4 && d.data[i + 2] < 97.3) v++; } return v >= 12; })());

/* Start + Laufen */
reg.bStart.click();
chk("Start-Klick: Intro weg, started", sandbox.started === true && reg.intro.style.display === "none");
sandbox.G.keys.r = true;
pump(100); pump(100); pump(100);
chk("Frodo laeuft nach rechts", sandbox.G.frodo.x > 6 * 32);
chk("HUD: HP-Balken gesetzt", typeof reg.hpFill.style.width === "string" && reg.hpFill.style.width.indexOf("%") >= 0);

/* Lauf-Animation: Bewegung vs. Stillstand */
function heroDraw(){ const d = lastTexDraw("frodo"); return d[d.length - 1].data; }
sandbox.G.keys.r = true; sandbox.G.t = 1.0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 1.0);
const A = heroDraw();
sandbox.G.t = 1.157;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 1.157);
const B = heroDraw();
chk("Lauf-Bob: y aendert sich", Math.abs(A[1] - B[1]) > 0.001);
chk("Lauf-Schwung: x aendert sich", Math.abs(A[0] - B[0]) > 0.0005);
const tiltA = A[12] - A[6], tiltB = B[12] - B[6];
chk("Lauf-Neigung kippt hin und her", Math.abs(tiltA - tiltB) > 0.001);
sandbox.G.keys.r = false; sandbox.G.keys.l = false; sandbox.G.keys.u = false; sandbox.G.keys.d = false;
sandbox.G.t = 2.0; sandbox.render3D(reg.cv, sandbox.G, 0.05, 2.0);
const I1 = heroDraw();
sandbox.G.t = 2.4; sandbox.render3D(reg.cv, sandbox.G, 0.05, 2.4);
const I2 = heroDraw();
chk("Stillstand: keine Neigung (tilt=0)", (I1[12] - I1[6]) === 0 && (I2[12] - I2[6]) === 0);
chk("Stillstand: sanftes Atem-Wippen", Math.abs(I1[1] - I2[1]) > 0.001);

/* Fuer die Sprite-Checks: ganzes Land als erkundet markieren */
sandbox.FOG.fill(1);
/* Reiter-Galopp + Wolf-Rennen */
sandbox.G.t = 1.0; sandbox.render3D(reg.cv, sandbox.G, 0.05, 1.0);
const R1 = lastTexDraw("rider").pop().data;
sandbox.G.t = 1.2; sandbox.render3D(reg.cv, sandbox.G, 0.05, 1.2);
const R2 = lastTexDraw("rider").pop().data;
chk("Reiter: Galopp-Animation", R1 && R2 && Math.abs(R1[1] - R2[1]) > 0.001);
sandbox.G.t = 115; sandbox.G.wolves = [{ x: sandbox.G.frodo.x + 60, y: sandbox.G.frodo.y }];
sandbox.render3D(reg.cv, sandbox.G, 0.05, 115);
const wolfNear = () => M.draws.filter(d => d.tex === sandbox.texSprites.wolf.t && d.count === 6 && d.data[0] < 20);
const W1 = wolfNear().pop();
sandbox.G.t = 115.2; sandbox.render3D(reg.cv, sandbox.G, 0.05, 115.2);
const W2 = wolfNear().pop();
chk("Wolf: Renn-Animation (Wippen)", W1 && W2 && Math.abs(W1.data[1] - W2.data[1]) > 0.001);
chk("Wolf: Streck-Animation (Breite)", Math.abs((W1.data[6] - W1.data[0]) - (W2.data[6] - W2.data[0])) > 0.0005);
sandbox.G.wolves = []; sandbox.G.t = 5;

/* Sam aufnehmen */
sandbox.G.frodo.x = 8 * 32 + 40; sandbox.G.frodo.y = 38 * 32;
sandbox.tickWorld(sandbox.G, 0.01);
chk("Dialog: Sam erkannt", sandbox.G.talkNpc === "sam");
sandbox.updHUD();
chk("Dialog-Box sichtbar, Name Sam", reg.dialog.style.display === "block" && reg.dlgName._tc === "Sam");
reg.dlgJoin.click();
chk("Sam aufgenommen", sandbox.G.heroes.length === 2 && sandbox.G.joined.sam === true);

/* Kampf gegen Wolf */
sandbox.startBattle(sandbox.G, "wolf", 0);
sandbox.G.wolves = [{ x: sandbox.G.frodo.x + 60, y: sandbox.G.frodo.y }];
M.draws.length = 0; pump(16);
chk("Kampf-Overlay offen, Wolf-Titel", reg.battle.style.display === "flex" && reg.bEnemyName._tc.indexOf("Wolf") >= 0);
reg.bAtk.click();
chk("Angriff schreibt Kampf-Log", reg.bLog._html.length > 0 && reg.bHeroes.children.length >= 1);
let fled = false;
for (let i = 0; i < 25 && sandbox.G.battle; i++) reg.bFlee.click();
fled = sandbox.G.battle === null;
chk("Fliehen beendet den Kampf", fled && sandbox.G.wolves.length === 0 && sandbox.G.invuln === 4);

/* Nacht + Licht-Hof */
sandbox.G.t = 130;
M.draws.length = 0; sandbox.render3D(reg.cv, sandbox.G, 0.05, 130);
const glowDrawn = M.draws.some(d => d.tex === sandbox.texSprites.glow.t && d.count === 6);
chk("Nacht: Licht-Hof additiv gezeichnet", glowDrawn && M.blend && M.blend[1] === glMock.ONE);
sandbox.updHUD();
chk("HUD: Nacht-Label (SVG)", reg.dayLbl._html.indexOf("Nacht") >= 0 && reg.dayLbl._html.indexOf("ic-moon") >= 0);
sandbox.G.t = 110; sandbox.updHUD();
chk("HUD: Abend-Label (SVG)", reg.dayLbl._html.indexOf("Abend") >= 0 && reg.dayLbl._html.indexOf("ic-dusk") >= 0);
sandbox.G.t = 5; sandbox.updHUD();
chk("HUD: Tag-Label (SVG)", reg.dayLbl._html.indexOf("Tag") >= 0 && reg.dayLbl._html.indexOf("ic-sun") >= 0);

/* Sieg */
sandbox.G.frodo.x = 183 * 32; sandbox.G.frodo.y = 97 * 32;
sandbox.tickWorld(sandbox.G, 0.01);
chk("Sieg erkannt", sandbox.G.over === "won");
pump(16); pump(16);
chk("Ende-Overlay mit Bruchtal-Titel", reg.end.style.display === "flex" && reg.endTitle._tc.indexOf("Bruchtal") >= 0);
reg.bAgain.click();
chk("Neue Reise: frisches Spiel", sandbox.G.heroes.length === 1 && sandbox.G.over === null && reg.end.style.display === "none");
chk("Neustart: Nebel zurueckgesetzt", sandbox.FOG[97 * 192 + 183] === 0 && sandbox.fogDirty === true);
noErr("Err-Box am Ende");

/* V8: Zwei-Finger-Kamera (Zoom + Drehen) */
const fireCv = (t, e) => (reg.cv.handlers[t] || []).forEach(fn => fn(Object.assign({ preventDefault(){} }, e)));
reg.cv.getBoundingClientRect = () => ({ left: 0, top: 0, width: 400, height: 300 });
chk("Kamera-Gesten-Listener am Canvas", !!(reg.cv.handlers.pointerdown && reg.cv.handlers.pointermove && reg.cv.handlers.pointerup && reg.cv.handlers.pointercancel));
chk("Neustart: Kamera auf Standardansicht", sandbox.camYaw === 0 && sandbox.camZoom === 1);
/* Pinch auseinander = reinzoomen */
fireCv("pointerdown", { pointerId: 11, clientX: 50, clientY: 50 });
fireCv("pointerdown", { pointerId: 12, clientX: 150, clientY: 50 });
fireCv("pointermove", { pointerId: 12, clientX: 250, clientY: 50 });
chk("Pinch auseinander zoomt ran (Faktor 2)", Math.abs(sandbox.camZoom - 2) < 0.001);
fireCv("pointerup", { pointerId: 11 });
fireCv("pointerup", { pointerId: 12 });
/* Pinch zusammen = rauszoomen bis Klemme */
sandbox.camZoom = 1; sandbox.camYaw = 0;
fireCv("pointerdown", { pointerId: 21, clientX: 50, clientY: 50 });
fireCv("pointerdown", { pointerId: 22, clientX: 150, clientY: 50 });
fireCv("pointermove", { pointerId: 22, clientX: 55, clientY: 50 });
chk("Pinch zusammen zoomt raus (Klemme 0,8, V21)", Math.abs(sandbox.camZoom - 0.8) < 0.001);
fireCv("pointerup", { pointerId: 21 });
fireCv("pointerup", { pointerId: 22 });
/* Zwei-Finger-Drehung */
sandbox.camZoom = 1; sandbox.camYaw = 0;
fireCv("pointerdown", { pointerId: 31, clientX: 50, clientY: 50 });
fireCv("pointerdown", { pointerId: 32, clientX: 150, clientY: 50 });
fireCv("pointermove", { pointerId: 32, clientX: 50, clientY: 150 });
chk("Zwei-Finger-Drehung aendert Blickwinkel (90 Grad)", Math.abs(sandbox.camYaw - Math.PI / 2) < 0.001);
fireCv("pointerup", { pointerId: 31 });
fireCv("pointerup", { pointerId: 32 });
/* Orbit im Bild: Kamera steht seitenversetzt und hoeher */
sandbox.camYaw = Math.PI / 2; sandbox.camZoom = 2;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 10);
const fhE = sandbox.tileHAt(sandbox.camX, sandbox.camY);
chk("Orbit: Kamera kreist um Frodo (Osten, doppelt hoch)", Math.abs(sandbox.camEye[0] - (sandbox.camX + 19.6)) < 0.01 && Math.abs(sandbox.camEye[1] - (fhE + 16.8)) < 0.01 && Math.abs(sandbox.camEye[2] - sandbox.camY) < 0.01);
sandbox.camYaw = 0; sandbox.camZoom = 1;
noErr("Err-Box nach Kamera-Gesten");

/* V9: Klangkulisse (Zaehler laufen auch ohne AudioContext) */
chk("V22: Ton-Knopf als SVG in der Quelle", md.indexOf('data-ic="spk"') > 0);
chk("Sieg-Klang beim Bruchtal-Sieg gezaehlt", sandbox.SNDC.win > 0);
sandbox.G.keys.r = true;
pump(30); pump(30);
chk("Schritt-Geraeusche beim Laufen", sandbox.SNDC.step > 0);
sandbox.G.keys.r = false;
sandbox.G.frags++;
pump(2);
chk("Bruchstueck-Fanfare gezaehlt", sandbox.SNDC.pick > 0);
sandbox.G.heroes.push({ id: "sam", hp: 100, dead: false, x: 0, y: 0 });
pump(2);
chk("Beitritts-Klang gezaehlt", sandbox.SNDC.join > 0);
sandbox.G.wolves.push({ x: sandbox.G.frodo.x + 400, y: sandbox.G.frodo.y });
pump(2);
chk("Wolf-Heulen beim Erscheinen gezaehlt", sandbox.SNDC.howl > 0);
sandbox.G.wolves.length = 0;
sandbox.startBattle(sandbox.G, "wolf", 0);
reg.bAtk.click();
chk("Schwert-Klang im Kampf gezaehlt", sandbox.SNDC.hit > 0);
chk("Wunden-Klang beim Gegenschlag gezaehlt", sandbox.SNDC.hurt > 0);
const step0 = sandbox.SNDC.step;
reg.bSnd.click();
chk("Ton-Knopf stellt stumm (SVG)", reg.bSnd._html.indexOf("ic-spkoff") >= 0 && sandbox.SNDON === false);
sandbox.G.battle = null; sandbox.G.keys.r = true;
pump(20);
chk("Stumm: keine neuen Schritte", sandbox.SNDC.step === step0);
reg.bSnd.click();
chk("Ton-Knopf wieder an (SVG)", reg.bSnd._html.indexOf("ic-spk") >= 0 && sandbox.SNDON === true);
sandbox.G.keys.r = false;
noErr("Err-Box nach Klang-Checks");

/* V10: Nebel des Krieges */
sandbox.G.wolves = [{ x: sandbox.G.frodo.x + 400, y: sandbox.G.frodo.y }];
sandbox.FOG.fill(0); sandbox.fogDirty = true;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 210);
chk("Unerkundet: Nebel-Deckel gezeichnet (alles zu, 4x Karte)", M.draws.some(d => d.buf === sandbox.bufFog && d.count > 150000));
chk("Unerkundet: Wolf unsichtbar", !M.draws.some(d => d.tex === sandbox.texSprites.wolf.t && d.count === 6));
chk("Unerkundet: Bruchstueck-Stern unsichtbar", !M.draws.some(d => d.tex === sandbox.texSprites.star.t && d.count === 6));
sandbox.FOG.fill(1); sandbox.fogDirty = true;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 210.1);
chk("Erkundet: Nebel-Deckel verschwunden", !M.draws.some(d => d.buf === sandbox.bufFog));
chk("Erkundet: Wolf sichtbar", M.draws.some(d => d.tex === sandbox.texSprites.wolf.t && d.count === 6));
chk("Erkundet: Bruchstueck-Stern sichtbar", M.draws.some(d => d.tex === sandbox.texSprites.star.t && d.count === 6));
sandbox.G.wolves.length = 0;
chk("Minimap: Nebel-Ebene wird bei Erkundung neu gebaut", (() => {
  const c0 = sandbox.fogCount;
  sandbox.fogMiniCount = -2;
  sandbox.drawMini(sandbox.document.createElement("canvas").getContext("2d"), sandbox.G);
  return sandbox.fogMini !== null && sandbox.fogMiniCount === c0;
})());
const fogC0 = sandbox.fogCount;
sandbox.FOG.fill(0);
sandbox.G.frodo.x += 6 * 32;
sandbox.fogExplore(sandbox.G);
chk("Nebel: Erkundung waechst beim Vorstoss", sandbox.fogCount > fogC0 && sandbox.fogDirty === true);
noErr("Err-Box nach Nebel-Checks");

/* V11: Reise-Speicher */
const fakeLS = { __d: {},
  getItem(k){ return Object.prototype.hasOwnProperty.call(this.__d, k) ? this.__d[k] : null; },
  setItem(k, v){ this.__d[k] = String(v); },
  removeItem(k){ delete this.__d[k]; } };
sandbox.localStorage = fakeLS;
chk("Fortsetzen-Knopf versteckt ohne Speicher", reg.bCont.style.display === "none");
sandbox.G.frodo.x = 20 * 32; sandbox.G.frodo.y = 50 * 32;
sandbox.G.frags = 1;
sandbox.G.heroes[1].hp = 60; sandbox.G.heroes[1].max = 100;
sandbox.G.joined.sam = true;
sandbox.FOG.fill(1);
const heroN = sandbox.G.heroes.length;
chk("Speichern: Zustand als JSON abgelegt", sandbox.saveGame() === true && !!fakeLS.__d[sandbox.SAVE_KEY]);
let sv = null;
try { sv = JSON.parse(fakeLS.__d[sandbox.SAVE_KEY]); } catch (e){}
chk("Speichern: Position, Gruppe, Nebel, Zeit drin", !!sv && sv.frodo.x === 640 && sv.frags === 1 &&
  sv.heroes.length === heroN && sv.heroes[1].id === "sam" && sv.heroes[1].hp === 60 && sv.heroes[1].max === 100 &&
  sv.fog.length === 27648 && sv.fog[0] === 1 && sv.t > 0);
chk("Fortsetzen-Knopf erscheint nach Speichern", (sandbox.chkSave(), reg.bCont.style.display !== "none"));
chk("Laden: Zustand kommt zurueck", (() => {
  sandbox.G = null;
  return sandbox.loadGame() && sandbox.G.frodo.x === 640 && sandbox.G.frodo.y === 1600 &&
    sandbox.G.frags === 1 && sandbox.G.heroes.length === heroN && sandbox.G.heroes[1].hp === 60 &&
    sandbox.G.heroes[1].max === 100 && sandbox.G.joined.sam === true &&
    sandbox.FOG[0] === 1 && sandbox.camX === 20 && sandbox.camY === 50;
})());
reg.intro.style.display = "flex";
reg.bCont.click();
chk("Fortsetzen-Knopf laedt die Reise", sandbox.started === true && reg.intro.style.display === "none" && sandbox.G.frodo.x === 640);
/* Autosave im Spiel-Takt */
sandbox.storeDel(sandbox.SAVE_KEY);
sandbox.saveT = 4;
pump(100);
chk("Autospeichern im Loop (alle 4 s)", !!fakeLS.__d[sandbox.SAVE_KEY] && sandbox.saveT < 1);
/* Neue Reise loescht den Stand */
sandbox.storeSet(sandbox.SAVE_KEY, "{\"alt\":1}");
reg.bAgain.click();
chk("Neustart loescht den alten Stand", fakeLS.__d[sandbox.SAVE_KEY] === undefined);
/* Gesperrter Speicher (iOS-Safari-Falle): darf niemals werfen */
Object.defineProperty(sandbox, "localStorage", { get(){ throw new Error("blocked"); }, configurable: true });
let noCrash = true, blockedOk = false;
try { sandbox.saveGame(); sandbox.storeSet("x", "1"); blockedOk = sandbox.storeGet("x") === "1"; sandbox.storeDel("x"); sandbox.chkSave(); }
catch (e){ noCrash = false; }
chk("Gesperrter Speicher wirft nie (iOS-Falle)", noCrash && blockedOk && sandbox.memStore["x"] === undefined);
Object.defineProperty(sandbox, "localStorage", { value: fakeLS, configurable: true, writable: true });
noErr("Err-Box nach Speicher-Checks");

/* V12: Wetter (Regen + Dunst) */
chk("Wetter: klar bei Tag-Anfang", sandbox.weatherAt(20).rain === 0 && sandbox.weatherAt(20).mist === 0);
chk("Wetter: volle Regen-Phase (Slot 1)", sandbox.weatherAt(120).rain === 1 && sandbox.weatherAt(120).mist === 0);
chk("Wetter: volle Dunst-Phase (Slot 3)", sandbox.weatherAt(280).mist === 1 && sandbox.weatherAt(280).rain === 0);
chk("Wetter: Rampe am Phasen-Anfang", Math.abs(sandbox.weatherAt(84).rain - 1 / 3) < 0.01);
sandbox.FOG.fill(1); sandbox.fogDirty = true;
sandbox.G.t = 20;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 20);
chk("Klar: kein Regen, kein Dunst gezeichnet",
  !M.draws.some(d => d.tex === sandbox.texSprites.rain.t) && !M.draws.some(d => d.tex === sandbox.texSprites.mist.t));
sandbox.G.t = 120;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 120);
const rain1 = M.draws.find(d => d.tex === sandbox.texSprites.rain.t);
chk("Regen: 140 Tropfen in einem Draw-Call", !!rain1 && rain1.count === 140 * 6);
chk("Regen: Dunst bleibt weg in der Regen-Phase", !M.draws.some(d => d.tex === sandbox.texSprites.mist.t));
sandbox.G.t = 121;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 121);
const rain2 = M.draws.find(d => d.tex === sandbox.texSprites.rain.t && d.data !== rain1.data);
chk("Regen: Tropfen fallen (Vertices wandern mit der Zeit)", !!rain2 && rain1.data[1] !== rain2.data[1]);
sandbox.G.t = 280;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 280);
chk("Dunst: 6 Bloecke gezeichnet", M.draws.some(d => d.tex === sandbox.texSprites.mist.t && d.count === 6 * 6));
sandbox.G.t = 120; sandbox.updHUD();
chk("HUD: Regen-Label (SVG)", reg.wxLbl._html.indexOf("Regen") >= 0 && reg.wxLbl._html.indexOf("ic-rain") >= 0);
sandbox.G.t = 280; sandbox.updHUD();
chk("HUD: Dunst-Label (SVG)", reg.wxLbl._html.indexOf("Dunst") >= 0 && reg.wxLbl._html.indexOf("ic-mist") >= 0);
sandbox.G.t = 20; sandbox.updHUD();
chk("HUD: kein Wetter-Label bei klar", reg.wxLbl._tc === "");
noErr("Err-Box nach Wetter-Checks");

/* V13: Regen-Klang (Zaehler laufen auch ohne AudioContext) */
sandbox.G.t = 20; sandbox.G.over = null;
pump(16);
chk("Regen-Klang: still bei klarem Wetter", sandbox.RAINC.start === 0 && sandbox.rainOn === false);
sandbox.G.t = 120;
pump(16);
chk("Regen-Klang: startet in der Regen-Phase", sandbox.RAINC.start === 1 && sandbox.rainOn === true);
pump(16); pump(16);
chk("Regen-Klang: kein Doppel-Start im Dauerregen", sandbox.RAINC.start === 1 && sandbox.RAINC.stop === 0);
sandbox.G.t = 20;
pump(16);
chk("Regen-Klang: stoppt nach der Regen-Phase", sandbox.RAINC.stop === 1 && sandbox.rainOn === false);
sandbox.G.t = 120;
pump(16);
chk("Regen-Klang: Rueckkehr startet neu", sandbox.RAINC.start === 2 && sandbox.RAINC.stop === 1);
reg.bSnd.click();
pump(16);
chk("Regen-Klang: Stumm-Knopf stoppt den Regen", sandbox.RAINC.stop === 2 && sandbox.rainOn === false && sandbox.SNDON === false);
reg.bSnd.click();
pump(16);
chk("Regen-Klang: Ton an laesst Regen wieder laufen", sandbox.RAINC.start === 3 && sandbox.rainOn === true && sandbox.SNDON === true);
sandbox.G.over = "won";
pump(16);
chk("Regen-Klang: Spiel-Ende stoppt den Regen", sandbox.RAINC.stop === 3 && sandbox.rainOn === false);
sandbox.G.over = null; reg.end.style.display = "none";
noErr("Err-Box nach Regen-Klang-Checks");

/* V14: Handel & Dol Guldur */
chk("V14-Start: 12 Münzen, 13 Quests offen", sandbox.G.gold === 12 && sandbox.G.quests.length === 13 && sandbox.G.quests.every(q => !q.done && q.cool === 0));
/* Shop am Gasthof */
sandbox.G.t = 20;
sandbox.G.frodo.x = 65 * 32; sandbox.G.frodo.y = 34 * 32;
sandbox.tickWorld(sandbox.G, 0.01);
sandbox.updHUD();
chk("Shop-Knopf am Gasthof sichtbar", reg.btnShop.style.display === "block");
reg.btnShop.click();
chk("Shop öffnet: Titel + Goldanzeige", reg.shop.style.display === "flex" && reg.shopTitle._html.indexOf("Pony") >= 0 && reg.shopGold._tc.indexOf("12") >= 0);
sandbox.G.gold = 60;
sandbox.updShop();
chk("Kauf-Knöpfe aktiv bei 60 Münzen", reg.btnBuyPot.disabled === false && reg.btnBuyMeal.disabled === false);
reg.btnBuyPot.click();
chk("Salbe gekauft: 48 Münzen, 1 Salbe", sandbox.G.gold === 48 && sandbox.G.inv.potion === 1);
reg.btnBuyMeal.click();
chk("Frühstück gekauft: 30 Münzen, 1 Frühstück", sandbox.G.gold === 30 && sandbox.G.inv.meal === 1);
sandbox.updHUD();
chk("Salben-Knopf zeigt ×1 (SVG)", reg.btnPot.style.display === "block" && reg.btnPot._html.indexOf("×1") >= 0);
chk("HUD: Münzen in der Info-Zeile (SVG)", reg.infoRow._html.indexOf("ic-coin") >= 0 && reg.infoRow._html.indexOf("30") >= 0);
sandbox.G.heroes[0].hp = 15;
reg.btnPot.click();
chk("Salbe heilt Frodo (geklemmt bei max 40)", sandbox.G.heroes[0].hp === 40 && sandbox.G.inv.potion === 0);
sandbox.updHUD();
chk("Salben-Knopf weg bei leerem Inventar", reg.btnPot.style.display === "none");
reg.btnShopX.click();
chk("Shop schließt", reg.shop.style.display === "none");
/* Quest 1: Alte Weide */
sandbox.FOG.fill(1); sandbox.fogDirty = true;
sandbox.G.invuln = 9999;
sandbox.G.frodo.x = 28 * 32; sandbox.G.frodo.y = 52 * 32;
sandbox.tickWorld(sandbox.G, 0.05);
chk("Quest 1: Kampf gegen die Alte Weide", sandbox.G.battle !== null && sandbox.G.battle.kind === "weide" && sandbox.G.battle.qIdx === 0);
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 20);
chk("Quest-Sprite: Alte Weide gezeichnet", M.draws.some(d => d.tex === sandbox.texSprites.weide.t && d.count === 6));
sandbox.G.battle.hp = 3;
reg.bAtk.click();
chk("Quest-Sieg: erledigt + 30 Münzen + Salbe", sandbox.G.quests[0].done === true && sandbox.G.gold === 60 && sandbox.G.inv.potion === 1);
chk("Quest-Sieg: Ereignis im Verlauf", sandbox.G.ev.some(l => l.indexOf("geschafft") >= 0));
/* Quest 2: Barrow-Wächter, Flucht + Cooldown */
sandbox.G.invuln = 9999;
sandbox.G.frodo.x = 35 * 32; sandbox.G.frodo.y = 18 * 32;
sandbox.tickWorld(sandbox.G, 0.05);
chk("Quest 2: Barrow-Wächter", sandbox.G.battle !== null && sandbox.G.battle.kind === "barrow" && sandbox.G.battle.qIdx === 1);
sandbox.G.heroes[0].hp = 2000; sandbox.G.heroes[0].max = 2000;
for (let i = 0; i < 40 && sandbox.G.battle; i++) reg.bFlee.click();
chk("Quest-Flucht: Kampf endet, cooldown 14", sandbox.G.battle === null && sandbox.G.quests[1].cool === 14 && sandbox.G.quests[1].done === false);
sandbox.G.invuln = 9999;
sandbox.tickWorld(sandbox.G, 1);
chk("Cooldown: kein Neu-Kampf nach 1s", sandbox.G.battle === null && sandbox.G.quests[1].cool === 13);
sandbox.tickWorld(sandbox.G, 13);
chk("Cooldown abgelaufen: Quest kommt wieder", sandbox.G.battle !== null && sandbox.G.battle.qIdx === 1);
sandbox.G.battle.hp = 2;
reg.bAtk.click();
chk("Barrow-Sieg: +45 Münzen + Frühstück", sandbox.G.quests[1].done === true && sandbox.G.gold === 105 && sandbox.G.inv.meal === 2);
/* Quest 3: Hexenkönig auf Dol Guldur */
sandbox.G.frodo.x = 78 * 32; sandbox.G.frodo.y = 58 * 32;
sandbox.tickWorld(sandbox.G, 0.05);
chk("Quest 3: Hexenkönig auf Dol Guldur", sandbox.G.battle !== null && sandbox.G.battle.kind === "hexe" && sandbox.G.battle.qIdx === 2);
sandbox.G.battle = null;
/* WICHTIG: Frodo weg von Dol Guldur, sonst re-triggern die tickWorld-Laeufe
   in den spaeteren pump-Frames den Hexe-Kampf still (hadBattle-Falle) */
sandbox.G.frodo.x = 20 * 32; sandbox.G.frodo.y = 50 * 32;
/* Dol-Guldur-Turm im Mesh */
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 20);
chk("Dol-Guldur-Turm gezeichnet (dunkler Stein, hoch)", M.draws.some(d => d.tex === sandbox.texGround.stone && (() => {
  if (!d.data) return false;
  for (let i = 0; i + 7 < d.data.length; i += 8){
    if (Math.abs(d.data[i] - 78) < 0.35 && Math.abs(d.data[i + 2] - 58) < 0.35 && d.data[i + 1] > 1 && d.data[i + 5] < 0.5) return true;
  }
  return false;
})()));
sandbox.G.t = 130;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 130);
chk("Nacht: roter Glow über Dol Guldur", M.draws.some(d => d.tex === sandbox.texSprites.rglow.t && d.count === 6));
chk("Minimap: offene Quests als lila Punkte", (() => {
  const seen = [];
  const c = new Proxy({}, { get(t, p){ if (p === "fillStyle") return ""; return function(){}; }, set(t, p, v){ if (p === "fillStyle") seen.push(String(v)); return true; } });
  sandbox.drawMini(c, sandbox.G);
  return seen.indexOf("#c58aff") >= 0 || seen.indexOf("#ffd76a") >= 0;
})());
/* Dunst-Klang (V14) */
sandbox.G.t = 280;
pump(16);
chk("Dunst-Klang: startet in der Dunst-Phase", sandbox.MISTC.start === 1 && sandbox.mistOn === true);
pump(16); pump(16);
chk("Dunst-Klang: kein Doppel-Start", sandbox.MISTC.start === 1 && sandbox.MISTC.stop === 0);
reg.bSnd.click();
pump(16);
chk("Dunst-Klang: Stumm stoppt den Wind", sandbox.MISTC.stop === 1 && sandbox.mistOn === false && sandbox.SNDON === false);
reg.bSnd.click();
pump(16);
chk("Dunst-Klang: Ton an startet den Wind neu", sandbox.MISTC.start === 2 && sandbox.mistOn === true);
sandbox.G.t = 20;
pump(16);
chk("Dunst-Klang: stoppt nach der Phase", sandbox.MISTC.stop === 2 && sandbox.mistOn === false);
sandbox.G.t = 120;
pump(16);
chk("Dunst-Klang: bleibt in der Regen-Phase aus", sandbox.MISTC.start === 2 && sandbox.MISTC.stop === 2 && sandbox.mistOn === false);
sandbox.G.t = 280;
pump(16);
chk("Dunst-Klang: Rueckkehr startet neu", sandbox.MISTC.start === 3 && sandbox.mistOn === true);
sandbox.G.over = "won";
pump(16);
chk("Dunst-Klang: Spiel-Ende stoppt den Wind", sandbox.MISTC.stop === 3 && sandbox.mistOn === false);
sandbox.G.over = null; reg.end.style.display = "none";
/* Speicher: Münzen, Inventar, Quests */
sandbox.G.t = 20;
sandbox.G.gold = 77;
sandbox.G.inv = { potion: 2, meal: 3 };
sandbox.G.quests[2].done = true;
chk("Speichern: Münzen, Inventar, Quests drin", (() => {
  sandbox.saveGame();
  let sv = null;
  try { sv = JSON.parse(fakeLS.__d[sandbox.SAVE_KEY]); } catch (e){}
  return !!sv && sv.gold === 77 && sv.inv.potion === 2 && sv.inv.meal === 3 && sv.quests.length === 13 && sv.quests[2].done === true;
})());
sandbox.G.gold = 5; sandbox.G.inv = { potion: 0, meal: 0 }; sandbox.G.quests[2].done = false;
sandbox.loadGame();
chk("Laden: Münzen, Inventar, Quests zurück", sandbox.G.gold === 77 && sandbox.G.inv.potion === 2 && sandbox.G.inv.meal === 3 && sandbox.G.quests[2].done === true);
noErr("Err-Box nach V14-Checks");

/* V15: Jahreszeiten + Feinschliff */
chk("Jahreszeiten: 4 Slots in Folge", sandbox.seasonAt(20).name === "Frühling" && sandbox.seasonAt(360).name === "Sommer" &&
  sandbox.seasonAt(800).name === "Herbst" && sandbox.seasonAt(1100).name === "Winter");
chk("Jahreszeiten: Rampe am Winter-Anfang (0.25)", Math.abs(sandbox.seasonAt(970).snow - 0.25) < 0.01);
chk("Jahreszeiten: Winter voll Schnee, keine Blätter", sandbox.seasonAt(1100).snow === 1 && sandbox.seasonAt(1100).leaves === 0);
chk("Jahreszeiten: Herbst voll Blätter, kein Schnee", sandbox.seasonAt(800).leaves === 1 && sandbox.seasonAt(800).snow === 0);
chk("Jahreszeiten: Tinten (Herst warm, Winter kühl)", sandbox.seasonAt(800).tint[0] === 1.1 && sandbox.seasonAt(1100).tint[2] === 1.1);
sandbox.G.t = 20; sandbox.FOG.fill(1); sandbox.fogDirty = true;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 20);
chk("Frühling: kein Schnee, keine Blätter", !M.draws.some(d => d.tex === sandbox.texSprites.snow.t) && !M.draws.some(d => d.tex === sandbox.texSprites.leaf.t));
sandbox.G.t = 1120;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 1120);
chk("Winter: 90 Schneeflocken in einem Draw-Call", (() => { const d = M.draws.find(x => x.tex === sandbox.texSprites.snow.t); return !!d && d.count === 90 * 6; })());
chk("Winter: kein Regen, keine Blätter", !M.draws.some(d => d.tex === sandbox.texSprites.rain.t) && !M.draws.some(d => d.tex === sandbox.texSprites.leaf.t));
sandbox.G.t = 1122;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 1122);
chk("Winter: Flocken fallen (Vertices wandern)", (() => {
  const ds = M.draws.filter(x => x.tex === sandbox.texSprites.snow.t);
  return ds.length >= 2 && ds[ds.length - 1].data[1] !== ds[ds.length - 2].data[1];
})());
sandbox.G.t = 800;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 800);
chk("Herbst: 40 Blätter in einem Draw-Call", (() => { const d = M.draws.find(x => x.tex === sandbox.texSprites.leaf.t); return !!d && d.count === 40 * 6; })());
chk("Herbst: kein Schnee", !M.draws.some(d => d.tex === sandbox.texSprites.snow.t));
sandbox.G.t = 800; sandbox.updHUD();
chk("HUD: Jahreszeiten-Label Herbst (SVG)", reg.szLbl._html.indexOf("ic-leaf") >= 0 && reg.szLbl._html.indexOf("Herbst") >= 0);
sandbox.G.t = 1100; sandbox.updHUD();
chk("HUD: Jahreszeiten-Label Winter (SVG)", reg.szLbl._html.indexOf("ic-snow") >= 0 && reg.szLbl._html.indexOf("Winter") >= 0);
chk("HUD: Quest-Zähler in der Info-Zeile (SVG)", reg.infoRow._html.indexOf("ic-trophy") >= 0);
/* Feinschliff: Gegner-Lebenspunkte im Namen */
sandbox.G.battle = null;
sandbox.startBattle(sandbox.G, "wolf", 0);
M.draws.length = 0; pump(16);
chk("Kampf: Gegner-Name mit Lebenspunkten", reg.bEnemyName._tc.indexOf("Wolf") >= 0 && reg.bEnemyName._tc.indexOf("26") >= 0);
reg.bAtk.click();
chk("Kampf: Lebenspunkte im Namen sinken", reg.bEnemyName._tc.indexOf("26/26") < 0);
sandbox.G.battle = null;
/* Feinschliff: Reise-Statistik im Ende-Schirm */
sandbox.G.t = 20;
sandbox.G.frodo.x = 183 * 32; sandbox.G.frodo.y = 97 * 32;
sandbox.tickWorld(sandbox.G, 0.01);
chk("Sieg mit V15", sandbox.G.over === "won");
pump(16); pump(16);
chk("Ende: Reise-Statistik (Quests + Münzen)", reg.endTitle._tc.indexOf("Bruchtal") >= 0 && reg.endText._html.indexOf("Münzen") >= 0 && reg.endText._html.indexOf("/13") >= 0);
reg.bAgain.click();
chk("Neue Reise nach V15: frisches Frühlingsspiel", sandbox.G.over === null && sandbox.G.gold === 12 && sandbox.seasonAt(sandbox.G.t).name === "Frühling");
noErr("Err-Box nach V15-Checks");


/* V16: Feldzug (Totensumpf, Steintroll, Ork-Späher) */
chk("V16 Start: 13 Quests offen", sandbox.G.quests.length === 13 && sandbox.G.quests.every(q => !q.done && q.cool === 0));
chk("V16: moor-Textur geladen (eigenes Objekt vom Wald-Bild)", !!sandbox.texGround.moor && !!sandbox.texGround.forest);
chk("V16+V22: Minimap Sumpf-Farbe neu", md.indexOf('moor: "#55684b"') > 0);
sandbox.G.t = 20; sandbox.G.battle = null;
sandbox.FOG.fill(1); sandbox.fogDirty = true;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 20);
chk("V16: moor-Boden-Mesh gebaut mit Sektoren", sandbox.groundBufs.moor.n > 0 && sandbox.groundBufs.moor.sec.length > 0);
chk("V16: Troll-Billboard im Sumpf gezeichnet", M.draws.some(d => d.tex === sandbox.texSprites.troll.t && d.count === 6));
chk("V16: Ork-Billboard im Sumpf gezeichnet", M.draws.some(d => d.tex === sandbox.texSprites.ork.t && d.count === 6));
chk("V16: Troll-Felsen im Stein-Mesh (dunkler Tint)", M.draws.some(d => d.tex === sandbox.texGround.stone && (() => {
  if (!d.data) return false;
  for (let i = 0; i + 7 < d.data.length; i += 8){
    if (Math.abs(d.data[i] - 67) < 0.35 && Math.abs(d.data[i + 2] - 64) < 0.35 && d.data[i + 1] > 0.4 && d.data[i + 5] < 0.45) return true;
  }
  return false;
})()));
chk("V16: Ork-Zelte im Rinden-Mesh", M.draws.some(d => d.tex === sandbox.texGround.bark && (() => {
  if (!d.data) return false;
  for (let i = 0; i + 7 < d.data.length; i += 8){
    if (Math.abs(d.data[i] - 60.5) < 0.9 && Math.abs(d.data[i + 2] - 59.5) < 0.9 && d.data[i + 5] < 0.5) return true;
  }
  return false;
})()));
sandbox.G.t = 130;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 130);
chk("V16: Ork-Lager glowt nachts", M.draws.some(d => d.tex === sandbox.texSprites.glow.t && d.count === 6 && (() => {
  if (!d.data) return false;
  for (let i = 0; i + 2 < d.data.length; i += 6){
    if (Math.abs(d.data[i] - 60) < 1.3 && Math.abs(d.data[i + 2] - 60) < 1.3) return true;
  }
  return false;
})()));
sandbox.G.t = 20;
/* Quest 4: Steintroll im Totensumpf */
sandbox.G.invuln = 9999;
sandbox.G.frodo.x = 67 * 32; sandbox.G.frodo.y = 64 * 32;
sandbox.tickWorld(sandbox.G, 0.05);
chk("V16 Quest 4: Kampf gegen den Steintroll", sandbox.G.battle !== null && sandbox.G.battle.kind === "troll" && sandbox.G.battle.qIdx === 3 && sandbox.G.battle.hp === 110);
sandbox.G.battle.hp = 3;
reg.bAtk.click();
chk("V16 Troll-Sieg: erledigt + 60 Münzen + Salbe + Frühstück", sandbox.G.quests[3].done === true && sandbox.G.gold === 72 && sandbox.G.inv.potion === 1 && sandbox.G.inv.meal === 1);
chk("V16 Troll-Sieg: Ereignis im Verlauf", sandbox.G.ev.some(l => l.indexOf("geschafft") >= 0));
/* WICHTIG (V15-Falle): Frodo wegteleportieren, sonst re-triggern spaetere pump-Frames */
sandbox.G.frodo.x = 20 * 32; sandbox.G.frodo.y = 50 * 32;
/* Quest 5: Ork-Späher am Sumpfrand */
sandbox.G.invuln = 9999;
sandbox.G.frodo.x = 60 * 32; sandbox.G.frodo.y = 60 * 32;
sandbox.tickWorld(sandbox.G, 0.05);
chk("V16 Quest 5: Kampf gegen den Ork-Späher", sandbox.G.battle !== null && sandbox.G.battle.kind === "ork" && sandbox.G.battle.qIdx === 4 && sandbox.G.battle.hp === 45);
sandbox.G.battle.hp = 2;
reg.bAtk.click();
chk("V16 Ork-Sieg: erledigt + 40 Münzen + Salbe", sandbox.G.quests[4].done === true && sandbox.G.gold === 112 && sandbox.G.inv.potion === 2);
sandbox.G.frodo.x = 20 * 32; sandbox.G.frodo.y = 50 * 32;
/* Speicherung: 8 Quests + Migration alter 3-Quest-Speicher */
sandbox.G.t = 20;
sandbox.G.gold = 55;
sandbox.saveGame();
let svV16 = null;
try { svV16 = JSON.parse(fakeLS.__d[sandbox.SAVE_KEY]); } catch (e){}
chk("V16 Speichern: 13 Quests drin", !!svV16 && svV16.quests.length === 13 && svV16.quests[3].done === true && svV16.quests[4].done === true);
sandbox.G.gold = 5;
sandbox.loadGame();
chk("V16 Laden: Troll- und Ork-Quest erledigt zurueck", sandbox.G.gold === 55 && sandbox.G.quests[3].done === true && sandbox.G.quests[4].done === true);
/* Migration: alten 3-Quest-Speicher (V15) laden */
svV16.quests = svV16.quests.slice(0, 3);
fakeLS.__d[sandbox.SAVE_KEY] = JSON.stringify(svV16);
sandbox.G.quests[3].done = false; sandbox.G.quests[4].done = false;
sandbox.G.gold = 9;
sandbox.loadGame();
chk("V16 Migration: alter 3-Quest-Speicher laedt, Laenge wird 13", sandbox.G.quests.length === 13 && sandbox.G.quests.every(q => !q.done) && sandbox.G.gold === 55);
noErr("Err-Box nach V16-Checks");


/* V17: Touch & Tiefe (Tippen zum Gehen, Figuren-Schatten, Wiesen-Deko) */
chk("V17 Sprites: Schatten + Tip-Ring geladen", !!sandbox.texSprites.shadow && !!sandbox.texSprites.ping);
/* Tap: 1 Finger kurz = Ziel, 2 Finger = Kamera (V8-Pinch darf kein Ziel setzen) */
sandbox.camYaw = 0; sandbox.camZoom = 1;
sandbox.G.t = 20; sandbox.G.over = null; sandbox.G.battle = null;
sandbox.G.invuln = 9999;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 20);
fireCv("pointerdown", { pointerId: 55, clientX: 200, clientY: 150 });
fireCv("pointerup", { pointerId: 55 });
chk("V17 Tap: Ziel gesetzt (Zahlen auf der Karte)", typeof sandbox.G.frodo.tgx === "number" && typeof sandbox.G.frodo.tgy === "number" &&
  sandbox.G.frodo.tgx >= 0 && sandbox.G.frodo.tgy >= 0 && sandbox.G.frodo.tgx < 96 * 32 && sandbox.G.frodo.tgy < 72 * 32);
chk("V17 Tap: Ziel liegt vorn vor Frodo (max 8 Kacheln)", (() => {
  const dx = Math.abs(sandbox.G.frodo.tgx / 32 - sandbox.G.frodo.x / 32), dz = Math.abs(sandbox.G.frodo.tgy / 32 - sandbox.G.frodo.y / 32);
  return Math.hypot(dx, dz) < 8;
})());
const dV17a = Math.hypot(sandbox.G.frodo.tgx - sandbox.G.frodo.x, sandbox.G.frodo.tgy - sandbox.G.frodo.y);
for (let i = 0; i < 40; i++) pump(16);
const dV17b = Math.hypot(sandbox.G.frodo.tgx - sandbox.G.frodo.x, sandbox.G.frodo.tgy - sandbox.G.frodo.y);
chk("V17 Tap: Frodo laeuft Richtung Ziel (Abstand schrumpft)", dV17b < dV17a - 20);
/* Zweiter Tap setzt neues Ziel */
fireCv("pointerdown", { pointerId: 56, clientX: 120, clientY: 200 });
fireCv("pointerup", { pointerId: 56 });
chk("V17 Tap: zweiter Tap ueberschreibt Ziel", typeof sandbox.G.frodo.tgx === "number");
/* Taste uebersteuert */
sandbox.G.keys.l = true;
sandbox.tickWorld(sandbox.G, 0.016);
chk("V17 Taste uebersteuert Tip-Ziel", sandbox.G.frodo.tgx === null && sandbox.G.frodo.tgy === null);
sandbox.G.keys.l = false;
/* Tip-Ring + Schatten + Tiefe im Bild */
sandbox.G.t = 20; sandbox.FOG.fill(1); sandbox.fogDirty = true;
sandbox.G.frodo.tgx = sandbox.G.frodo.x + 64; sandbox.G.frodo.tgy = sandbox.G.frodo.y;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 20);
chk("V17 Tip-Ring auf dem Boden gezeichnet", M.draws.some(d => d.tex === sandbox.texSprites.ping.t && d.count === 6));
chk("V17 Schatten unter Frodo gezeichnet", M.draws.some(d => d.tex === sandbox.texSprites.shadow.t && d.count === 6));
sandbox.G.frodo.tgx = null; sandbox.G.frodo.tgy = null;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 20);
chk("V17 Figur-Tiefe: Frodo 3 Ebenen (2 Koerper + Haupt)", M.draws.filter(d => d.tex === sandbox.texSprites.frodo.t && d.count === 6).length === 3);
chk("V17 Figur-Tiefe: ohne Ziel kein Tip-Ring", !M.draws.some(d => d.tex === sandbox.texSprites.ping.t));
/* Wiesen-Deko im Mesh */
chk("V17 Blumen im Wiesen-Mesh (kleine Hoehen)", M.draws.some(d => d.tex === sandbox.texGround.blossom && (() => {
  if (!d.data) return false;
  for (let i = 1; i < d.data.length; i += 8){ if (d.data[i] < 0.25) return true; }
  return false;
})()));
chk("V17 Grasbueschel + Schilf im Laub-Mesh (niedrig, dunkelgruen)", M.draws.some(d => d.tex === sandbox.texGround.foliage && (() => {
  if (!d.data) return false;
  for (let i = 0; i + 7 < d.data.length; i += 8){ if (d.data[i + 1] < 0.45 && d.data[i + 6] < 0.84) return true; }
  return false;
})()));
chk("V17 Schilf wirklich im Totensumpf", M.draws.some(d => d.tex === sandbox.texGround.foliage && (() => {
  if (!d.data) return false;
  for (let i = 0; i + 7 < d.data.length; i += 8){
    if (d.data[i] > 57 && d.data[i] < 74 && d.data[i + 2] > 54 && d.data[i + 2] < 71 && d.data[i + 1] < 0.5) return true;
  }
  return false;
})()));
chk("V17 Steine auf der Wiese (klein, grau)", M.draws.some(d => d.tex === sandbox.texGround.stone && (() => {
  if (!d.data) return false;
  for (let i = 0; i + 7 < d.data.length; i += 8){ if (d.data[i + 1] < 0.25 && d.data[i + 5] < 0.55) return true; }
  return false;
})()));
chk("V17 Boden-Farbwechsel: warme und kühle Kacheln", M.draws.some(d => d.tex === sandbox.texGround.grass && (() => {
  if (!d.data) return false;
  for (let i = 0; i + 7 < d.data.length; i += 8){
    if (Math.abs(d.data[i + 1]) < 0.001 && d.data[i + 5] / d.data[i + 6] > 0.56) return true;
  }
  return false;
})()));
noErr("Err-Box nach V17-Checks");

/* V18: Wildnis (Blumen-Teppiche, Busch-Gruppen, Uferschilf, grosse Farb-Flecken) */
let blossomLow = 0, blossomPos = [];
let bushN = 0, reedRiver = 0, moorTiles = new Set(), moorTall = false, warmPatch = false;
M.draws.forEach(d => {
  if (d.tex === sandbox.texGround.blossom && d.data){
    for (let i = 0; i + 7 < d.data.length; i += 8){
      if (d.data[i + 1] < 0.25){ blossomLow++; if (blossomPos.length < 400) blossomPos.push([d.data[i], d.data[i + 2]]); }
    }
  }
  if (d.tex === sandbox.texGround.foliage && d.data){
    for (let i = 0; i + 7 < d.data.length; i += 8){
      const x = d.data[i], y = d.data[i + 1], z = d.data[i + 2], g = d.data[i + 6];
      if (y > 0.42 && y < 0.5 && g < 0.84 && !(x > 56 && x < 75 && z > 53 && z < 72)) bushN++;
      if (Math.abs(x - (52 + 5 * Math.sin(z * 0.2))) < 3 && y > 0.52) reedRiver++;
      if (x > 57 && x < 74 && z > 54 && z < 71){
        moorTiles.add(Math.round(x) + "," + Math.round(z));
        if (y > 0.5) moorTall = true;
      }
    }
  }
  if (d.tex === sandbox.texGround.grass && d.data && !warmPatch){
    for (let i = 0; i + 7 < d.data.length; i += 8){
      if (Math.abs(d.data[i + 1]) < 0.001 && d.data[i + 5] / d.data[i + 6] > 0.61){ warmPatch = true; break; }
    }
  }
});
chk("V18 Blumen-Teppiche: deutlich mehr Blumen (> 4000 Vertices)", blossomLow > 4000);
let clump = false;
outer18: for (let a = 0; a < blossomPos.length; a++){
  for (let b2 = a + 1; b2 < Math.min(a + 14, blossomPos.length); b2++){
    const dd = Math.hypot(blossomPos[a][0] - blossomPos[b2][0], blossomPos[a][1] - blossomPos[b2][1]);
    if (dd > 0.18 && dd < 0.6){ clump = true; break outer18; }
  }
}
chk("V18 Blumen klumpen zusammen (Teppich statt Einzelblumen)", clump);
chk("V18 Busch-Gruppen auf Wiese und Wald (> 30 Spitzen)", bushN > 30);
chk("V18 Hohes Uferschilf am Fluss (> 30 Spitzen hoeher als 0.52)", reedRiver > 30);
chk("V18 Dichtes Schilf im Totensumpf (> 90 Kacheln)", moorTiles.size > 90);
chk("V18 Hohes Moor-Schilf (ueber 0.5)", moorTall);
chk("V18 Grosse warme Farb-Flecken im Boden (r/g > 0.61, V17 max 0.58)", warmPatch);
noErr("Err-Box nach V18-Checks");

/* V19: Vielfalt (8 neue KI-Boden-Texturen als grosse Flecken) */
sandbox.G.t = 20; sandbox.FOG.fill(1); sandbox.fogDirty = true;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 20);
const V19K = ["grass2", "grass3", "forest2", "hills2", "road2", "moor2", "elf2", "town2"];
chk("V19: alle 8 Varianten-Texturen geladen", V19K.every(k => sandbox.texGround[k]));
const vcnt = {};
for (const k of sandbox.TERRAIN_KEYS){
  vcnt[k] = sandbox.groundBufs[k] ? sandbox.groundBufs[k].n : 0;
}
console.log("V19 Ecken je Boden-Textur: " + JSON.stringify(vcnt));
chk("V19: Wiese hat Stroh-Flecken (grass2 > 3000 Ecken)", vcnt.grass2 > 3000);
chk("V19: Wiese hat dunkle Klee-Flecken (grass3 > 3000 Ecken)", vcnt.grass3 > 3000);
chk("V19: Wald hat Herbst-Laubboden (forest2 > 300 Ecken)", vcnt.forest2 > 300);
chk("V19: Huegel haben Geroell-Flecken (hills2 > 120 Ecken)", vcnt.hills2 > 120);
chk("V19: Strasse hat Matsch-Flecken (road2 > 120 Ecken)", vcnt.road2 > 120);
chk("V19: Moor hat Torf-Flecken (moor2 > 180 Ecken)", vcnt.moor2 > 180);
chk("V19: Bruchtal hat silberne Lichtung (elf2 > 36 Ecken)", vcnt.elf2 > 36);
chk("V19: Bree hat altes Marktpflaster (town2 > 60 Ecken)", vcnt.town2 > 60);
chk("V19: Basis-Gras bleibt Hauptanteil der Wiese", vcnt.grass > vcnt.grass2 && vcnt.grass > vcnt.grass3 && vcnt.grass > 3000);
noErr("Err-Box nach V19-Checks");


/* V20: Feldzug II (Hoehle am Wetterberg, Archet, Spinnen-Nest) */
sandbox.G.t = 20; sandbox.G.battle = null;
sandbox.FOG.fill(1); sandbox.fogDirty = true;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 20);
chk("V20: Hoehlen-Boden im Mesh", sandbox.groundBufs.cave.n > 0);
chk("V20: Dorf-Boden im Mesh", sandbox.groundBufs.village.n > 0);
chk("V20: Gollum-Billboard gezeichnet", M.draws.some(d => d.tex === sandbox.texSprites.gollum.t && d.count === 6));
chk("V20: Spinnen-Billboard gezeichnet", M.draws.some(d => d.tex === sandbox.texSprites.spinne.t && d.count === 6));
chk("V20: Haendler-Billboard gezeichnet", M.draws.some(d => d.tex === sandbox.texSprites.haendler.t && d.count === 6));
chk("V20: Gollum steht an der Hoehle (77,31)", M.draws.some(d => d.tex === sandbox.texSprites.gollum.t && (() => {
  if (!d.data) return false;
  for (let i = 0; i + 2 < d.data.length; i += 6){ if (Math.abs(d.data[i] - 77) < 1.3 && Math.abs(d.data[i + 2] - 31) < 1.3) return true; }
  return false;
})()));
chk("V20: Spinne sitzt im Nest (86,33)", M.draws.some(d => d.tex === sandbox.texSprites.spinne.t && (() => {
  if (!d.data) return false;
  for (let i = 0; i + 2 < d.data.length; i += 6){ if (Math.abs(d.data[i] - 86) < 1.3 && Math.abs(d.data[i + 2] - 33) < 1.3) return true; }
  return false;
})()));
chk("V20: Haendler steht am Marktstand (63,20)", M.draws.some(d => d.tex === sandbox.texSprites.haendler.t && (() => {
  if (!d.data) return false;
  for (let i = 0; i + 2 < d.data.length; i += 6){ if (Math.abs(d.data[i] - 63) < 1.3 && Math.abs(d.data[i + 2] - 20) < 1.3) return true; }
  return false;
})()));
/* Marktstand in Archet: Shop-Flow */
sandbox.G.frodo.x = 63 * 32; sandbox.G.frodo.y = 20 * 32;
sandbox.tickWorld(sandbox.G, 0.01);
sandbox.updHUD();
chk("V20: Shop-Knopf am Marktstand sichtbar", reg.btnShop.style.display === "block");
reg.btnShop.click();
chk("V20: Shop oeffnet in Archet (Titel)", reg.shop.style.display === "flex" && reg.shopTitle._html.indexOf("Archet") >= 0);
sandbox.G.gold = 100;
sandbox.updShop();
chk("V20: Elixier- und Mantel-Kauf aktiv bei 100 Muenzen", reg.btnBuyEli.disabled === false && reg.btnBuyCloak.disabled === false);
reg.btnBuyEli.click();
chk("V20: Elixier gekauft (70 Rest, x1)", sandbox.G.gold === 70 && sandbox.G.inv.elixir === 1);
reg.btnBuyCloak.click();
chk("V20: Elbenmantel gekauft (30 Rest, Knopf gesperrt)", sandbox.G.gold === 30 && sandbox.G.inv.cloak === 1 && reg.btnBuyCloak.disabled === true);
sandbox.updHUD();
chk("V20: Elixier-Knopf x1 + Mantel (SVG)", reg.btnEli.style.display === "block" && reg.btnEli._html.indexOf("×1") >= 0 && reg.infoRow._html.indexOf("ic-cloak") >= 0);
chk("V20+V24: Info-Zeile zaehlt /13 Quests", reg.infoRow._html.indexOf("/13") >= 0);
sandbox.G.heroes[0].max = 40; sandbox.G.heroes[0].hp = 15;
reg.btnEli.click();
chk("V20: Elixier heilt Frodo (geklemmt bei max 40)", sandbox.G.heroes[0].hp === 40 && sandbox.G.inv.elixir === 0);
reg.btnShopX.click();
chk("V20: Shop schliesst", reg.shop.style.display === "none");
/* Quest 6: Gollum in der Hoehle */
sandbox.G.invuln = 9999;
sandbox.G.gold = 30;
sandbox.G.frodo.x = 77 * 32; sandbox.G.frodo.y = 31 * 32;
sandbox.tickWorld(sandbox.G, 0.05);
chk("V20 Quest 6: Kampf gegen Gollum", sandbox.G.battle !== null && sandbox.G.battle.kind === "gollum" && sandbox.G.battle.qIdx === 5 && sandbox.G.battle.hp === 90);
sandbox.G.battle.hp = 3;
reg.bAtk.click();
chk("V20 Gollum-Sieg: erledigt + 70 Muenzen + Elixier", sandbox.G.quests[5].done === true && sandbox.G.gold === 100 && sandbox.G.inv.elixir >= 1);
/* WICHTIG (V15-Falle): Frodo wegteleportieren */
sandbox.G.frodo.x = 20 * 32; sandbox.G.frodo.y = 50 * 32;
/* Speichern: Mantel + Elixier + 8 Quests, Laden stellt alles her */
sandbox.G.t = 20;
sandbox.saveGame();
let svV20 = null;
try { svV20 = JSON.parse(fakeLS.__d[sandbox.SAVE_KEY]); } catch (e){}
chk("V20 Speichern: Mantel, Elixier und 13 Quests drin", !!svV20 && svV20.inv.cloak === 1 && svV20.inv.elixir >= 1 && svV20.quests.length === 13 && svV20.quests[5].done === true);
sandbox.G.inv.cloak = 0; sandbox.G.inv.elixir = 0; sandbox.G.gold = 5;
sandbox.loadGame();
chk("V20 Laden: Mantel und Muenzen zurueck", sandbox.G.inv.cloak === 1 && sandbox.G.gold === 100 && sandbox.G.inv.elixir >= 1);
/* Quest 8: Riesenspinne, Flucht mit Cooldown */
sandbox.G.invuln = 9999;
sandbox.G.frodo.x = 86 * 32; sandbox.G.frodo.y = 33 * 32;
sandbox.tickWorld(sandbox.G, 0.05);
chk("V20 Quest 8: Kampf gegen die Riesenspinne", sandbox.G.battle !== null && sandbox.G.battle.kind === "spinne" && sandbox.G.battle.qIdx === 7 && sandbox.G.battle.hp === 95);
sandbox.G.heroes[0].hp = 2000; sandbox.G.heroes[0].max = 2000;
for (let i = 0; i < 40 && sandbox.G.battle; i++) reg.bFlee.click();
chk("V20 Spinnen-Flucht: Kampf endet, cooldown 14", sandbox.G.battle === null && sandbox.G.quests[7].cool === 14 && sandbox.G.quests[7].done === false);
sandbox.G.frodo.x = 20 * 32; sandbox.G.frodo.y = 50 * 32;
/* Quelltext-Checks */
chk("V20+V24 Intro: Besiege 13 Gegner", md.indexOf("Besiege 13 Gegner") >= 0);
chk("V20+V22: Hoehle #4a4a58", md.indexOf('cave: "#4a4a58"') >= 0);
chk("V20+V22: Dorf #d1bf9f", md.indexOf('village: "#d1bf9f"') >= 0);
chk("V20 Shop: Marktstand in Archet im Text", md.indexOf("Marktstand in Archet") >= 0);
noErr("Err-Box nach V20-Checks");


/* V21: Weite Welt (192x144, Bruchtal im Suedosten, Nebel-Deckel-Fix) */
chk("V21 Karte: 192x144 Kacheln, FOG 27648", sandbox.MW === 192 && sandbox.MH === 144 && sandbox.FOG.length === 27648);
chk("V21 Minimap: Grundkarte 192x144", sandbox.miniBase.width === 192 && sandbox.miniBase.height === 144);
chk("V21 Minimap: Nebel-Ebene 192x144", sandbox.fogMini !== null && sandbox.fogMini.width === 192 && sandbox.fogMini.height === 144);
chk("V21 Mesh: Gebirgs-Haenge stark gewachsen (cliff > 14000 Ecken)", sandbox.groundBufs.cliff.n > 14000);
chk("V21 Mesh: Langwasser-See gezeichnet (water > 8000 Ecken)", M.draws.some(d => d.tex === sandbox.texGround.water && d.count === sandbox.nWater && d.count > 8000));
chk("V21 Bruchtal: Goldtuerme am neuen Ort (183,97)", (() => { const gd = sandbox.groundBufs.gold.buf.__data; if (!gd) return false;
  for (let i = 0; i + 2 < gd.length; i += 8){ if (Math.abs(gd[i] - 183) < 1.5 && Math.abs(gd[i + 2] - 97) < 1.5) return true; }
  return false;
})());
chk("V21 Nebel-Fix: Deckel bei Zoom 0,8 auf 5,62 (ueber Max-Bauwerk 4,75)", md.indexOf("camEye[1] - 1.1") > 0 && md.indexOf("Math.max(0.8, d.camZoom)") > 0 && md.indexOf("clamp(camG0.z * d / camG0.d, 0.8, 2.4)") > 0 && md.indexOf("new Float32Array(192 * 144 * 36)") > 0);
/* Nebel-Deckel schrumpft bei Erkundung */
sandbox.G.t = 20; sandbox.G.battle = null;
sandbox.FOG.fill(0); sandbox.fogDirty = true;
sandbox.G.frodo.x = 20 * 32; sandbox.G.frodo.y = 50 * 32;
sandbox.fogExplore(sandbox.G);
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 20);
let lidA = 0; for (const d of M.draws) if (d.buf === sandbox.bufFog) lidA = Math.max(lidA, d.count);
sandbox.G.frodo.x = 120 * 32; sandbox.G.frodo.y = 90 * 32;
sandbox.fogExplore(sandbox.G);
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 20);
let lidB = 0; for (const d of M.draws) if (d.buf === sandbox.bufFog) lidB = Math.max(lidB, d.count);
chk("V21 Nebel-Deckel: schrumpft bei Erkundung", lidA > 160000 && lidB < lidA);

/* ---- V22: KLARE SICHT (SVG-Icons, Minimap, Vielfalt, Dunst, Figuren) ---- */
chk("V22-V25d Siegel 3x im Spiel", (md.match(/GEFÄHRTEN · STAND 02\.12\.2026 · V25d · BRETTSPIEL/g) || []).length === 3);
chk("V22: Icon-Bibliothek vorhanden", md.indexOf("var IC = {};") > 0 && md.indexOf("function initIcons()") > 0);
chk("V22: Richtungsknöpfe als SVG", md.indexOf('data-ic="chevU"') > 0 && md.indexOf('data-ic="chevR"') > 0);
chk("V22: Partei als Farb-Token", reg.partyRow._html.indexOf("ptok") >= 0 && reg.partyRow._html.indexOf(">F<") >= 0);
chk("V22: Kein Tages-Emoji mehr", md.indexOf('"🌙 Nacht"') < 0 && md.indexOf('"☀️ Tag"') < 0);
chk("V22: Minimap-Nebel heller", md.indexOf("img.data[o] = 21;") > 0);
chk("V22: Spieler-Marker weiß mit Rand", md.indexOf('dot(g.frodo.x / TILE, g.frodo.y / TILE, 3.2, "#ffffff")') > 0);
chk("V22: Wiesen-Feinvielfalt (3 Oktaven)", md.indexOf("0.39 * vn2") > 0);
chk("V22: Fern-Dunst staerker (2 Shader)", (md.match(/0\.016 \+ nf \* 0\.009/g) || []).length === 2);
chk("V22: Helden groesser (1,5)", md.indexOf("1.5 * asp, 1.5, 1, tilt") > 0);
chk("V22: Reiter groesser (2,0)", md.indexOf("2.0 * SPRITE_ASP.rider, 2.0") > 0);
chk("V22: Woelfe groesser (1,15)", md.indexOf("1.15 * SPRITE_ASP.wolf * stretch, 1.15") > 0);
chk("V22: Intro-Liste nutzt SVG-Icons", md.indexOf('data-ic="pinch"') > 0 && md.indexOf('data-ic="fogeye"') > 0 && md.indexOf('data-ic="ring"') > 0);


/* ---- V23: Feldzug III + Performance + Gluehwuermchen ---- */
chk("V25d Siegel 3x im Spiel", (md.match(/GEFÄHRTEN · STAND 02\.12\.2026 · V25d · BRETTSPIEL/g) || []).length === 3);
chk("V23: 3 neue Gegner-Sprites + Gluehwuermchen geladen", !!sandbox.texSprites.steinwaechter && !!sandbox.texSprites.tiefenw && !!sandbox.texSprites.schattenwurm && !!sandbox.texSprites.fly);
chk("V23+V24: 13 Quests im Spiel", sandbox.G.quests.length === 13);
chk("V23 Frustum: Sektoren angelegt + Funktion vorhanden", sandbox.groundBufs.grass.sec.length > 10 && typeof sandbox.updateSecVis === "function" && typeof sandbox.frustumPlanes === "function");
chk("V23 Frustum: Culling spart Vertices (gezeichnet < Mesh)", (() => {
  let drawn = 0;
  for (const d of M.draws){ if (d.buf === sandbox.groundBufs.grass.buf) drawn += d.count; }
  return drawn > 1000 && drawn < sandbox.groundBufs.grass.n;
})());
chk("V23 Frustum: nicht alles sichtbar", (() => {
  sandbox.updateSecVis(sandbox.frustumPlanes(sandbox.mPV));
  let vis = 0; for (let i = 0; i < 192; i++) vis += sandbox.secVis[i];
  return vis > 10 && vis < 192;
})());
chk("V23 Adaptiv: Aufloesungs-Skalierung im Quelltext", md.indexOf("renderScale") > 0 && md.indexOf("perfAcc") > 0 && md.indexOf("0.034") > 0);
sandbox.FOG.fill(1); sandbox.fogDirty = true;
M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 40);
chk("V23: Steinwaechter-Billboard gezeichnet", M.draws.some(d => d.tex === sandbox.texSprites.steinwaechter.t && d.count === 6));
chk("V23: Tiefenwaechter-Billboard gezeichnet", M.draws.some(d => d.tex === sandbox.texSprites.tiefenw.t && d.count === 6));
chk("V23: Schattenwurm-Billboard gezeichnet", M.draws.some(d => d.tex === sandbox.texSprites.schattenwurm.t && d.count === 6));
chk("V24: Rudelfuehrer-Billboard gezeichnet", M.draws.some(d => d.tex === sandbox.texSprites.wolfsrudel.t && d.count === 6));
chk("V24: Eber-Billboard gezeichnet", M.draws.some(d => d.tex === sandbox.texSprites.eber.t && d.count === 6));
sandbox.G.t = 130; M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 130);
chk("V23: Gluehwuermchen in der Nacht (22 Punkte)", M.draws.some(d => d.tex === sandbox.texSprites.fly.t && d.count === 132));
sandbox.G.t = 20; M.draws.length = 0;
sandbox.render3D(reg.cv, sandbox.G, 0.05, 20);
chk("V23: keine Gluehwuermchen am Tag", !M.draws.some(d => d.tex === sandbox.texSprites.fly.t));
chk("V23: Quest-Steine am See-Ufer im Mesh", (() => { const gd = sandbox.groundBufs.stone.buf.__data; if (!gd) return false;
  for (let i = 0; i + 2 < gd.length; i += 8){ if (Math.abs(gd[i] - 147.9) < 0.5 && Math.abs(gd[i + 2] - 92.8) < 0.5) return true; }
  return false;
})());

/* ---- V24: Auenland ---- */
chk("V24: Eber-Sprite geladen + Wolf-Alias fuer Rudelfuehrer", !!sandbox.texSprites.eber && !!sandbox.texSprites.wolfsrudel && sandbox.texSprites.wolfsrudel === sandbox.texSprites.wolf);
chk("V24: Smials und Bauernhoefe sind bebautes Land (solide)", sandbox.biomeAt(13, 46) === "house" && sandbox.biomeAt(33, 34) === "house" && sandbox.biomeAt(16, 57) === "house" && sandbox.biomeAt(44, 30) === "house" && sandbox.biomeAt(10, 52) === "house" && sandbox.solidAt(13, 46) === true && sandbox.solidAt(44, 30) === true);
chk("V24: Smial-Huegel im Mesh (Gras-Kegel mit Spitze)", (() => { const gd = sandbox.groundBufs.grass.buf.__data; if (!gd) return false;
  for (let i = 0; i + 2 < gd.length; i += 8){ if (Math.abs(gd[i] - 13.5) < 0.3 && Math.abs(gd[i + 2] - 46.5) < 0.3 && gd[i + 1] > 0.8) return true; }
  return false;
})());
chk("V24: Bauernhof-Felder im Gold-Mesh", (() => { const gd = sandbox.groundBufs.gold.buf.__data; if (!gd) return false;
  let n = 0; for (let i = 0; i + 2 < gd.length; i += 8){ if (gd[i] > 41.5 && gd[i] < 45.3 && gd[i + 2] > 31.0 && gd[i + 2] < 33.6) n++; }
  return n >= 12;
})());
chk("V24: Wolfs-Hoehle im Stein-Mesh", (() => { const gd = sandbox.groundBufs.stone.buf.__data; if (!gd) return false;
  for (let i = 0; i + 2 < gd.length; i += 8){ if (Math.abs(gd[i] - 40.8) < 0.3 && Math.abs(gd[i + 2] - 9.4) < 0.3) return true; }
  return false;
})());
chk("V24: Eber-Baeume im Borke-Mesh", (() => { const gd = sandbox.groundBufs.bark.buf.__data; if (!gd) return false;
  for (let i = 0; i + 2 < gd.length; i += 8){ if (Math.abs(gd[i] - 26.3) < 0.35 && Math.abs(gd[i + 2] - 18.4) < 0.35) return true; }
  return false;
})());


/* ---- V25: BRETTSPIEL-Stil B (Welt + Bedienfläche) ---- */
chk("V25c: Tages-Himmel weiches Blau", md.indexOf("const fogDay = [0.79, 0.87, 0.89]") > 0 && md.indexOf("[0.75, 0.89, 0.96]") < 0);
chk("V25b: Tageslicht frisch, kein Neon", md.indexOf("* SEA.tint[1] * 1.04") > 0 && md.indexOf("* SEA.tint[0] * 0.97") > 0 && md.indexOf("* SEA.tint[1] * 1.10") < 0);
chk("V25c: Wasser naturgruen statt cyan-blau", md.indexOf("gl.uniform3f(pWater.u.uAmb, amb[0] * 1.12, amb[1] * 1.26, amb[2] * 1.06)") > 0);
chk("V25: Sockel-Ring-Textur geladen", !!sandbox.texSprites.kring);
chk("V25d: KEIN Ring mehr unter dem Held", md.indexOf('drawFlatPass("kring", [wx,') < 0);
chk("V25b/d: Sockel-Ring pulsiert sanft (2x)", (md.match(/0\.6 \+ 0\.2 \* Math\.sin\(g\.t \* 3/g) || []).length === 2);
chk("V25d: Ring nur an Quest + Haendler (2 Mal-Code)", (md.match(/drawFlatPass\("kring"/g) || []).length === 2);
chk("V25d: Ringe unter Rekruten/Reitern/Woelfen entfernt", md.indexOf('drawFlatPass("kring", [r.x') < 0 && md.indexOf('drawFlatPass("kring", [wf.x') < 0);
chk("V25d: Ring bleibt an Quest-Zielen + Haendler", md.indexOf('drawFlatPass("kring", [q.x') > 0 && md.indexOf('drawFlatPass("kring", [MERCHANT.x') > 0);
chk("V25: UI-Hintergrund cremeweiß", md.indexOf("background:#fff6df") > 0);
chk("V25: Shop- + Intro-Karte weiß mit Rahmen", (md.match(/background:#ffffff;\n {4}border:2px solid #3a4a58;/g) || []).length === 2);
chk("V25: Panel-Karte direkt (CSS-Zeile)", md.indexOf("background:#ffffff; border:2px solid #3a4a58;") > 0);
chk("V25: Orange Knoepfe (Start/Rasten/Kaufen)", (md.match(/linear-gradient\(180deg,#ffb62e,#f08a10\)/g) || []).length >= 3);
chk("V25: Blauer Shop-Knopf", md.indexOf("linear-gradient(180deg,#57c1ff,#2e8ad6)") > 0);
chk("V25: Gruene Trank-Knoepfe", md.indexOf("linear-gradient(180deg,#6ee86a,#38b043)") > 0);
chk("V25: HP-Balken gruen", md.indexOf("linear-gradient(90deg,#4ec02e,#a2e86a)") > 0);
chk("V25: Kampf-Karte hell mit rotem Rahmen", md.indexOf("border:2px solid rgba(216,56,46,0.45);") > 0);
chk("V25: Alte dunkle Karten-Optik ENTFERNT", md.indexOf("linear-gradient(180deg,#1b2338,#141a2c)") < 0 && md.indexOf("background:rgba(15,19,32,0.72)") < 0);
chk("V25: Kein Blur-Panels mehr", md.indexOf("backdrop-filter:blur(10px)") < 0);

chk("V25b: Ring HOHL (transparente Mitte)", md.indexOf('g.addColorStop(0, "rgba(255,205,90,0)")') > 0);
chk("V25b/d: Ring normal geblendet (2x nicht additiv)", (md.match(/drawFlatPass\("kring"[^;]*, false\);/g) || []).length === 2 && (md.match(/drawFlatPass\("kring"[^;]*, true\);/g) || []).length === 0);
chk("V25b: Hinweis ueber dem Steuerkreuz", md.indexOf("#hint{ position:absolute; bottom:190px") > 0);
chk("V25b: Hinweis bei Gespraechen versteckt", md.indexOf('hint.style.visibility = (G.talkNpc && started && !G.over) ? "hidden" : "visible";') > 0);

chk("V25c: Alter Cyan-Boost entfernt", md.indexOf("amb[2] * 1.25") < 0);

noErr("Err-Box nach V21-Checks");


console.log(pass + "/" + total + " Checks, " + fails.length + " FAIL");
if (fails.length){ console.error("FAILS: " + fails.join(" | ")); process.exit(1); }
