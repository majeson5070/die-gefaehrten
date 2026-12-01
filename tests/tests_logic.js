/* Logik-Test-Suite GEFÄHRTEN V4: prüft den LOGIC-Block aus CANVAS.md direkt.
   Ausgabe: "X/Y Checks, 0 FAIL" bei Erfolg, exit 1 sonst. */
const fs = require("fs");
const path = require("path");
function loadMd(){
  try { return fs.readFileSync(path.resolve(__dirname, "..", "CANVAS.md"), "utf8"); }
  catch(e){ return fs.readFileSync("/home/user/canvases/gefaehrten/CANVAS.md", "utf8"); }
}
const md = loadMd();
const s = md.indexOf("/* LOGIC-BEGIN"), e = md.indexOf("/* LOGIC-END");
if (s < 0 || e < 0){ console.error("FAIL: LOGIC-Block nicht gefunden"); process.exit(1); }
const logic = md.slice(s, e + "/* LOGIC-END */".length);
const api = new Function(logic + "\nreturn { clamp:clamp, dist:dist, TILE:TILE, MW:MW, MH:MH, RIVENDELL:RIVENDELL, INN:INN, DAY_LEN:DAY_LEN, roadDist:roadDist, riverX:riverX, biomeAt:biomeAt, solidAt:solidAt, nightF:nightF, HERO_DEFS:HERO_DEFS, RECRUITS:RECRUITS, FRAGMENTS:FRAGMENTS, RIDER_PATROLS:RIDER_PATROLS, ENEMIES:ENEMIES, QUESTS:QUESTS, ITEM_DEFS:ITEM_DEFS, createGame:createGame, partySize:partySize, heroAtk:heroAtk, joinParty:joinParty, tickWorld:tickWorld, startBattle:startBattle, startQuestBattle:startQuestBattle, battleRound:battleRound, endBattle:endBattle, restInn:restInn, buyItem:buyItem, useItem:useItem, MERCHANT:MERCHANT };")();

let pass = 0, total = 0, fails = [];
function chk(name, cond){
  total++;
  if (cond) pass++; else fails.push(name);
}
function near(a, b, eps){ return Math.abs(a - b) <= (eps || 0.01); }
function rngQ(vals){ let q = vals.slice(); return function(){ return q.length ? q.shift() : 0.5; }; }
const T = api.TILE;

/* ---- Grundfunktionen ---- */
chk("clamp(5,0,3)=3", api.clamp(5, 0, 3) === 3);
chk("clamp(-1,0,3)=0", api.clamp(-1, 0, 3) === 0);
chk("dist(0,0,3,4)=5", api.dist(0, 0, 3, 4) === 5);
chk("TILE=32, MW=192, MH=144", api.TILE === 32 && api.MW === 192 && api.MH === 144);
chk("DAY_LEN=160", api.DAY_LEN === 160);

/* ---- createGame ---- */
let g = api.createGame(rngQ([]));
chk("Init: t=0, over=null", g.t === 0 && g.over === null);
chk("Init: Frodo bei (6,43)", g.frodo.x === 6 * T && g.frodo.y === 43 * T);
chk("Init: 1 Held Frodo 40 HP", g.heroes.length === 1 && g.heroes[0].id === "frodo" && g.heroes[0].hp === 40);
chk("Init: 7 Reiter an Startpunkten", g.riders.length === 7 && g.riders[0].x === 12 * T && g.riders[4].y === 16 * T && g.riders[5].x === 100 * T && g.riders[6].x === 150 * T);
chk("Init: keine Wölfe, wolfT=6", g.wolves.length === 0 && g.wolfT === 6);
chk("Init: battle null, frags 0, trail leer", g.battle === null && g.frags === 0 && g.trail.length === 0);

/* ---- biomeAt / solidAt ---- */
chk("biomeAt: Bruchtal neu (183,97)=elf, alter Ort=grass", api.biomeAt(183, 97) === "elf" && api.biomeAt(90, 24) === "grass");
chk("biomeAt: Ruine=ruin", api.biomeAt(74, 26) === "ruin");
chk("biomeAt: (58.6,34)=gate", api.biomeAt(58.6, 34) === "gate");
chk("biomeAt: (64,34)=town", api.biomeAt(64, 34) === "town");
chk("biomeAt: db=5.5=wall", api.biomeAt(69.5, 34) === "wall");
chk("biomeAt: (6,40)=house", api.biomeAt(6, 40) === "house");
chk("biomeAt: (26,48)=forest", api.biomeAt(26, 48) === "forest");
chk("biomeAt: (20,38)=road", api.biomeAt(20, 38) === "road");
chk("biomeAt: (10,10)=grass", api.biomeAt(10, 10) === "grass");
chk("biomeAt: außerhalb=grass", api.biomeAt(-1, 5) === "grass");
chk("biomeAt: Fluss=water", api.biomeAt(56, 10) === "water");
let bridgeFound = false;
for (let ty = 20; ty < 40 && !bridgeFound; ty++) for (let tx = 50; tx < 70; tx++){
  if (api.biomeAt(tx, ty) === "bridge" && api.roadDist(tx, ty) < 1.6){ bridgeFound = true; break; }
}
chk("biomeAt: mind. 1 Brücke auf der Straße", bridgeFound);
chk("solidAt: Wasser blockt", api.solidAt(56, 10) === true);
chk("solidAt: Straße frei", api.solidAt(20, 38) === false);
chk("solidAt: Haus blockt", api.solidAt(6, 40) === true);
chk("solidAt: Wand blockt (floor)", api.solidAt(69.9, 34.5) === true);

/* ---- nightF ---- */
chk("nightF(0)=0", api.nightF(0) === 0);
chk("nightF(99)=0", api.nightF(99) === 0);
chk("nightF(110)=0.5", api.nightF(110) === 0.5);
chk("nightF(130)=1", api.nightF(130) === 1);
chk("nightF(150)=2/3", near(api.nightF(150), 2 / 3, 0.001));
chk("nightF(160)=0 (neuer Tag)", api.nightF(160) === 0);
chk("nightF(175)=0 (vormittags)", api.nightF(175) === 0);

/* ---- Bewegung + Kollision ---- */
g = api.createGame(rngQ([]));
g.keys.r = true; api.tickWorld(g, 1);
chk("Laufen im Gras: 88 px/s", near(g.frodo.x, 192 + 88));
g = api.createGame(rngQ([]));
g.frodo.x = 20 * T; g.frodo.y = 38 * T; g.keys.r = true; api.tickWorld(g, 1);
chk("Straße schneller: 104 px/s", near(g.frodo.x, 20 * T + 104));
g = api.createGame(rngQ([]));
g.frodo.x = 26 * T; g.frodo.y = 48 * T; g.keys.u = true; api.tickWorld(g, 1);
chk("Wald langsamer: 70 px/s", near(g.frodo.y, 48 * T - 70));
g = api.createGame(rngQ([]));
g.keys.r = true; g.keys.d = true; api.tickWorld(g, 1);
chk("Diagonal: 0.7071-Faktor", near(g.frodo.x, 192 + 88 * 0.7071) && near(g.frodo.y, 1376 + 88 * 0.7071));
g = api.createGame(rngQ([]));
g.frodo.x = 56 * T; g.frodo.y = 9 * T; g.keys.d = true; api.tickWorld(g, 1);
chk("Wasser blockt Bewegung", g.frodo.y === 9 * T);
g = api.createGame(rngQ([]));
g.keys.l = true; api.tickWorld(g, 10);
chk("Weltrand klemmt bei TILE/2", g.frodo.x === 16);
g = api.createGame(rngQ([]));
api.tickWorld(g, 0.5);
chk("Trail wächst beim Laufen", g.trail.length === 1);

/* ---- Heilung ---- */
g = api.createGame(rngQ([]));
g.heroes[0].hp = 10; api.tickWorld(g, 0.5);
chk("Heilung ohne Aragorn: 0.5/s", near(g.heroes[0].hp, 10.25));
g = api.createGame(rngQ([]));
api.joinParty(g, "aragorn"); g.heroes[0].hp = 10; api.tickWorld(g, 0.5);
chk("Heilung mit Aragorn: 1.2/s", near(g.heroes[0].hp, 10.6));
g.heroes[0].hp = 39.9; api.tickWorld(g, 1);
chk("Heilung stoppt bei Max", g.heroes[0].hp <= 40);

/* ---- Weggefährten ---- */
g = api.createGame(rngQ([]));
g.frodo.x = 8 * T + 40; g.frodo.y = 38 * T; api.tickWorld(g, 0.01);
chk("talkNpc erkennt Sam (<46px)", g.talkNpc === "sam");
chk("joinParty nimmt Sam auf", api.joinParty(g, "sam") === true);
chk("joinParty nur 1x", api.joinParty(g, "sam") === false);
chk("Gruppe hat 2 Helden", g.heroes.length === 2 && api.partySize(g) === 2);
chk("joinParty push Event", g.ev.some(l => l.indexOf("Sam ist dabei") >= 0));
g = api.createGame(rngQ([]));
g.frodo.x = 8 * T + 90; g.frodo.y = 38 * T; api.tickWorld(g, 0.01);
chk("Zu weit weg: kein talkNpc", g.talkNpc === null);

/* ---- Bruchstücke + Andúril ---- */
g = api.createGame(rngQ([]));
g.frodo.x = 28 * T + 20; g.frodo.y = 44 * T; api.tickWorld(g, 0.01);
chk("Bruchstück <34px eingesammelt", g.fragGot[0] === true && g.frags === 1);
chk("Andúril-Event", g.ev.some(l => l.indexOf("Andúril") >= 0));
const rngA = rngQ([0, 0]);
const gA = { rng: rngA, frags: 0 };
chk("Aragorn-Schaden ohne Bruchstücke: amin 9", api.heroAtk(gA, { id: "aragorn" }) === 9);
gA.frags = 3;
chk("Andúril-Bonus: +6 Schaden", api.heroAtk(gA, { id: "aragorn" }) === 15);
const gG = { rng: rngQ([1]), frags: 0 };
chk("Gandalf-Schaden amax 18", api.heroAtk(gG, { id: "gandalf" }) === 18);

/* ---- Rast ---- */
g = api.createGame(rngQ([]));
chk("Rast weit weg: false", api.restInn(g) === false);
g.frodo.x = 65 * T; g.frodo.y = 34 * T;
api.tickWorld(g, 0.01);
chk("restAvail beim Gasthof", g.restAvail === true);
g.heroes[0].hp = 5; g.t = 50; g.wolves = [{ x: 1, y: 1 }];
chk("Rast: true", api.restInn(g) === true);
chk("Rast heilt vollständig", g.heroes[0].hp === 40);
chk("Rast: neuer Morgen (t=1)", g.t === 1);
chk("Rast: Reiter verscheucht (stun 10)", g.riders.every(r => r.stun === 10));
chk("Rast: Wölfe weg", g.wolves.length === 0);

/* ---- Reiter ---- */
g = api.createGame(rngQ([]));
g.frodo.x = 12 * T; g.frodo.y = 38 * T + 100;
api.tickWorld(g, 0.5);
chk("Reiter jagt tagsüber (sichtbar <150px)", g.riders[0].y > 38 * T);
g = api.createGame(rngQ([]));
g.frodo.x = 12 * T; g.frodo.y = 38 * T + 20;
api.tickWorld(g, 0.05);
chk("Reiter <30px: Kampf bricht aus", g.battle !== null && g.battle.kind === "nazgul");
const tBattle = g.t;
api.tickWorld(g, 0.05);
chk("tickWorld pausiert im Kampf", g.t === tBattle);
g = api.createGame(rngQ([]));
g.riders[0].stun = 1;
api.tickWorld(g, 0.5);
chk("Betäubter Reiter steht still", g.riders[0].stun === 0.5 && g.riders[0].x === 12 * T);

/* ---- Wölfe ---- */
g = api.createGame(rngQ([]));
g.t = 115; g.wolfT = 0; g.wolves = [];
api.tickWorld(g, 1);
chk("Wolf spawnt nachts (nf>0.7)", g.wolves.length === 1);
chk("wolfT zurückgesetzt (8-14s)", g.wolfT >= 8 && g.wolfT <= 14);
g = api.createGame(rngQ([0, 0]));
g.t = 115; g.wolfT = 0; g.wolves = [{ x: g.frodo.x + 100, y: g.frodo.y }, { x: g.frodo.x + 120, y: g.frodo.y }, { x: g.frodo.x + 140, y: g.frodo.y }];
api.tickWorld(g, 1);
chk("Maximal 3 Wölfe", g.wolves.length === 3);
g = api.createGame(rngQ([]));
g.t = 5; g.wolves = [{ x: 1, y: 1 }];
api.tickWorld(g, 0.1);
chk("Tagsüber verschwinden Wölfe", g.wolves.length === 0);
g = api.createGame(rngQ([]));
g.t = 115; g.wolves = [{ x: g.frodo.x + 20, y: g.frodo.y }];
api.tickWorld(g, 0.05);
chk("Wolf <28px: Kampf", g.battle !== null && g.battle.kind === "wolf");

/* ---- Kampf: Angriff ---- */
g = api.createGame(rngQ([0, 0]));
g.wolves = [{ x: 0, y: 0 }];
api.startBattle(g, "wolf", 0);
let res = api.battleRound(g, "attack");
chk("Frodo trifft mit 4", res.lines.some(l => l.indexOf("mit 4 Schaden") >= 0));
chk("Wolf hat 22 HP (26-4)", g.battle.hp === 22);
chk("Gegenschlag: Frodo -5", near(g.heroes[0].hp, 40 - 5));
chk("Kampf läuft weiter", g.battle !== null && res.won === false);
g = api.createGame(rngQ([1, 1, 1]));
api.joinParty(g, "sam"); api.joinParty(g, "aragorn");
g.wolves = [{ x: 0, y: 0 }];
api.startBattle(g, "wolf", 0);
res = api.battleRound(g, "attack");
chk("Wolf besiegt: won=true", res.won === true && g.battle === null);
chk("Wolf aus Liste entfernt", g.wolves.length === 0);
chk("Kurze Unverwundbarkeit 1.5s", g.invuln === 1.5);
chk("Kampf kostet Zeit (+6s)", g.t === 6);

/* ---- Kampf: Fliehen ---- */
g = api.createGame(rngQ([0.5, 0.2]));
g.t = 110; g.wolves = [{ x: 0, y: 0 }];
api.startBattle(g, "wolf", 0);
res = api.battleRound(g, "flee");
chk("Fliehen nachts Wolf (p=0.55) mit 0.5: klappt", res.fled === true);
chk("Geflohener Wolf entfernt + invuln 4", g.wolves.length === 0 && g.invuln === 4);
g = api.createGame(rngQ([0.5, 0.2]));
g.t = 110;
api.startBattle(g, "nazgul", 0);
res = api.battleRound(g, "flee");
chk("Fliehen nachts Reiter (p=0.225) mit 0.5: scheitert", res.fled === false && g.battle !== null);
chk("Reiter-Gegenschlag trifft", res.lines.some(l => l.indexOf("Schaden") >= 0));
g = api.createGame(rngQ([0.1]));
g.t = 110;
api.startBattle(g, "nazgul", 0);
res = api.battleRound(g, "flee");
chk("Fliehen nachts Reiter mit 0.1: klappt, Reiter stun 6", res.fled === true && g.riders[0].stun === 6);

/* ---- Kampf: Tod ---- */
g = api.createGame(rngQ([0, 0.5, 0.5, 0.5]));
api.joinParty(g, "sam"); g.heroes[1].hp = 1;
g.wolves = [{ x: 0, y: 0 }];
api.startBattle(g, "wolf", 0);
res = api.battleRound(g, "attack");
chk("Gefallener Held wird markiert", g.heroes[1].dead === true);
chk("partySize zählt nur Lebende", api.partySize(g) === 1);
chk("Spiel läuft weiter", g.over === null);
g = api.createGame(rngQ([0, 0]));
g.heroes[0].hp = 1;
g.wolves = [{ x: 0, y: 0 }];
api.startBattle(g, "wolf", 0);
res = api.battleRound(g, "attack");
chk("Frodo fällt: Spiel verloren", res.lostGame === true && g.over === "lost" && g.battle === null);

/* ---- Reiter-Besiegung ---- */
g = api.createGame(rngQ([0]));
g.wolves = [];
api.startBattle(g, "nazgul", 2);
g.battle.hp = 4;
res = api.battleRound(g, "attack");
chk("Reiter besiegt: zurück zum Startpunkt, stun 25", res.won === true && g.riders[2].stun === 25 && g.riders[2].x === 58 * T && g.riders[2].y === 32 * T);

/* ---- Sieg ---- */
g = api.createGame(rngQ([]));
g.frodo.x = 183 * T; g.frodo.y = 97 * T;
api.tickWorld(g, 0.01);
chk("Bruchtal erreicht: gewonnen", g.over === "won" && g.ev.some(l => l.indexOf("Bruchtal") >= 0));

/* ---- V14: Gegenstände / Händler ---- */
chk("ENEMIES: 3 neue Gegner", api.ENEMIES.weide.name === "Alte Weide" && api.ENEMIES.barrow.hp === 75 && api.ENEMIES.hexe.dmg === 20);
chk("ITEM_DEFS: Preise", api.ITEM_DEFS.potion.price === 12 && api.ITEM_DEFS.meal.price === 18);
chk("QUESTS: 13 mit Titel, Gold, Belohnung", api.QUESTS.length === 13 && api.QUESTS[0].gold === 30 && api.QUESTS[2].items.potion === 2 && !!api.QUESTS[2].title);
g = api.createGame(rngQ([]));
chk("Start: 12 Münzen, Inventar leer", g.gold === 12 && g.inv.potion === 0 && g.inv.meal === 0);
chk("Start: 13 Quests offen", g.quests.length === 13 && g.quests.every(q => !q.done && q.cool === 0));
chk("Kaufen weit weg: false", api.buyItem(g, "potion") === false);
g.frodo.x = 65 * T; g.frodo.y = 34 * T;
chk("Kaufen ohne Gold: false", api.buyItem(g, "meal") === false);
g.gold = 30;
chk("Salbe kaufen: 30->18", api.buyItem(g, "potion") === true && g.gold === 18 && g.inv.potion === 1);
chk("Salbe kaufen: 18->6", api.buyItem(g, "potion") === true && g.gold === 6 && g.inv.potion === 2);
chk("Zu wenig Gold: Kauf abgelehnt", api.buyItem(g, "meal") === false && g.gold === 6 && g.inv.meal === 0);
g.battle = { kind: "wolf" };
chk("Kaufen im Kampf: false", api.buyItem(g, "potion") === false);
g.battle = null;
g.gold = 18;
chk("Frühstück kaufen: 18->0", api.buyItem(g, "meal") === true && g.gold === 0 && g.inv.meal === 1);
api.joinParty(g, "sam");
g.heroes[0].hp = 10; g.heroes[1].hp = 20;
chk("Salbe heilt den Verletztesten (Frodo auf max 40)", api.useItem(g, "potion") === true && g.heroes[0].hp === 40 && g.inv.potion === 1);
g.heroes[1].hp = 25;
chk("Salbe bei vollen HP: false", api.useItem(g, "potion") === false && g.inv.potion === 1);
g.heroes[0].hp = 20; g.heroes[1].hp = 5;
chk("Frühstück heilt alle (geklemmt bei max)", api.useItem(g, "meal") === true && g.heroes[0].hp === 40 && g.heroes[1].hp === 25 && g.inv.meal === 0);
chk("Leeres Inventar: false", api.useItem(g, "meal") === false);
g.battle = { kind: "wolf" };
chk("Salbe im Kampf: false", api.useItem(g, "potion") === false);
g.battle = null;

/* ---- V14: Nebenquests ---- */
g = api.createGame(rngQ([]));
g.frodo.x = 28 * T + 45; g.frodo.y = 52 * T;
api.tickWorld(g, 0.05);
chk("Weide-Quest: Trigger bei 45px", g.battle !== null && g.battle.kind === "weide" && g.battle.qIdx === 0);
chk("Weide-Quest: HP aus ENEMIES (60)", g.battle.hp === 60 && g.battle.max === 60);
g.battle.hp = 5;
res = api.battleRound(g, "attack");
chk("Quest-Sieg: won + erledigt", res.won === true && g.battle === null && g.quests[0].done === true);
chk("Quest-Beute: +30 Münzen + 1 Salbe", g.gold === 12 + 30 && g.inv.potion === 1);
chk("Quest-Sieg: Event", g.ev.some(l => l.indexOf("geschafft") >= 0));
api.tickWorld(g, 0.05);
chk("Nach Sieg: kein Neu-Auslösen", g.battle === null);
g = api.createGame(rngQ([]));
g.frodo.x = 28 * T + 47; g.frodo.y = 52 * T;
api.tickWorld(g, 0.05);
chk("Weide-Quest: kein Trigger bei 47px", g.battle === null);
g = api.createGame(rngQ([0.2]));
g.invuln = 999;
g.frodo.x = 35 * T; g.frodo.y = 18 * T;
api.tickWorld(g, 0.05);
chk("Barrow-Quest: Trigger", g.battle !== null && g.battle.qIdx === 1 && g.battle.kind === "barrow");
res = api.battleRound(g, "flee");
chk("Quest-Flucht klappt (p=0.45, rng 0.2)", res.fled === true && g.quests[1].done === false);
chk("Flucht: cooldown 14 + invuln 4", g.quests[1].cool === 14 && g.invuln === 4);
g.invuln = 999;
api.tickWorld(g, 1);
chk("Cooldown blockt Neu-Auslösung (13)", g.quests[1].cool === 13 && g.battle === null);
api.tickWorld(g, 13);
chk("Cooldown abgelaufen: Quest wieder da", g.battle !== null && g.battle.qIdx === 1);
g.battle.hp = 2;
const gB = g.gold, mB = g.inv.meal;
res = api.battleRound(g, "attack");
chk("Barrow-Sieg: +45 Münzen + Frühstück", res.won === true && g.gold === gB + 45 && g.inv.meal === mB + 1);
g = api.createGame(rngQ([0.5]));
g.t = 110;
api.startQuestBattle(g, 2);
chk("Hexe-Quest-Kampf: HP 140", g.battle.kind === "hexe" && g.battle.qIdx === 2 && g.battle.hp === 140);
res = api.battleRound(g, "flee");
chk("Hexe-Flucht schwer wie Reiter (p=0.15, 0.5 scheitert)", res.fled === false && g.battle !== null);
g = api.createGame(rngQ([0.1]));
g.t = 110;
api.startQuestBattle(g, 2);
res = api.battleRound(g, "flee");
chk("Hexe-Flucht mit 0.1: klappt, cooldown 14", res.fled === true && g.quests[2].cool === 14 && g.invuln === 4);

/* ---- V14: Beute-Gold bei Wolf und Reiter ---- */
g = api.createGame(rngQ([]));
g.wolves = [{ x: 0, y: 0 }]; g.gold = 12;
api.startBattle(g, "wolf", 0);
g.battle.hp = 1;
res = api.battleRound(g, "attack");
chk("Wolf-Sieg: ~10 Münzen gefunden", res.won === true && g.gold === 22);
g = api.createGame(rngQ([]));
api.startBattle(g, "nazgul", 0);
g.battle.hp = 1; g.gold = 0;
res = api.battleRound(g, "attack");
chk("Reiter-Sieg: ~33 Münzen gefunden", res.won === true && g.gold === 33);


/* ---- V16: Feldzug (Totensumpf, Steintroll, Ork-Späher) ---- */
chk("V16 biomeAt: Totensumpf-Mitte (66,63)=moor", api.biomeAt(66, 63) === "moor");
chk("V16 biomeAt: Ork-Lager (60,60)=moor", api.biomeAt(60, 60) === "moor");
chk("V16 biomeAt: Troll-Quest (67,64)=moor", api.biomeAt(67, 64) === "moor");
chk("V16 biomeAt: Sumpfrand (66,71)=moor", api.biomeAt(66, 71) === "moor");
chk("V16 biomeAt: ausserhalb (66,74)=grass", api.biomeAt(66, 74) === "grass");
chk("V16 solidAt: Sumpf begehbar", api.solidAt(66, 63) === false && api.solidAt(60, 60) === false && api.solidAt(67, 64) === false);
chk("V16 biomeAt: alte Positionen unveraendert", api.biomeAt(20, 38) === "road" && api.biomeAt(6, 43) === "grass" && api.biomeAt(78, 58) !== "moor" && api.biomeAt(74, 26) === "ruin");
chk("V16 ENEMIES: Steintroll", api.ENEMIES.troll.name === "Steintroll" && api.ENEMIES.troll.hp === 110 && api.ENEMIES.troll.dmg === 16 && api.ENEMIES.troll.emoji === "🗿");
chk("V16 ENEMIES: Ork-Späher", api.ENEMIES.ork.name === "Ork-Späher" && api.ENEMIES.ork.hp === 45 && api.ENEMIES.ork.dmg === 9);
chk("V16 QUESTS: Troll-Quest bei (67,64)", api.QUESTS[3].id === "troll" && api.QUESTS[3].x === 67 && api.QUESTS[3].y === 64 && api.QUESTS[3].gold === 60 && api.QUESTS[3].items.meal === 1);
chk("V16 QUESTS: Ork-Quest bei (60,60)", api.QUESTS[4].id === "ork" && api.QUESTS[4].x === 60 && api.QUESTS[4].y === 60 && api.QUESTS[4].gold === 40 && api.QUESTS[4].items.potion === 1);
chk("V16 QUESTS: Titel", api.QUESTS[3].title === "Der Steintroll im Totensumpf" && api.QUESTS[4].title === "Der Ork-Späher am Sumpfrand");
g = api.createGame(rngQ([]));
g.frodo.x = 66 * T; g.frodo.y = 63 * T; g.keys.d = true;
api.tickWorld(g, 1);
chk("V16 Moor-Tempo: 76 px/s", near(g.frodo.y, 63 * T + 76));
g = api.createGame(rngQ([]));
g.frodo.x = 67 * T; g.frodo.y = 64 * T;
api.tickWorld(g, 0.05);
chk("V16 Troll-Quest: Trigger im Sumpf", g.battle !== null && g.battle.kind === "troll" && g.battle.qIdx === 3 && g.battle.hp === 110);
g.battle.hp = 5;
res = api.battleRound(g, "attack");
chk("V16 Troll-Sieg: won + erledigt", res.won === true && g.battle === null && g.quests[3].done === true);
chk("V16 Troll-Beute: +60 Gold + Salbe + Fruehstueck", g.gold === 12 + 60 && g.inv.potion === 1 && g.inv.meal === 1);
g = api.createGame(rngQ([]));
g.frodo.x = 60 * T; g.frodo.y = 60 * T;
api.tickWorld(g, 0.05);
chk("V16 Ork-Quest: Trigger im Sumpf", g.battle !== null && g.battle.kind === "ork" && g.battle.qIdx === 4 && g.battle.hp === 45);
g.battle.hp = 3;
res = api.battleRound(g, "attack");
chk("V16 Ork-Sieg: +40 Gold + Salbe", res.won === true && g.quests[4].done === true && g.gold === 52 && g.inv.potion === 1);
g = api.createGame(rngQ([0.5]));
g.t = 110;
api.startQuestBattle(g, 3);
res = api.battleRound(g, "flee");
chk("V16 Troll-Flucht schwer wie Reiter (0.5 scheitert)", res.fled === false && g.battle !== null);
g = api.createGame(rngQ([0.1]));
g.t = 110;
api.startQuestBattle(g, 3);
res = api.battleRound(g, "flee");
chk("V16 Troll-Flucht mit 0.1: klappt, cooldown 14", res.fled === true && g.quests[3].cool === 14 && g.invuln === 4);
g = api.createGame(rngQ([0.2]));
api.startQuestBattle(g, 4);
res = api.battleRound(g, "flee");
chk("V16 Ork-Flucht normal (p 0.45 am Tag, rng 0.2)", res.fled === true && g.quests[4].cool === 14);


/* ---- V17: Tippen zum Gehen (Touch-Ziel) ---- */
g = api.createGame(rngQ([]));
chk("V17 Start: kein Tip-Ziel", g.frodo.tgx === null && g.frodo.tgy === null);
g = api.createGame(rngQ([]));
g.frodo.tgx = 6 * T + 200; g.frodo.tgy = 43 * T;
api.tickWorld(g, 1);
chk("V17 Tip-Ziel: laeuft los (88 px/s Gras)", near(g.frodo.x, 6 * T + 88) && g.frodo.tgx === 6 * T + 200);
g = api.createGame(rngQ([]));
g.frodo.tgx = 6 * T + 100; g.frodo.tgy = 43 * T + 100;
api.tickWorld(g, 1);
chk("V17 Tip-Ziel: diagonal normalisiert", near(g.frodo.x, 6 * T + 88 * 0.7071) && near(g.frodo.y, 43 * T + 88 * 0.7071));
g = api.createGame(rngQ([]));
g.frodo.tgx = 6 * T + 5; g.frodo.tgy = 43 * T;
api.tickWorld(g, 1);
chk("V17 Tip-Ziel: nahes Ziel geloescht, kein Schritt", g.frodo.tgx === null && g.frodo.tgy === null && near(g.frodo.x, 6 * T));
g = api.createGame(rngQ([]));
g.frodo.tgx = 6 * T + 200; g.frodo.tgy = 43 * T; g.keys.l = true;
api.tickWorld(g, 1);
chk("V17 Taste uebersteuert Tip-Ziel", near(g.frodo.x, 6 * T - 88) && g.frodo.tgx === null);
g = api.createGame(rngQ([]));
g.frodo.tgx = 500; g.frodo.tgy = 500;
g.battle = { kind: "wolf" };
api.tickWorld(g, 1);
chk("V17 Kampf loescht Tip-Ziel, Zeit steht", g.frodo.tgx === null && g.frodo.tgy === null && g.t === 0);
g = api.createGame(rngQ([]));
g.frodo.x = 54 * T; g.frodo.y = 9 * T;
g.frodo.tgx = 58 * T; g.frodo.tgy = 9 * T;
api.tickWorld(g, 1);
chk("V17 Tip-Ziel: Wasser blockt, Ziel bleibt", near(g.frodo.x, 54 * T) && g.frodo.tgx === 58 * T);
g = api.createGame(rngQ([]));
g.frodo.x = 20 * T; g.frodo.y = 38 * T;
g.frodo.tgx = 20 * T + 200; g.frodo.tgy = 38 * T;
api.tickWorld(g, 1);
chk("V17 Tip-Ziel: Strasse 104 px/s", near(g.frodo.x, 20 * T + 104));
g = api.createGame(rngQ([]));
g.frodo.x = 66 * T; g.frodo.y = 63 * T;
g.frodo.tgx = 66 * T; g.frodo.tgy = 63 * T + 200;
api.tickWorld(g, 1);
chk("V17 Tip-Ziel: Moor 76 px/s", near(g.frodo.y, 63 * T + 76));
g = api.createGame(rngQ([]));
g.frodo.tgx = 6 * T + 300; g.frodo.tgy = 43 * T;
api.tickWorld(g, 3);
api.tickWorld(g, 0.1);
chk("V17 Tip-Ziel: laeuft weiter ueber mehrere Ticks", g.frodo.x > 6 * T + 250);


/* ---- V20: Feldzug II (Hoehle am Wetterberg, Archet, Spinnen-Nest) ---- */
chk("V20 MERCHANT: Haendler in Archet (63,20)", api.MERCHANT.x === 63 && api.MERCHANT.y === 20);
chk("V20 biomeAt: Hoehle (77,31)=cave", api.biomeAt(77, 31) === "cave");
chk("V20 biomeAt: Hoehlenrand (79,31)=cave", api.biomeAt(79, 31) === "cave");
chk("V20 biomeAt: ausserhalb Hoehle (80,31)=forest", api.biomeAt(80, 31) === "forest");
chk("V20 biomeAt: Dorf (63,20)=village", api.biomeAt(63, 20) === "village");
chk("V20 biomeAt: Dorfrand (65,22)=village", api.biomeAt(65, 22) === "village");
chk("V20 biomeAt: ausserhalb Dorf (67,20)=grass", api.biomeAt(67, 20) === "grass");
chk("V20 biomeAt: alte Orte unveraendert", api.biomeAt(59, 16) === "grass" && api.biomeAt(86, 33) === "forest" && api.biomeAt(64, 34) === "town" && api.biomeAt(77, 31) === "cave" && api.biomeAt(63, 20) === "village");
chk("V20 solidAt: Hoehle und Dorf begehbar", api.solidAt(77, 31) === false && api.solidAt(63, 20) === false);
chk("V20 ENEMIES: Gollum", api.ENEMIES.gollum.name === "Gollum" && api.ENEMIES.gollum.hp === 90 && api.ENEMIES.gollum.dmg === 15 && api.ENEMIES.gollum.emoji === "🐟");
chk("V20 ENEMIES: Riesenspinne", api.ENEMIES.spinne.name === "Riesenspinne" && api.ENEMIES.spinne.hp === 95 && api.ENEMIES.spinne.dmg === 14 && api.ENEMIES.spinne.emoji === "🕷️");
chk("V20 ITEM_DEFS: Elixier 30, Mantel 40", api.ITEM_DEFS.elixir.price === 30 && api.ITEM_DEFS.cloak.price === 40);
chk("V20 QUESTS: Gollum-Hoehle bei (77,31)", api.QUESTS[5].id === "grotte" && api.QUESTS[5].kind === "gollum" && api.QUESTS[5].x === 77 && api.QUESTS[5].y === 31 && api.QUESTS[5].gold === 70 && api.QUESTS[5].items.elixir === 1);
chk("V20 QUESTS: Ork vor Archet bei (59,16)", api.QUESTS[6].id === "archet" && api.QUESTS[6].x === 59 && api.QUESTS[6].y === 16 && api.QUESTS[6].gold === 50 && api.QUESTS[6].items.potion === 1);
chk("V20 QUESTS: Spinne bei (86,33)", api.QUESTS[7].id === "spinne" && api.QUESTS[7].x === 86 && api.QUESTS[7].y === 33 && api.QUESTS[7].gold === 65 && api.QUESTS[7].items.elixir === 1 && api.QUESTS[7].items.potion === 1);
g = api.createGame(rngQ([]));
g.invuln = 9999;
g.frodo.x = 77 * T; g.frodo.y = 33.2 * T; g.keys.d = true;
api.tickWorld(g, 1);
chk("V20 Hoehlen-Tempo: 64 px/s", near(g.frodo.y, 33.2 * T + 64));
g = api.createGame(rngQ([]));
g.invuln = 9999;
g.frodo.x = 66.1 * T; g.frodo.y = 20 * T; g.keys.d = true;
api.tickWorld(g, 1);
chk("V20 Dorf-Tempo: 88 px/s (wie Gras)", near(g.frodo.y, 20 * T + 88));
g = api.createGame(rngQ([]));
g.invuln = 9999;
g.frodo.x = 77 * T; g.frodo.y = 31 * T;
api.tickWorld(g, 0.05);
chk("V20 Gollum-Quest: Trigger in der Hoehle", g.battle !== null && g.battle.kind === "gollum" && g.battle.qIdx === 5 && g.battle.hp === 90);
g.battle.hp = 5;
res = api.battleRound(g, "attack");
chk("V20 Gollum-Sieg: won + erledigt", res.won === true && g.battle === null && g.quests[5].done === true);
chk("V20 Gollum-Beute: +70 Gold + Elixier", g.gold === 82 && g.inv.elixir === 1);
g = api.createGame(rngQ([]));
g.invuln = 9999;
g.frodo.x = 59 * T; g.frodo.y = 16 * T;
api.tickWorld(g, 0.05);
chk("V20 Ork-Quest: Trigger vor Archet", g.battle !== null && g.battle.kind === "ork" && g.battle.qIdx === 6 && g.battle.hp === 45);
g.battle.hp = 3;
res = api.battleRound(g, "attack");
chk("V20 Ork-Sieg vor Archet: +50 Gold + Salbe", res.won === true && g.quests[6].done === true && g.gold === 62 && g.inv.potion === 1);
g = api.createGame(rngQ([]));
g.invuln = 9999;
g.frodo.x = 86 * T; g.frodo.y = 33 * T;
api.tickWorld(g, 0.05);
chk("V20 Spinnen-Quest: Trigger im Nestwald", g.battle !== null && g.battle.kind === "spinne" && g.battle.qIdx === 7 && g.battle.hp === 95);
g.battle.hp = 4;
res = api.battleRound(g, "attack");
chk("V20 Spinnen-Sieg: +65 Gold + Elixier + Salbe", res.won === true && g.quests[7].done === true && g.gold === 77 && g.inv.elixir === 1 && g.inv.potion === 1);
g = api.createGame(rngQ([0.5]));
g.t = 110;
api.startQuestBattle(g, 5);
res = api.battleRound(g, "flee");
chk("V20 Gollum-Flucht schwer wie Reiter (0.5 scheitert)", res.fled === false && g.battle !== null);
g = api.createGame(rngQ([0.1]));
g.t = 110;
api.startQuestBattle(g, 5);
res = api.battleRound(g, "flee");
chk("V20 Gollum-Flucht mit 0.1: klappt, cooldown 14", res.fled === true && g.quests[5].cool === 14 && g.invuln === 4);
g = api.createGame(rngQ([0.2]));
api.startQuestBattle(g, 7);
res = api.battleRound(g, "flee");
chk("V20 Spinnen-Flucht normal (Tag p 0.65, rng 0.2)", res.fled === true && g.quests[7].cool === 14);
g = api.createGame(rngQ([]));
g.frodo.x = 63 * T; g.frodo.y = 20 * T;
chk("V20 Elixier-Kauf ohne Gold: false", api.buyItem(g, "elixir") === false && g.gold === 12);
g.gold = 100;
chk("V20 Elixier-Kauf am Haendler: 100->70", api.buyItem(g, "elixir") === true && g.gold === 70 && g.inv.elixir === 1);
chk("V20 Mantel-Kauf: 70->30", api.buyItem(g, "cloak") === true && g.gold === 30 && g.inv.cloak === 1);
chk("V20 Mantel nur 1x: zweiter Kauf abgelehnt", api.buyItem(g, "cloak") === false && g.gold === 30 && g.inv.cloak === 1);
g = api.createGame(rngQ([]));
g.inv.elixir = 1;
chk("V20 Elixier ohne Verletzte: false", api.useItem(g, "elixir") === false && g.inv.elixir === 1);
g.heroes[0].hp = 15;
chk("V20 Elixier heilt um 80 (auf max 40 geklemmt)", api.useItem(g, "elixir") === true && g.heroes[0].hp === 40 && g.inv.elixir === 0);
g = api.createGame(rngQ([]));
g.t = 130;
g.frodo.x = 34 * T; g.frodo.y = 38 * T;
g.riders[0].x = 28 * T; g.riders[0].y = 38 * T; g.riders[0].toB = false;
api.tickWorld(g, 1);
chk("V20 Ohne Mantel: Reiter jagt nachts (Sicht 300)", g.riders[0].x > 28 * T);
g = api.createGame(rngQ([]));
g.t = 130;
g.inv.cloak = 1;
g.frodo.x = 34 * T; g.frodo.y = 38 * T;
g.riders[0].x = 28 * T; g.riders[0].y = 38 * T; g.riders[0].toB = false;
api.tickWorld(g, 1);
chk("V20 Mit Elbenmantel: Reiter patrouilliert weiter (Sicht 165)", g.riders[0].x < 28 * T);


/* ---- V21: Weite Welt (192x144, Bruchtal im Suedosten) ---- */
chk("V21 Karte: 4x so gross", api.MW * api.MH === 192 * 144);
chk("V21 RIVENDELL: Bruchtal im Suedosten (183,97)", api.RIVENDELL.x === 183 && api.RIVENDELL.y === 97);
chk("V21 Strasse: fuehrt bis ans neue Bruchtal", api.roadDist(183, 97) < 5 && api.roadDist(180, 94) === 0);
chk("V21 Strasse: neue Strecke im Osten", api.biomeAt(105, 43) === "road" && api.biomeAt(98, 40) === "road" && api.roadDist(105, 43) < 0.5);
chk("V21 biomeAt: Nordgebirge (141,8)=hills", api.biomeAt(141, 8) === "hills" && api.biomeAt(120, 12) === "hills" && api.biomeAt(183, 10) === "hills");
chk("V21 biomeAt: Ostwand (187,75)=hills", api.biomeAt(187, 75) === "hills" && api.biomeAt(185, 45) === "hills");
chk("V21 biomeAt: Duesterwald (118,56)=forest", api.biomeAt(118, 56) === "forest" && api.biomeAt(136, 62) === "forest");
chk("V21 biomeAt: Langwasser-See (151,106)=water", api.biomeAt(151, 106) === "water" && api.biomeAt(167, 119) === "water" && api.solidAt(151, 106) === true);
chk("V21 biomeAt: Suedmoor (42,96)=moor", api.biomeAt(42, 96) === "moor" && api.biomeAt(63, 103) === "moor" && api.solidAt(42, 96) === false);
chk("V21 biomeAt: Suedhuegel (20,82)=hills", api.biomeAt(20, 82) === "hills" && api.biomeAt(92, 86) === "hills");
chk("V21 Reiter: 2 neue Patrouillen im Osten", api.RIDER_PATROLS.length === 7 && api.RIDER_PATROLS[5].bx === 118 && api.RIDER_PATROLS[6].ax === 150);
g = api.createGame(rngQ([]));
g.invuln = 9999;
g.frodo.x = 183 * T; g.frodo.y = 97 * T;
api.tickWorld(g, 0.01);
chk("V21 Sieg am neuen Bruchtal", g.over === "won" && g.ev.some(l => l.indexOf("Bruchtal") >= 0));
g = api.createGame(rngQ([]));
g.invuln = 9999;
g.frodo.x = 105 * T; g.frodo.y = 43 * T; g.keys.r = true;
api.tickWorld(g, 1);
chk("V21 Tempo auf neuer Strasse: 104 px/s", near(g.frodo.x, 105 * T + 104));
chk("V21 Karte: altes Gebiet bleibt begehbar", api.solidAt(42, 96) === false && api.solidAt(141, 8) === false && api.solidAt(118, 56) === false);


/* ---- V23: Feldzug III (Nordgebirge, Langwasser-See, Duesterwald) ---- */
chk("V23 Gegner: Steinwaechter 150/18", api.ENEMIES.steinwaechter.hp === 150 && api.ENEMIES.steinwaechter.dmg === 18);
chk("V23 Gegner: Tiefenwaechter 125/16", api.ENEMIES.tiefenw.hp === 125 && api.ENEMIES.tiefenw.dmg === 16);
chk("V23 Gegner: Schattenwurm 105/14", api.ENEMIES.schattenwurm.hp === 105 && api.ENEMIES.schattenwurm.dmg === 14);
chk("V23 Quests: 3 neue mit Titel + Gold", api.QUESTS[8].id === "gebirge" && api.QUESTS[8].gold === 80 && !!api.QUESTS[8].title &&
  api.QUESTS[9].id === "langwasser" && api.QUESTS[9].gold === 75 && api.QUESTS[10].id === "duesterwald" && api.QUESTS[10].gold === 70);
chk("V23 Orte: Gebirge=Huegel, See-Ufer frei, Duesterwald=Wald", api.biomeAt(163, 13) === "hills" &&
  api.biomeAt(147, 92) !== "water" && api.solidAt(147, 92) === false && api.biomeAt(124, 71) === "forest");
g = api.createGame(rngQ([]));
g.invuln = 9999;
g.frodo.x = 160 * T; g.frodo.y = 10 * T;
api.tickWorld(g, 1);
chk("V23 Trigger: 136 px weg = kein Kampf", g.battle === null);
g.frodo.x = 162.5 * T; g.frodo.y = 12.5 * T;
api.tickWorld(g, 1);
chk("V23 Trigger: Steinwaechter-Kampf startet", g.battle !== null && g.battle.kind === "steinwaechter");
chk("V23 Kampf: Art und HP stimmen", g.battle.kind === "steinwaechter" && g.battle.hp === 150 && api.ENEMIES.steinwaechter.name === "Steinwächter");
g.heroes[0].hp = 2000; g.heroes[0].max = 2000;
g.battle.hp = 1;
for (let rr = 0; rr < 3 && g.battle; rr++) api.battleRound(g, "attack");
chk("V23 Sieg gegen Steinwaechter: 80 Gold + Elixier + Salbe", g.battle === null && g.gold === 12 + 80 && g.inv.elixir === 1 && g.inv.potion === 1 && g.quests[8].done === true);
g = api.createGame(rngQ([]));
g.invuln = 9999;
g.frodo.x = 146.5 * T; g.frodo.y = 91.5 * T;
api.tickWorld(g, 1);
chk("V23 Trigger: Tiefenwaechter am See", g.battle !== null && g.battle.kind === "tiefenw");
g.heroes[0].hp = 2000; g.heroes[0].max = 2000;
g.battle.hp = 1;
api.battleRound(g, "attack");
chk("V23 Sieg am See: 75 Gold + Fruehstueck", g.battle === null && g.gold === 12 + 75 && g.inv.meal === 1 && g.quests[9].done === true);
g = api.createGame(rngQ([0.2]));
g.invuln = 9999;
g.frodo.x = 124.5 * T; g.frodo.y = 70.5 * T;
api.tickWorld(g, 1);
chk("V23 Trigger: Schattenwurm im Duesterwald", g.battle !== null && g.battle.kind === "schattenwurm");
g.heroes[0].hp = 2000; g.heroes[0].max = 2000;
g.battle.hp = 1;
api.battleRound(g, "attack");
chk("V23 Sieg im Duesterwald: 70 Gold + Elixier", g.battle === null && g.gold === 12 + 70 && g.inv.elixir === 1 && g.quests[10].done === true);
g = api.createGame(rngQ([]));
g.invuln = 9999;
g.frodo.x = 162.5 * T; g.frodo.y = 12.5 * T;
api.tickWorld(g, 1);
g.battle.hp = 1;
g.heroes[0].hp = 2000; g.heroes[0].max = 2000;
api.battleRound(g, "flee");
chk("V23 Flucht: Steinwaechter haelt fest (schwere Flucht)", g.battle !== null && g.quests[8].cool === 0 && g.quests[8].done !== true);
g = api.createGame(rngQ([]));
g.invuln = 9999;
g.frodo.x = 124.5 * T; g.frodo.y = 70.5 * T;
api.tickWorld(g, 1);
g.battle.hp = 1;
g.heroes[0].hp = 2000; g.heroes[0].max = 2000;
api.battleRound(g, "flee");
chk("V23 Flucht: Schattenwurm laesst entkommen (Standard-Flucht)", g.quests[10].cool === 14 && g.invuln === 4);

/* ---- V24: Auenland (Smials, Bauernhoefe, Wolfs-Hoehle, Auerwald) ---- */
chk("V24 Gegner: Rudelfuehrer 60/11", api.ENEMIES.wolfsrudel.hp === 60 && api.ENEMIES.wolfsrudel.dmg === 11 && api.ENEMIES.wolfsrudel.name === "Rudelführer");
chk("V24 Gegner: Wildschwein 45/9", api.ENEMIES.eber.hp === 45 && api.ENEMIES.eber.dmg === 9 && api.ENEMIES.eber.name === "Wildschwein");
chk("V24 Quests: 13 mit Titel, Gold, Belohnung", api.QUESTS.length === 13 && api.QUESTS[11].id === "wolfsbau" && api.QUESTS[11].kind === "wolfsrudel" && api.QUESTS[11].gold === 35 && api.QUESTS[11].items.potion === 1 && api.QUESTS[12].id === "auerwald" && api.QUESTS[12].kind === "eber" && api.QUESTS[12].gold === 40 && api.QUESTS[12].items.meal === 1 && !!api.QUESTS[11].title && !!api.QUESTS[12].title);
chk("V24 Orte: Hoehle=Huegel, Auerwald=Wald, Smials+Hoefe=Haus", api.biomeAt(40, 10) === "hills" && api.biomeAt(27, 19) === "forest" && api.biomeAt(13, 46) === "house" && api.biomeAt(33, 34) === "house" && api.biomeAt(16, 57) === "house" && api.biomeAt(44, 30) === "house" && api.biomeAt(10, 52) === "house" && api.solidAt(13, 46) === true && api.solidAt(44, 30) === true);
g = api.createGame(rngQ([]));
g.invuln = 9999;
g.frodo.x = 42 * T; g.frodo.y = 12 * T;
api.tickWorld(g, 1);
chk("V24 Trigger: 90 px weg = kein Kampf", g.battle === null);
g.frodo.x = 40.5 * T; g.frodo.y = 10.5 * T;
api.tickWorld(g, 1);
chk("V24 Trigger: Rudelfuehrer-Kampf in der Hoehle startet", g.battle !== null && g.battle.kind === "wolfsrudel" && g.battle.hp === 60);
g.heroes[0].hp = 2000; g.heroes[0].max = 2000;
g.battle.hp = 1;
api.battleRound(g, "attack");
chk("V24 Sieg am Wolfsbau: 35 Gold + Salbe", g.battle === null && g.gold === 12 + 35 && g.inv.potion === 1 && g.quests[11].done === true);
g = api.createGame(rngQ([]));
g.invuln = 9999;
g.frodo.x = 27.5 * T; g.frodo.y = 19.5 * T;
api.tickWorld(g, 1);
chk("V24 Trigger: Wildschwein-Kampf im Auenwald startet", g.battle !== null && g.battle.kind === "eber" && g.battle.hp === 45);
g.heroes[0].hp = 2000; g.heroes[0].max = 2000;
g.battle.hp = 1;
api.battleRound(g, "attack");
chk("V24 Sieg im Auerwald: 40 Gold + Fruehstueck", g.battle === null && g.gold === 12 + 40 && g.inv.meal === 1 && g.quests[12].done === true);
g = api.createGame(rngQ([]));
g.invuln = 9999;
g.frodo.x = 40.5 * T; g.frodo.y = 10.5 * T;
api.tickWorld(g, 1);
g.battle.hp = 1;
g.heroes[0].hp = 2000; g.heroes[0].max = 2000;
api.battleRound(g, "flee");
chk("V24 Flucht: Rudelfuehrer haelt fest (schwere Flucht)", g.battle !== null && g.quests[11].cool === 0 && g.quests[11].done !== true);

console.log(pass + "/" + total + " Checks, " + fails.length + " FAIL");
if (fails.length){ console.error("FAILS: " + fails.join(" | ")); process.exit(1); }
