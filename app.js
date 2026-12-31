"use strict";

// Toepen-scorebord — webversie van Lievens Swift-app (Toepen_OK.swiftpm).
// Zelfde regels: rondes 1-2-3-4-5-6-6z-5-4-3-2-1, voorspellen hoeveel slagen
// je haalt, deler laatst en mag het totaal niet gelijk maken aan het aantal
// kaarten, juist = 10 + voorspelling (dubbel bij alle slagen vanaf 4 kaarten).

const APP_VERSIE = "2.21";
const OPSLAG_SLEUTEL = "toepen-spel-v1";
const OPSLAG_UNO = "uno-bewaarde-spellen-v1"; // oud, alleen Uno
const OPSLAG_BEWAARD = "bewaarde-spellen-v1"; // alle bewaarde spellen

// Wichels toepen: vast tot 6 kaarten. Massems toepen: tot zoveel kaarten als
// er in een spel van 52 passen, met een plafond van 10. Beide: oplopen tot
// het maximum, één ronde maximum zonder troef (z), terug afbouwen tot 1.
function maxKaarten(variant, aantalSpelers) {
  if (variant === "massems") return Math.min(10, Math.floor(52 / aantalSpelers));
  return 6;
}

// Kingen: exact 4 spelers. Deel 1 strafpunten, deel 2 troefrondes.
// type "aantal": aantal per speler ingeven (totaal moet kloppen),
// type "wie": aanduiden wie het had, type "zeven": 7de + laatste slag,
// type "troef": slagen ingeven + troefkleur kiezen.
const STRAF_RONDES = [
  { id: "minst-slagen", naam: "Minst slagen", sub: "−1/slag", type: "aantal", totaal: 13, puntenPer: -1 },
  { id: "minst-harten", naam: "Minst harten", sub: "−1/stuk", type: "aantal", totaal: 13, puntenPer: -1 },
  { id: "harten-heer", naam: "Geen harten heer", sub: "−5", type: "wie", punten: -5 },
  { id: "geen-dames", naam: "Geen dames", sub: "−2/stuk", type: "aantal", totaal: 4, puntenPer: -2 },
  { id: "geen-venten", naam: "Geen venten", sub: "−1/stuk", type: "aantal", totaal: 8, puntenPer: -1 },
  { id: "zeven-laatste", naam: "7 en de laatsten niet", sub: "−2 ; −3", type: "zeven" },
];

function troefRonde() {
  return { id: "troef", naam: "Troef", sub: "+1/slag", type: "troef", totaal: 13, puntenPer: 1 };
}

const KINGEN_RONDES = [...STRAF_RONDES, troefRonde(), troefRonde(), troefRonde(), troefRonde()];

function isKingen(variant) {
  return variant === "kingen" || variant === "dubbel-kingen";
}

function rondesVoor(variant, aantalSpelers) {
  if (variant === "kingen") return KINGEN_RONDES.map((r) => ({ ...r }));
  // Dubbel Kingen: rondes worden gekozen/toegevoegd tijdens het spel
  if (variant === "dubbel-kingen") return [];
  if (["youssef", "uno", "pietjesbak"].includes(variant)) return [];
  const max = maxKaarten(variant, aantalSpelers);
  const rondes = [];
  for (let k = 1; k <= max; k++) rondes.push({ kaarten: k, troef: true });
  rondes.push({ kaarten: max, troef: false }); // z-ronde: zonder troef
  for (let k = max - 1; k >= 1; k--) rondes.push({ kaarten: k, troef: true });
  return rondes;
}

const RONDES = rondesVoor("wichels", 5); // standaard, voor oude opgeslagen spellen

function rondeTitel(ronde) {
  return !ronde.troef ? `${ronde.kaarten}z` : String(ronde.kaarten);
}

function variantNaam(variant) {
  if (variant === "massems") return "Massems toepen";
  if (variant === "kingen") return "Kingen";
  if (variant === "dubbel-kingen") return "Dubbel Kingen";
  if (variant === "youssef") return "Youssef";
  if (variant === "uno") return "Uno";
  if (variant === "pietjesbak") return "Pietjesbak";
  return "Wichels toepen";
}

function puntenVoor(ronde, resultaat, variant) {
  if (!resultaat) return 0;
  if (variant === "youssef" || variant === "uno") return resultaat.straf || 0;
  if (variant === "pietjesbak") return 0;
  if (isKingen(variant)) {
    if (ronde.type === "aantal" || ronde.type === "troef") {
      return resultaat.aantal === null || resultaat.aantal === undefined
        ? 0 : resultaat.aantal * ronde.puntenPer;
    }
    if (ronde.type === "wie") return resultaat.aangeduid ? ronde.punten : 0;
    if (ronde.type === "zeven") {
      return (resultaat.zevende ? -2 : 0) + (resultaat.laatste ? -3 : 0);
    }
    return 0;
  }
  if (resultaat.voorspeld === null) return 0;
  // Dubbele punten: vanaf 4 kaarten alle slagen vragen.
  const dubbel = ronde.kaarten >= 4 && resultaat.voorspeld === ronde.kaarten;
  if (variant === "massems") {
    if (resultaat.gehaald === null || resultaat.gehaald === undefined) return 0;
    if (resultaat.gehaald === resultaat.voorspeld) {
      const punten = 10 + resultaat.voorspeld;
      return dubbel ? punten * 2 : punten;
    }
    const verlies = 10 + Math.abs(resultaat.gehaald - resultaat.voorspeld);
    return dubbel ? -verlies * 2 : -verlies;
  }
  if (resultaat.juist !== true) return 0;
  const punten = 10 + resultaat.voorspeld;
  return dubbel ? punten * 2 : punten;
}

function totaalPunten(speler, staat) {
  const rondes = (staat && staat.rondes) || RONDES;
  const variant = staat ? staat.variant : "wichels";
  return rondes.reduce((som, ronde, i) => som + puntenVoor(ronde, speler.resultaten[i], variant), 0);
}

function delerIndex(staat, rondeIndex) {
  return (staat.startDeler + rondeIndex) % staat.spelers.length;
}

function totaalVoorspeld(staat, rondeIndex) {
  return staat.spelers.reduce((som, s) => {
    const v = s.resultaten[rondeIndex].voorspeld;
    return som + (v === null ? 0 : v);
  }, 0);
}

// Het getal dat de deler niet mag voorspellen, zodra alle anderen voorspeld
// hebben. Anders null (nog niet te bepalen).
function verbodenVoorDeler(staat, rondeIndex) {
  const deler = delerIndex(staat, rondeIndex);
  let somAnderen = 0;
  for (let i = 0; i < staat.spelers.length; i++) {
    if (i === deler) continue;
    const v = staat.spelers[i].resultaten[rondeIndex].voorspeld;
    if (v === null) return null;
    somAnderen += v;
  }
  const kaarten = staat.rondes[rondeIndex].kaarten;
  const verboden = kaarten - somAnderen;
  return verboden >= 0 && verboden <= kaarten ? verboden : null;
}

// Wie als volgende moet voorspellen: met de klok mee vanaf de deler.
function volgendeVoorspeller(staat, rondeIndex) {
  const deler = delerIndex(staat, rondeIndex);
  for (let stap = 1; stap <= staat.spelers.length; stap++) {
    const i = (deler + stap) % staat.spelers.length;
    if (staat.spelers[i].resultaten[rondeIndex].voorspeld === null) return i;
  }
  return null;
}

function nieuweResultaten(rondes) {
  return (rondes || RONDES).map(() => ({
    voorspeld: null, juist: null, gehaald: null,
    aantal: null, aangeduid: false, zevende: false, laatste: false,
  }));
}

function totaalAantal(staat, rondeIndex) {
  return staat.spelers.reduce((som, sp) => {
    const a = sp.resultaten[rondeIndex].aantal;
    return som + (a === null || a === undefined ? 0 : a);
  }, 0);
}

// Is een Kingen-ronde volledig en correct ingevuld?
function kingenRondeKlaar(staat, rondeIndex) {
  const ronde = staat.rondes[rondeIndex];
  if (ronde.type === "aantal" || ronde.type === "troef") {
    const iedereen = staat.spelers.every(
      (sp) => sp.resultaten[rondeIndex].aantal !== null && sp.resultaten[rondeIndex].aantal !== undefined);
    if (!iedereen || totaalAantal(staat, rondeIndex) !== ronde.totaal) return false;
    if (ronde.type === "troef" && !(staat.troefKleuren && staat.troefKleuren[rondeIndex])) return false;
    return true;
  }
  if (ronde.type === "wie") {
    return staat.spelers.filter((sp) => sp.resultaten[rondeIndex].aangeduid).length === 1;
  }
  if (ronde.type === "zeven") {
    return staat.spelers.filter((sp) => sp.resultaten[rondeIndex].zevende).length === 1 &&
           staat.spelers.filter((sp) => sp.resultaten[rondeIndex].laatste).length === 1;
  }
  return false;
}

// ---------- Youssef ----------
function nieuweYoussefInvoer() {
  return { fase: "mohammed", mohammed: null, ali: null, hand: {},
           typSpeler: null, typTekst: "", typVers: true };
}

// ---------- Uno ----------
function nieuweUnoInvoer() {
  return { fase: "winnaar", winnaar: null, straf: {}, typSpeler: 0, typTekst: "", typVers: true };
}

// Bewaarde spellen (Wichels, Massems, Kingen, Dubbel Kingen, Uno):
// [{id, naam, datum, staat}] in localStorage. Oude Uno-lijst wordt overgenomen.
function laadBewaardeSpellen() {
  try {
    let lijst = JSON.parse(localStorage.getItem(OPSLAG_BEWAARD) || "null");
    if (!Array.isArray(lijst)) {
      const oud = JSON.parse(localStorage.getItem(OPSLAG_UNO) || "[]");
      lijst = Array.isArray(oud) ? oud : [];
      if (lijst.length) localStorage.setItem(OPSLAG_BEWAARD, JSON.stringify(lijst));
    }
    return lijst;
  } catch (e) { return []; }
}
function bewaarBewaardeSpellen(lijst) {
  try { localStorage.setItem(OPSLAG_BEWAARD, JSON.stringify(lijst)); } catch (e) { /* opslag vol */ }
}
function variantSymbool(variant) {
  return { wichels: "♥", massems: "♠", kingen: "👑", "dubbel-kingen": "👑👑",
           youssef: "🃏", uno: "🔴", pietjesbak: "🎲" }[variant] || "🃏";
}

// Strafpunten voor 1 ronde. hand: {spelerIndex: handpunten} voor actieve spelers.
function youssefStraf(mohammed, ali, hand) {
  const straf = {};
  const mHand = hand[mohammed];
  Object.keys(hand).forEach((sleutel) => {
    const i = Number(sleutel);
    if (i === mohammed) {
      straf[i] = (ali !== null && hand[ali] < mHand) ? (mHand - hand[ali]) * 10 : 0;
    } else if (ali !== null && i === ali) {
      straf[i] = hand[ali] > mHand ? (hand[ali] - mHand) * 10
        : hand[ali] === mHand ? 10 : 0;
    } else {
      straf[i] = Math.abs(hand[i] - mHand);
    }
  });
  return straf;
}

function totaalGehaald(staat, rondeIndex) {
  return staat.spelers.reduce((som, s) => {
    const g = s.resultaten[rondeIndex].gehaald;
    return som + (g === null || g === undefined ? 0 : g);
  }, 0);
}

function standaardStaat() {
  return {
    scherm: "setup",
    variant: "wichels",
    rondes: RONDES,
    troefKleuren: [],
    aantalSpelers: 5,
    namen: ["", "", "", "", ""],
    startDeler: 0,
    spelers: [],
    actieveRonde: 0,
  };
}

// ---------- Staat laden/bewaren ----------
let staat = standaardStaat();

function bewaar() {
  try { localStorage.setItem(OPSLAG_SLEUTEL, JSON.stringify(staat)); } catch (e) { /* opslag vol/geblokkeerd: spel loopt gewoon door */ }
}

function laad() {
  try {
    const ruw = localStorage.getItem(OPSLAG_SLEUTEL);
    if (!ruw) return;
    const geladen = JSON.parse(ruw);
    if (geladen && Array.isArray(geladen.namen) && Array.isArray(geladen.spelers)) {
      staat = Object.assign(standaardStaat(), geladen);
      if (!["massems", "kingen", "dubbel-kingen", "youssef", "uno", "pietjesbak"].includes(staat.variant)) staat.variant = "wichels";
      // Dubbel Kingen start bewust met een lege rondelijst (keuze per ronde)
      if (!Array.isArray(staat.rondes) ||
          (!staat.rondes.length && !["dubbel-kingen", "youssef", "uno", "pietjesbak"].includes(staat.variant))) {
        staat.rondes = rondesVoor(staat.variant, staat.aantalSpelers);
      }
      if (!Array.isArray(staat.troefKleuren)) staat.troefKleuren = [];
    }
  } catch (e) { /* kapotte opslag: opnieuw beginnen */ }
}

// ---------- Hulpjes ----------
function esc(tekst) {
  return String(tekst).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  }[c]));
}

let toastTimer = null;
function toonToast(bericht) {
  const el = document.getElementById("toast");
  el.textContent = bericht;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3200);
}

function spelerNaam(i) {
  const naam = (staat.namen[i] || "").trim();
  return naam || `Speler ${i + 1}`;
}

// ---------- Setup ----------
function renderSetup() {
  const velden = [];
  for (let i = 0; i < staat.aantalSpelers; i++) {
    velden.push(`<input class="naam-veld" data-naam="${i}" type="text" autocomplete="off"
      placeholder="Naam speler ${i + 1}" value="${esc(staat.namen[i] || "")}">`);
  }
  const opties = [];
  for (let i = 0; i < staat.aantalSpelers; i++) {
    opties.push(`<option value="${i}" ${i === staat.startDeler ? "selected" : ""}>${esc(spelerNaam(i))}</option>`);
  }
  const max = maxKaarten(staat.variant, staat.aantalSpelers);
  const rondesInfo = staat.variant === "massems"
    ? `${staat.aantalSpelers} spelers → rondes tot ${max} kaarten (${max}z), fout voorspeld kost punten`
    : staat.variant === "kingen"
      ? `Altijd 4 spelers · 6 straf rondes, daarna 4 troefrondes`
      : staat.variant === "dubbel-kingen"
        ? `Altijd 4 spelers · elke strafronde 2× naar keuze van de deler, daarna 8 troefrondes`
        : staat.variant === "youssef"
          ? `2 tot 10 spelers · Mohammed roept met max 5 op hand, Ali mag tegenroepen · afvallen bij 50 strafpunten`
          : staat.variant === "uno"
            ? `2 tot 10 spelers · iedereen telt zijn eigen kaarten als strafpunten · laagste totaal wint · spellen bewaren kan`
            : staat.variant === "pietjesbak"
              ? `Alleen de hoogste score van het spel wordt bijgehouden · streepjes op de bak zelf`
      : `Rondes tot 6 kaarten (6z), fout voorspeld = 0 punten`;
  document.getElementById("app").innerHTML = `
    <div class="setup">
      <div class="setup-label">Kies je spel</div>
      <div class="variant-keuze" role="group" aria-label="Spel kiezen">
        <button type="button" data-actie="variant" data-variant="wichels"
          class="spel-kaart ${staat.variant === "wichels" ? "gekozen" : ""}">
          <span class="spel-symbool">♠</span>
          <span class="spel-naam">Wichels toepen</span>
          <span class="spel-sub">3–8 spelers · tot 6 kaarten</span>
        </button>
        <button type="button" data-actie="variant" data-variant="massems"
          class="spel-kaart ${staat.variant === "massems" ? "gekozen" : ""}">
          <span class="spel-symbool">♣</span>
          <span class="spel-naam">Massems toepen</span>
          <span class="spel-sub">3–8 spelers · tot 10 kaarten</span>
        </button>
        <button type="button" data-actie="variant" data-variant="kingen"
          class="spel-kaart ${staat.variant === "kingen" ? "gekozen" : ""}">
          <span class="spel-symbool rood">♥</span>
          <span class="spel-naam">Kingen</span>
          <span class="spel-sub">4 spelers · straf + troef</span>
        </button>
        <button type="button" data-actie="variant" data-variant="dubbel-kingen"
          class="spel-kaart ${staat.variant === "dubbel-kingen" ? "gekozen" : ""}">
          <span class="spel-symbool rood">♦</span>
          <span class="spel-naam">Dubbel Kingen</span>
          <span class="spel-sub">4 spelers · deler kiest de rondes</span>
        </button>
        <button type="button" data-actie="variant" data-variant="youssef"
          class="spel-kaart ${staat.variant === "youssef" ? "gekozen" : ""}">
          <span class="spel-symbool">🃏</span>
          <span class="spel-naam">Youssef</span>
          <span class="spel-sub">2–10 spelers · Mohammed &amp; Ali · afvallen bij 50</span>
        </button>
        <button type="button" data-actie="variant" data-variant="uno"
          class="spel-kaart ${staat.variant === "uno" ? "gekozen" : ""}">
          <span class="spel-symbool">🔴</span>
          <span class="spel-naam">Uno</span>
          <span class="spel-sub">2–10 spelers · strafpunten · laagste wint</span>
        </button>
        <button type="button" data-actie="variant" data-variant="pietjesbak"
          class="spel-kaart breed ${staat.variant === "pietjesbak" ? "gekozen" : ""}">
          <span class="spel-symbool">🎲</span>
          <span class="spel-naam">Pietjesbak</span>
          <span class="spel-sub">hoogste score van het spel</span>
        </button>
      </div>
      <div class="variant-info">${rondesInfo}</div>
      ${isKingen(staat.variant) || staat.variant === "pietjesbak" ? "" : `
      <div class="stepper-row">
        <span>Aantal spelers</span>
        <span class="stepper">
          <button type="button" data-actie="minder-spelers" ${staat.aantalSpelers <= (["youssef", "uno", "pietjesbak"].includes(staat.variant) ? 2 : 3) ? "disabled" : ""} aria-label="Minder spelers">−</button>
          <span class="aantal">${staat.aantalSpelers}</span>
          <button type="button" data-actie="meer-spelers" ${staat.aantalSpelers >= (["youssef", "uno", "pietjesbak"].includes(staat.variant) ? 10 : 8) ? "disabled" : ""} aria-label="Meer spelers">+</button>
        </span>
      </div>`}
      ${staat.variant === "pietjesbak" ? "" : `
      <div class="setup-label">Spelers</div>
      <div class="namen-grid ${staat.aantalSpelers > 4 ? "twee-kolommen" : ""}">${velden.join("")}</div>`}
      ${["youssef", "pietjesbak"].includes(staat.variant) ? "" : `
      <label class="dealer-rij">
        <span>Wie deelt eerst?</span>
        <select id="start-deler">${opties.join("")}</select>
      </label>`}
      <button type="button" class="start-knop" data-actie="start">Start spel</button>
      ${bewaardeSpellenHtml()}
    </div>`;

  document.querySelectorAll("[data-naam]").forEach((veld) => {
    veld.addEventListener("input", () => {
      staat.namen[Number(veld.dataset.naam)] = veld.value;
      bewaar();
      // Naam in de deler-keuzelijst mee bijwerken zonder opnieuw te tekenen.
      const optie = document.querySelector(`#start-deler option[value="${veld.dataset.naam}"]`);
      if (optie) optie.textContent = spelerNaam(Number(veld.dataset.naam));
    });
  });
  const delerVeld = document.getElementById("start-deler");
  if (delerVeld) delerVeld.addEventListener("change", (e) => {
    staat.startDeler = Number(e.target.value);
    bewaar();
  });
}

function bewaardeSpellenHtml() {
  const lijst = laadBewaardeSpellen();
  if (!lijst.length) return "";
  const rijen = lijst.map((spel) => {
    const st = spel.staat || {};
    const spelers = (st.spelers || []).map((sp) => sp.naam).join(", ");
    const totaalRondes = (st.rondes || []).length;
    let voortgang;
    if (st.variant === "uno" || st.variant === "dubbel-kingen") {
      voortgang = `${totaalRondes} ronde${totaalRondes === 1 ? "" : "s"} gespeeld`;
    } else {
      const huidige = Math.min((st.actieveRonde ?? 0) + 1, totaalRondes);
      voortgang = `ronde ${huidige}/${totaalRondes}`;
    }
    const datum = new Date(spel.datum).toLocaleDateString("nl-BE",
      { day: "numeric", month: "short", year: "numeric" });
    return `<div class="bewaard-rij">
      <button type="button" class="bewaard-hoofd" data-actie="hervat-spel" data-id="${spel.id}">
        <span class="bewaard-naam">${variantSymbool(st.variant)} ${esc(spel.naam)}</span>
        <span class="bewaard-sub">${esc(variantNaam(st.variant))} · ${esc(spelers)} · ${voortgang} · ${datum}</span>
      </button>
      <button type="button" class="bewaard-verwijder" data-actie="verwijder-spel" data-id="${spel.id}"
        aria-label="Bewaard spel verwijderen">🗑</button>
    </div>`;
  }).join("");
  return `<div class="setup-label">Bewaarde spellen</div><div class="bewaard-lijst">${rijen}</div>`;
}

function startSpel() {
  staat.rondes = rondesVoor(staat.variant, staat.aantalSpelers);
  staat.troefKleuren = staat.rondes.map(() => null);
  staat.spelers = [];
  for (let i = 0; i < staat.aantalSpelers; i++) {
    staat.spelers.push({ naam: spelerNaam(i), resultaten: nieuweResultaten(staat.rondes) });
  }
  if (staat.startDeler >= staat.aantalSpelers) staat.startDeler = 0;
  staat.actieveRonde = ["dubbel-kingen", "youssef", "uno", "pietjesbak"].includes(staat.variant) ? null : 0;
  staat.youssef = nieuweYoussefInvoer();
  staat.uno = nieuweUnoInvoer();
  staat.pietjes = nieuwePietjes();
  staat.bewaardId = null;
  staat.bewaardNaam = null;
  staat.winnaar = null;
  staat.scherm = "spel";
  bewaar();
  render();
}

// ---------- Scoretabel ----------
function renderSpel() {
  if (isKingen(staat.variant)) { renderKingen(); return; }
  if (staat.variant === "youssef") { renderYoussef(); return; }
  if (staat.variant === "uno") { renderUno(); return; }
  if (staat.variant === "pietjesbak") { renderPietjesbak(); return; }
  const totalen = staat.spelers.map((speler) => totaalPunten(speler, staat));
  const hoogste = Math.max(...totalen, 0);
  const delerActief = staat.actieveRonde === null ? -1 : delerIndex(staat, staat.actieveRonde);

  const kop = staat.spelers.map((speler, i) => `
    <th class="speler">
      <div class="naam-kaart ${i === delerActief ? "deler" : ""}">
        ${i === delerActief ? '<span class="deler-label">Deler</span>' : ""}
        ${esc(speler.naam)}
      </div>
      <div class="totaal ${totalen[i] === hoogste && hoogste > 0 ? "leider" : ""}">${totalen[i]}</div>
    </th>`).join("");

  const rijen = staat.rondes.map((ronde, r) => {
    const actief = staat.actieveRonde === r;
    const totaal = totaalVoorspeld(staat, r);
    const verbodenTotaal = totaal === ronde.kaarten &&
      staat.spelers.every((s) => s.resultaten[r].voorspeld !== null);
    const deler = delerIndex(staat, r);
    const aanDeBeurt = actief ? volgendeVoorspeller(staat, r) : null;
    const verboden = actief ? verbodenVoorDeler(staat, r) : null;

    const cellen = staat.spelers.map((speler, i) => {
      const res = speler.resultaten[r];
      if (actief) {
        const hint = i === deler && verboden !== null
          ? `Deler mag geen <b>${verboden}</b>`
          : "&nbsp;";
        return `<td class="cel">
          <div class="picker ${i === aanDeBeurt ? "aan-de-beurt" : ""}">
            <button type="button" class="min" data-actie="voorspel-min" data-speler="${i}" aria-label="Minder voorspellen">⊖</button>
            <span class="waarde ${res.voorspeld === null ? "leeg" : ""}">${res.voorspeld === null ? "–" : res.voorspeld}</span>
            <button type="button" class="plus" data-actie="voorspel-plus" data-speler="${i}" aria-label="Meer voorspellen">⊕</button>
          </div>
          <div class="verboden-hint">${hint}</div>
          ${staat.variant === "massems" ? `
          <div class="gehaald-label">Gehaald</div>
          <div class="picker gehaald-picker">
            <button type="button" class="min" data-actie="gehaald-min" data-speler="${i}" aria-label="Minder gehaald">⊖</button>
            <span class="waarde ${res.gehaald === null || res.gehaald === undefined ? "leeg" : ""}">${res.gehaald === null || res.gehaald === undefined ? "–" : res.gehaald}</span>
            <button type="button" class="plus" data-actie="gehaald-plus" data-speler="${i}" aria-label="Meer gehaald">⊕</button>
          </div>` : `
          <div class="juist-fout">
            <button type="button" data-actie="juist" data-speler="${i}"
              class="${res.juist === true ? "gekozen-juist" : ""}" aria-label="Juist voorspeld">✔</button>
            <button type="button" data-actie="fout" data-speler="${i}"
              class="${res.juist === false ? "gekozen-fout" : ""}" aria-label="Fout voorspeld">✘</button>
          </div>`}
        </td>`;
      }
      if (staat.variant === "massems" && res.voorspeld !== null &&
          res.gehaald !== null && res.gehaald !== undefined) {
        const punten = puntenVoor(ronde, res, staat.variant);
        const juist = res.gehaald === res.voorspeld;
        return `<td class="cel"><span class="resultaat ${juist ? "juist" : "fout"}">
          ${res.voorspeld} → ${res.gehaald}<span class="punten">${punten > 0 ? "+" : ""}${punten} pt</span>
        </span></td>`;
      }
      if (res.voorspeld !== null && res.juist !== null) {
        const punten = puntenVoor(ronde, res, staat.variant);
        return `<td class="cel"><span class="resultaat ${res.juist ? "juist" : "fout"}">
          ${res.voorspeld}<span class="punten">${res.juist ? `+${punten}` : "0"} pt</span>
        </span></td>`;
      }
      if (res.voorspeld !== null) {
        return `<td class="cel"><span class="resultaat">${res.voorspeld}</span></td>`;
      }
      return `<td class="cel"></td>`;
    }).join("");

    return `<tr class="${actief ? "actief" : ""}">
      <td class="ronde-cel">
        <div class="ronde-nummer" data-actie="kies-ronde" data-ronde="${r}" role="button"
             aria-label="Ronde ${rondeTitel(ronde)} openen">${rondeTitel(ronde)}</div>
        ${!ronde.troef ? '<div class="ronde-sub">zonder troef</div>' : ""}
        ${actief ? `<div class="voorspeld-totaal ${verbodenTotaal ? "verboden" : ""}"
                      title="Totaal voorspeld">${totaal}</div>` : ""}
        ${actief && staat.variant === "massems" ? (() => {
          const gehaald = totaalGehaald(staat, r);
          const iedereen = staat.spelers.every((sp) => sp.resultaten[r].gehaald !== null && sp.resultaten[r].gehaald !== undefined);
          const klasse = gehaald === ronde.kaarten ? "" : (iedereen || gehaald > ronde.kaarten ? "verboden" : "neutraal");
          return `<div class="voorspeld-totaal ${klasse}" title="Totaal gehaald">${gehaald}/${ronde.kaarten}</div>`;
        })() : ""}
      </td>
      ${cellen}
    </tr>`;
  }).join("");

  const allesKlaar = staat.spelers.every((s) => s.resultaten.every((res) =>
    staat.variant === "massems"
      ? res.gehaald !== null && res.gehaald !== undefined
      : res.juist !== null));

  document.getElementById("app").innerHTML = `
    <div class="variant-titel">${variantNaam(staat.variant)}${staat.bewaardNaam ? ` · ${esc(staat.bewaardNaam)}` : ""}</div>
    <div class="tabel-wrap">
      <table>
        <thead><tr><th class="ronde-kop"></th>${kop}</tr></thead>
        <tbody>${rijen}</tbody>
      </table>
    </div>
    <div class="acties">
      ${allesKlaar ? '<button type="button" class="start-knop" data-actie="naar-einde">Naar de eindstand</button>' : ""}
      <button type="button" class="bewaar-knop" data-actie="bewaar-spel">💾 Bewaar spel</button>
      <button type="button" class="deel-knop" data-actie="deel-scores">📤 Deel scores</button>
      <button type="button" class="reset-knop" data-actie="reset">Reset spel</button>
    </div>`;
}


// ---------- Kingen ----------
let troefBewerkenRonde = null;

const TROEF_KLEUREN = [
  { symbool: "♠", naam: "schoppen", rood: false },
  { symbool: "♥", naam: "harten", rood: true },
  { symbool: "♦", naam: "ruiten", rood: true },
  { symbool: "♣", naam: "klaveren", rood: false },
];

function renderKingen() {
  const totalen = staat.spelers.map((speler) => totaalPunten(speler, staat));
  const hoogste = Math.max(...totalen);
  const laagste = Math.min(...totalen);
  const strafGekozen = staat.rondes.filter((r) => r.type !== "troef").length;
  const keuzeNodig = staat.variant === "dubbel-kingen" && staat.actieveRonde === null && strafGekozen < 12;
  const delerActief = staat.actieveRonde !== null
    ? delerIndex(staat, staat.actieveRonde)
    : keuzeNodig ? delerIndex(staat, staat.rondes.length) : -1;

  const kop = staat.spelers.map((speler, i) => `
    <th class="speler">
      <div class="naam-kaart ${i === delerActief ? "deler" : ""}">
        ${i === delerActief ? '<span class="deler-label">Deler</span>' : ""}
        ${esc(speler.naam)}
      </div>
      <div class="totaal ${totalen[i] === hoogste && hoogste > laagste ? "leider" : ""}">${totalen[i]}</div>
    </th>`).join("");

  const rijen = staat.rondes.map((ronde, r) => {
    const actief = staat.actieveRonde === r;
    const kleur = staat.troefKleuren ? staat.troefKleuren[r] : null;
    const kleurInfo = TROEF_KLEUREN.find((k) => k.symbool === kleur);

    let labelExtra = "";
    if (ronde.type === "troef" && actief) {
      const zichtbareKleuren = kleur && troefBewerkenRonde !== r
        ? TROEF_KLEUREN.filter((k) => k.symbool === kleur)
        : TROEF_KLEUREN;
      labelExtra = `<div class="troef-keuze" role="group" aria-label="Troefkleur kiezen">
        ${zichtbareKleuren.map((k) => `
          <button type="button" data-actie="troef-kleur" data-kleur="${k.symbool}"
            class="${k.rood ? "rood" : ""} ${kleur === k.symbool ? "gekozen" : ""}"
            aria-label="Troef ${k.naam}">${k.symbool}</button>`).join("")}
      </div>`;
    } else if (ronde.type === "troef" && kleurInfo) {
      labelExtra = `<div class="troef-gekozen ${kleurInfo.rood ? "rood" : ""}">${kleurInfo.symbool} ${kleurInfo.naam}</div>`;
    }
    if (actief && (ronde.type === "aantal" || ronde.type === "troef")) {
      const totaal = totaalAantal(staat, r);
      const iedereen = staat.spelers.every(
        (sp) => sp.resultaten[r].aantal !== null && sp.resultaten[r].aantal !== undefined);
      const klasse = totaal === ronde.totaal ? "" : (iedereen || totaal > ronde.totaal ? "verboden" : "neutraal");
      labelExtra += `<div class="voorspeld-totaal ${klasse}" title="Totaal ingegeven">${totaal}/${ronde.totaal}</div>`;
    }

    const cellen = staat.spelers.map((speler, i) => {
      const res = speler.resultaten[r];
      const punten = puntenVoor(ronde, res, "kingen");
      if (actief) {
        if (ronde.type === "aantal" || ronde.type === "troef") {
          return `<td class="cel">
            <div class="picker">
              <button type="button" class="min" data-actie="aantal-min" data-speler="${i}" aria-label="Minder">⊖</button>
              <span class="waarde ${res.aantal === null || res.aantal === undefined ? "leeg" : ""}">${res.aantal === null || res.aantal === undefined ? "–" : res.aantal}</span>
              <button type="button" class="plus" data-actie="aantal-plus" data-speler="${i}" aria-label="Meer">⊕</button>
            </div>
            <div class="verboden-hint">${res.aantal === null || res.aantal === undefined ? "&nbsp;" : `${punten > 0 ? "+" : ""}${punten} pt`}</div>
          </td>`;
        }
        if (ronde.type === "wie") {
          return `<td class="cel">
            <button type="button" data-actie="wie" data-speler="${i}"
              class="wie-knop ${res.aangeduid ? "gekozen" : ""}" aria-label="${esc(speler.naam)} had harten heer">♥H</button>
            <div class="verboden-hint">${res.aangeduid ? "−5 pt" : "&nbsp;"}</div>
          </td>`;
        }
        // zeven
        return `<td class="cel">
          <div class="zeven-knoppen">
            <button type="button" data-actie="zevende" data-speler="${i}"
              class="${res.zevende ? "gekozen" : ""}">7de</button>
            <button type="button" data-actie="laatste" data-speler="${i}"
              class="${res.laatste ? "gekozen" : ""}">Laatste</button>
          </div>
          <div class="verboden-hint">${punten !== 0 ? `${punten} pt` : "&nbsp;"}</div>
        </td>`;
      }
      const klaar = kingenRondeKlaar(staat, r);
      if (!klaar && punten === 0 &&
          (res.aantal === null || res.aantal === undefined) && !res.aangeduid && !res.zevende && !res.laatste) {
        return `<td class="cel"></td>`;
      }
      let detail = "";
      if (ronde.type === "aantal" || ronde.type === "troef") detail = String(res.aantal ?? "–");
      else if (ronde.type === "wie") detail = res.aangeduid ? "♥H" : "—";
      else detail = [res.zevende ? "7de" : null, res.laatste ? "laatste" : null].filter(Boolean).join(" + ") || "—";
      return `<td class="cel"><span class="resultaat ${punten < 0 ? "fout" : punten > 0 ? "juist" : ""}">
        ${detail}<span class="punten">${punten > 0 ? "+" : ""}${punten} pt</span>
      </span></td>`;
    }).join("");

    const eersteTroef = ronde.type === "troef" && r > 0 && staat.rondes[r - 1].type !== "troef";
    return `<tr class="${actief ? "actief" : ""} ${eersteTroef ? "deel-grens" : ""}">
      <td class="ronde-cel kingen-label">
        <div class="kingen-naam" data-actie="kies-ronde" data-ronde="${r}" role="button"
             aria-label="Ronde ${esc(ronde.naam)} openen">${esc(ronde.naam)}</div>
        <div class="ronde-sub">${esc(ronde.sub)}</div>
        ${labelExtra}
      </td>
      ${cellen}
    </tr>`;
  }).join("");

  const verwacht = staat.variant === "dubbel-kingen" ? 20 : 10;
  const allesKlaar = staat.rondes.length === verwacht &&
    staat.rondes.every((_, r) => kingenRondeKlaar(staat, r));

  let keuzePaneel = "";
  if (keuzeNodig) {
    const delerNaam = staat.spelers[delerActief].naam;
    keuzePaneel = `
    <div class="keuze-paneel">
      <div class="keuze-titel">${esc(delerNaam)} deelt en kiest de strafronde</div>
      <div class="keuze-knoppen">
        ${STRAF_RONDES.map((sr) => {
          const gespeeld = staat.rondes.filter((r) => r.id === sr.id).length;
          const resterend = 2 - gespeeld;
          return `<button type="button" data-actie="strafronde" data-ronde="${sr.id}"
            ${resterend === 0 ? "disabled" : ""}>
            ${esc(sr.naam)}<span class="keuze-sub">${esc(sr.sub)} · nog ${resterend}×</span>
          </button>`;
        }).join("")}
      </div>
    </div>`;
  }

  document.getElementById("app").innerHTML = `
    <div class="variant-titel">${variantNaam(staat.variant)}${staat.bewaardNaam ? ` · ${esc(staat.bewaardNaam)}` : ""}</div>
    ${keuzePaneel}
    <div class="tabel-wrap">
      <table class="tabel-kingen">
        <thead><tr><th class="ronde-kop kingen-label"></th>${kop}</tr></thead>
        <tbody>${rijen}</tbody>
      </table>
    </div>
    <div class="acties">
      ${allesKlaar ? '<button type="button" class="start-knop" data-actie="naar-einde">Naar de eindstand</button>' : ""}
      <button type="button" class="bewaar-knop" data-actie="bewaar-spel">💾 Bewaar spel</button>
      <button type="button" class="deel-knop" data-actie="deel-scores">📤 Deel scores</button>
      <button type="button" class="reset-knop" data-actie="reset">Reset spel</button>
    </div>`;
}

function voegRondeToe(ronde) {
  staat.rondes.push({ ...ronde });
  if (!Array.isArray(staat.troefKleuren)) staat.troefKleuren = [];
  staat.troefKleuren.push(null);
  staat.spelers.forEach((sp) => sp.resultaten.push({
    voorspeld: null, juist: null, gehaald: null,
    aantal: null, aangeduid: false, zevende: false, laatste: false,
  }));
}

function kiesStrafronde(id) {
  const sr = STRAF_RONDES.find((r) => r.id === id);
  if (!sr) return;
  if (staat.rondes.filter((r) => r.id === id).length >= 2) return;
  voegRondeToe(sr);
  staat.actieveRonde = staat.rondes.length - 1;
  bewaar();
  render();
}

function gaNaarVolgendeRonde(r) {
  troefBewerkenRonde = null;
  const onvolledig = staat.rondes.findIndex((_, i) => !kingenRondeKlaar(staat, i));
  if (onvolledig !== -1) {
    staat.actieveRonde = onvolledig;
  } else if (staat.variant === "dubbel-kingen" &&
             staat.rondes.filter((x) => x.type !== "troef").length < 12) {
    staat.actieveRonde = null; // deler kiest de volgende strafronde
  } else if (staat.variant === "dubbel-kingen" &&
             staat.rondes.filter((x) => x.type === "troef").length < 8) {
    while (staat.rondes.filter((x) => x.type === "troef").length < 8) voegRondeToe(troefRonde());
    staat.actieveRonde = 12;
  } else {
    staat.actieveRonde = null;
    staat.scherm = "einde";
  }
  bewaar();
}

function controleerKingenRonde(r) {
  const ronde = staat.rondes[r];
  if (ronde.type === "aantal" || ronde.type === "troef") {
    const totaal = totaalAantal(staat, r);
    if (totaal !== ronde.totaal) return;
    // Totaal bereikt: wie nog niets heeft, heeft er duidelijk 0
    staat.spelers.forEach((sp) => {
      if (sp.resultaten[r].aantal === null || sp.resultaten[r].aantal === undefined) {
        sp.resultaten[r].aantal = 0;
      }
    });
    bewaar();
    if (ronde.type === "troef" && !(staat.troefKleuren && staat.troefKleuren[r])) {
      toonToast("Kies eerst de troefkleur links bij de ronde.");
      return;
    }
  }
  if (kingenRondeKlaar(staat, r)) gaNaarVolgendeRonde(r);
}

function wijzigAantal(spelerIndex, richting) {
  const r = staat.actieveRonde;
  if (r === null) return;
  const ronde = staat.rondes[r];
  const res = staat.spelers[spelerIndex].resultaten[r];
  let nieuw = res.aantal === null || res.aantal === undefined
    ? (richting > 0 ? 0 : ronde.totaal)
    : res.aantal + richting;
  if (nieuw < 0 || nieuw > ronde.totaal) return;
  res.aantal = nieuw;
  bewaar();
  controleerKingenRonde(r);
  render();
}

function kiesWie(spelerIndex, veld) {
  const r = staat.actieveRonde;
  if (r === null) return;
  staat.spelers.forEach((sp, i) => { sp.resultaten[r][veld] = i === spelerIndex; });
  bewaar();
  controleerKingenRonde(r);
  render();
}

function kiesTroefKleur(kleur) {
  const r = staat.actieveRonde;
  if (r === null) return;
  if (!Array.isArray(staat.troefKleuren)) staat.troefKleuren = staat.rondes.map(() => null);
  if (staat.troefKleuren[r] === kleur && troefBewerkenRonde !== r) {
    // Nogmaals tikken op de gekozen kleur: alle kleuren terug tonen
    troefBewerkenRonde = r;
    render();
    return;
  }
  staat.troefKleuren[r] = kleur;
  troefBewerkenRonde = null;
  bewaar();
  controleerKingenRonde(r);
  render();
}


// ---------- Youssef-scherm ----------
function youssefTotalen() {
  return staat.spelers.map((sp) => totaalPunten(sp, staat));
}
function youssefActief(totalen) {
  return staat.spelers.map((_, i) => i).filter((i) => totalen[i] < 50);
}

function renderYoussef() {
  if (!staat.youssef) staat.youssef = nieuweYoussefInvoer();
  const invoer = staat.youssef;
  const totalen = youssefTotalen();
  const actief = youssefActief(totalen);
  const laagsteActief = actief.length ? Math.min(...actief.map((i) => totalen[i])) : null;

  const kop = staat.spelers.map((speler, i) => {
    const afgevallen = totalen[i] >= 50;
    return `
    <th class="speler">
      <div class="naam-kaart ${afgevallen ? "afgevallen" : ""}">
        ${afgevallen ? '<span class="deler-label afgevallen-label">Afgevallen</span>' : ""}
        ${esc(speler.naam)}
      </div>
      <div class="totaal ${!afgevallen && totalen[i] === laagsteActief ? "leider" : ""}">${totalen[i]}</div>
    </th>`;
  }).join("");

  const rijen = staat.rondes.map((ronde, r) => {
    const cellen = staat.spelers.map((speler, i) => {
      const res = speler.resultaten[r];
      if (!res || res.hand === null || res.hand === undefined) return `<td class="cel"></td>`;
      const rol = i === ronde.mohammed ? "Mohammed" : i === ronde.ali ? "Ali" : "";
      return `<td class="cel"><span class="resultaat ${res.straf > 0 ? "fout" : "juist"}">
        ${rol ? `<span class="rol-label">${rol}</span>` : ""}${res.hand} op hand
        <span class="punten">+${res.straf} straf</span>
      </span></td>`;
    }).join("");
    return `<tr>
      <td class="ronde-cel kingen-label">
        <div class="kingen-naam">Ronde ${r + 1}</div>
        <div class="ronde-sub">M: ${esc(staat.spelers[ronde.mohammed].naam)}${ronde.ali !== null ? ` · A: ${esc(staat.spelers[ronde.ali].naam)}` : ""}</div>
      </td>
      ${cellen}
    </tr>`;
  }).join("");

  let paneel = "";
  if (invoer.fase === "mohammed") {
    paneel = `
    <div class="keuze-paneel">
      <div class="keuze-titel">Wie riep Mohammed?</div>
      <div class="keuze-knoppen">
        ${actief.map((i) => `<button type="button" data-actie="y-mohammed" data-speler="${i}">${esc(staat.spelers[i].naam)}</button>`).join("")}
      </div>
    </div>`;
  } else if (invoer.fase === "ali") {
    paneel = `
    <div class="keuze-paneel">
      <div class="keuze-titel">${esc(staat.spelers[invoer.mohammed].naam)} riep Mohammed. Riep er iemand Ali?</div>
      <div class="keuze-knoppen">
        ${actief.filter((i) => i !== invoer.mohammed).map((i) =>
          `<button type="button" data-actie="y-ali" data-speler="${i}">${esc(staat.spelers[i].naam)}</button>`).join("")}
        <button type="button" data-actie="y-geen-ali">Geen Ali</button>
      </div>
      <button type="button" class="terug-knop" data-actie="y-opnieuw">Opnieuw kiezen</button>
    </div>`;
  } else {
    if (invoer.typSpeler === null || invoer.typSpeler === undefined || !actief.includes(invoer.typSpeler)) {
      invoer.typSpeler = actief.includes(invoer.mohammed) ? invoer.mohammed : actief[0];
      invoer.typTekst = invoer.hand[invoer.typSpeler] === undefined || invoer.hand[invoer.typSpeler] === null
        ? "" : String(invoer.hand[invoer.typSpeler]);
      invoer.typVers = true;
    }
    const mHand = invoer.hand[invoer.mohammed];
    const mohammedTeVeel = mHand !== undefined && mHand !== null && mHand > 5;
    const iedereen = actief.every((i) => invoer.hand[i] !== undefined && invoer.hand[i] !== null);
    paneel = `
    <div class="keuze-paneel">
      <div class="keuze-titel">Handpunten ingeven
        <span class="keuze-sub">Mohammed: ${esc(staat.spelers[invoer.mohammed].naam)}${invoer.ali !== null ? ` · Ali: ${esc(staat.spelers[invoer.ali].naam)}` : " · geen Ali"}</span>
      </div>
      <div class="hand-rijen">
        ${actief.map((i) => {
          const waarde = invoer.hand[i];
          const rol = i === invoer.mohammed ? "Mohammed" : i === invoer.ali ? "Ali" : "";
          const gekozen = i === invoer.typSpeler;
          const toon = gekozen && invoer.typTekst !== "" && invoer.typTekst !== undefined
            ? invoer.typTekst
            : (waarde === undefined || waarde === null ? "–" : waarde);
          return `<button type="button" class="hand-rij ${gekozen ? "gekozen" : ""}"
            data-actie="y-selecteer" data-speler="${i}">
            <span class="hand-naam">${esc(staat.spelers[i].naam)}${rol ? ` <span class="rol-label">${rol}</span>` : ""}</span>
            <span class="hand-waarde ${toon === "–" ? "leeg" : ""}">${toon}</span>
          </button>`;
        }).join("")}
      </div>
      <div class="cijferklavier" role="group" aria-label="Handpunten intikken">
        ${[1,2,3,4,5,6,7,8,9].map((c) =>
          `<button type="button" data-actie="y-cijfer" data-cijfer="${c}">${c}</button>`).join("")}
        <button type="button" data-actie="y-teken" aria-label="Minteken">±</button>
        <button type="button" data-actie="y-cijfer" data-cijfer="0">0</button>
        <button type="button" data-actie="y-wis" aria-label="Wissen">⌫</button>
      </div>
      <button type="button" class="terug-knop" data-actie="y-volgende">Volgende speler ↓</button>
      ${mohammedTeVeel ? `<div class="waarschuwing">Mohammed mag maximum 5 op hand hebben, nu staat er ${mHand}.</div>` : ""}
      <button type="button" class="start-knop afsluit-knop" data-actie="y-afsluiten"
        ${!iedereen || mohammedTeVeel ? "disabled" : ""}>Ronde afsluiten</button>
      <button type="button" class="terug-knop" data-actie="y-opnieuw">Opnieuw kiezen</button>
    </div>`;
  }

  document.getElementById("app").innerHTML = `
    <div class="variant-titel">Youssef</div>
    ${paneel}
    <div class="tabel-wrap">
      <table class="tabel-kingen">
        <thead><tr><th class="ronde-kop kingen-label"></th>${kop}</tr></thead>
        <tbody>${rijen}</tbody>
      </table>
    </div>
    <div class="acties">
      ${staat.rondes.length ? '<button type="button" class="reset-knop" data-actie="y-undo">Laatste ronde ongedaan maken</button>' : ""}
      <button type="button" class="deel-knop" data-actie="deel-scores">📤 Deel scores</button>
      <button type="button" class="reset-knop" data-actie="reset">Reset spel</button>
    </div>`;
}

function youssefTypSync() {
  const invoer = staat.youssef;
  const tekst = invoer.typTekst || "";
  if (tekst === "" || tekst === "-") {
    delete invoer.hand[invoer.typSpeler];
  } else {
    invoer.hand[invoer.typSpeler] = parseInt(tekst, 10);
  }
}

function youssefSelecteer(spelerIndex) {
  const invoer = staat.youssef;
  invoer.typSpeler = spelerIndex;
  invoer.typTekst = invoer.hand[spelerIndex] === undefined || invoer.hand[spelerIndex] === null
    ? "" : String(invoer.hand[spelerIndex]);
  invoer.typVers = true;
  bewaar();
  render();
}

function youssefCijfer(cijfer) {
  const invoer = staat.youssef;
  if (invoer.typVers) {
    invoer.typTekst = (invoer.typTekst || "").startsWith("-") ? "-" + cijfer : String(cijfer);
    invoer.typVers = false;
  } else {
    const cijfers = (invoer.typTekst || "").replace("-", "");
    if (cijfers.length >= 3) return;
    invoer.typTekst = (invoer.typTekst || "") + cijfer;
  }
  youssefTypSync();
  bewaar();
  render();
}

function youssefTeken() {
  const invoer = staat.youssef;
  invoer.typTekst = (invoer.typTekst || "").startsWith("-")
    ? invoer.typTekst.slice(1)
    : "-" + (invoer.typTekst || "");
  invoer.typVers = false;
  youssefTypSync();
  bewaar();
  render();
}

function youssefWis() {
  const invoer = staat.youssef;
  invoer.typTekst = (invoer.typTekst || "").slice(0, -1);
  invoer.typVers = false;
  youssefTypSync();
  bewaar();
  render();
}

function youssefVolgende() {
  const totalen = youssefTotalen();
  const actief = youssefActief(totalen);
  const invoer = staat.youssef;
  const volgorde = [invoer.mohammed];
  if (invoer.ali !== null && invoer.ali !== undefined) volgorde.push(invoer.ali);
  actief.forEach((i) => { if (!volgorde.includes(i)) volgorde.push(i); });
  const huidig = volgorde.indexOf(invoer.typSpeler);
  const volgende = volgorde[(huidig + 1) % volgorde.length];
  youssefSelecteer(volgende);
}

function youssefSluitRondeAf() {
  const invoer = staat.youssef;
  const totalenVoor = youssefTotalen();
  const actiefVoor = youssefActief(totalenVoor);
  if (!actiefVoor.every((i) => invoer.hand[i] !== undefined && invoer.hand[i] !== null)) return;
  if (invoer.hand[invoer.mohammed] > 5) return;
  const straf = youssefStraf(invoer.mohammed, invoer.ali, invoer.hand);
  staat.rondes.push({ type: "youssef", mohammed: invoer.mohammed, ali: invoer.ali });
  staat.spelers.forEach((sp, i) => {
    sp.resultaten.push(actiefVoor.includes(i)
      ? { hand: invoer.hand[i], straf: straf[i] }
      : { hand: null, straf: 0 });
  });
  staat.youssef = nieuweYoussefInvoer();
  const totalen = youssefTotalen();
  const actiefNa = youssefActief(totalen);
  if (actiefNa.length <= 1) {
    staat.winnaar = actiefNa.length === 1
      ? actiefNa[0]
      : actiefVoor.reduce((beste, i) => (totalen[i] < totalen[beste] ? i : beste), actiefVoor[0]);
    staat.scherm = "einde";
  }
  bewaar();
  render();
}

function youssefUndo() {
  if (!staat.rondes.length) return;
  staat.rondes.pop();
  staat.spelers.forEach((sp) => sp.resultaten.pop());
  staat.youssef = nieuweYoussefInvoer();
  staat.winnaar = null;
  staat.scherm = "spel";
  bewaar();
  render();
}


// ---------- Uno-scherm ----------
function unoTotalen() {
  return staat.spelers.map((sp) => totaalPunten(sp, staat));
}

function renderUno() {
  if (!staat.uno) staat.uno = nieuweUnoInvoer();
  const invoer = staat.uno;
  const totalen = unoTotalen();
  const laagste = Math.min(...totalen);
  const deler = delerIndex(staat, staat.rondes.length);
  if (invoer.fase === "straf" &&
      (invoer.typSpeler === invoer.winnaar || invoer.typSpeler === null ||
       invoer.typSpeler === undefined || invoer.typSpeler >= staat.spelers.length)) {
    invoer.typSpeler = staat.spelers.findIndex((_, i) => i !== invoer.winnaar);
    invoer.typTekst = invoer.straf[invoer.typSpeler] === undefined || invoer.straf[invoer.typSpeler] === null
      ? "" : String(invoer.straf[invoer.typSpeler]);
    invoer.typVers = true;
  }

  const kop = staat.spelers.map((speler, i) => `
    <th class="speler">
      <div class="naam-kaart ${i === deler ? "deler" : ""}">
        ${i === deler ? '<span class="deler-label">Deler</span>' : ""}
        ${esc(speler.naam)}
      </div>
      <div class="totaal ${totalen[i] === laagste ? "leider" : ""}">${totalen[i]}</div>
    </th>`).join("");

  const rijen = staat.rondes.map((ronde, r) => {
    const rondeDeler = ronde.deler !== undefined && ronde.deler !== null
      ? ronde.deler : delerIndex(staat, r);
    const cellen = staat.spelers.map((speler, i) => {
      const res = speler.resultaten[r];
      if (!res || res.straf === null || res.straf === undefined) return `<td class="cel"></td>`;
      const gewonnen = ronde.winnaar !== undefined && ronde.winnaar !== null
        ? i === ronde.winnaar : res.straf === 0;
      return `<td class="cel"><span class="resultaat ${gewonnen ? "juist" : "fout"}">
        ${gewonnen ? "gewonnen 🎉" : "+" + res.straf}
      </span></td>`;
    }).join("");
    return `<tr>
      <td class="ronde-cel kingen-label">
        <div class="kingen-naam">Ronde ${r + 1}</div>
        <div class="ronde-sub">Deler: ${esc(staat.spelers[rondeDeler].naam)}</div>
      </td>
      ${cellen}
    </tr>`;
  }).join("");

  let paneel = "";
  if (invoer.fase !== "straf" || invoer.winnaar === null || invoer.winnaar === undefined) {
    paneel = `
    <div class="keuze-paneel">
      <div class="keuze-titel">Wie won ronde ${staat.rondes.length + 1}?
        <span class="keuze-sub">${esc(staat.spelers[deler].naam)} deelt deze ronde</span>
      </div>
      <div class="keuze-knoppen">
        ${staat.spelers.map((speler, i) =>
          `<button type="button" data-actie="u-winnaar" data-speler="${i}">${esc(speler.naam)}</button>`).join("")}
      </div>
    </div>`;
  } else {
    const rest = staat.spelers.map((_, i) => i).filter((i) => i !== invoer.winnaar);
    const iedereen = rest.every((i) => invoer.straf[i] !== undefined && invoer.straf[i] !== null);
    paneel = `
    <div class="keuze-paneel">
      <div class="keuze-titel">${esc(staat.spelers[invoer.winnaar].naam)} won ronde ${staat.rondes.length + 1} 🎉
        <span class="keuze-sub">Strafpunten van de rest ingeven · ${esc(staat.spelers[deler].naam)} deelde</span>
      </div>
      <div class="hand-rijen">
        ${staat.spelers.map((speler, i) => {
          if (i === invoer.winnaar) {
            return `<div class="hand-rij gekozen">
              <span class="hand-naam">${esc(speler.naam)} <span class="rol-label">Winnaar</span></span>
              <span class="hand-waarde">0</span>
            </div>`;
          }
          const waarde = invoer.straf[i];
          const gekozen = i === invoer.typSpeler;
          const toon = gekozen && invoer.typTekst !== "" && invoer.typTekst !== undefined
            ? invoer.typTekst
            : (waarde === undefined || waarde === null ? "–" : waarde);
          return `<button type="button" class="hand-rij ${gekozen ? "gekozen" : ""}"
            data-actie="u-selecteer" data-speler="${i}">
            <span class="hand-naam">${esc(speler.naam)}</span>
            <span class="hand-waarde ${toon === "–" ? "leeg" : ""}">${toon}</span>
          </button>`;
        }).join("")}
      </div>
      <div class="cijferklavier" role="group" aria-label="Strafpunten intikken">
        ${[1,2,3,4,5,6,7,8,9].map((c) =>
          `<button type="button" data-actie="u-cijfer" data-cijfer="${c}">${c}</button>`).join("")}
        <button type="button" data-actie="u-wis" aria-label="Wissen">⌫</button>
        <button type="button" data-actie="u-cijfer" data-cijfer="0">0</button>
        <button type="button" data-actie="u-volgende" aria-label="Volgende speler">↓</button>
      </div>
      <button type="button" class="start-knop afsluit-knop" data-actie="u-afsluiten"
        ${!iedereen ? "disabled" : ""}>Ronde afsluiten</button>
      <button type="button" class="terug-knop" data-actie="u-opnieuw">Andere winnaar kiezen</button>
    </div>`;
  }

  document.getElementById("app").innerHTML = `
    <div class="variant-titel">Uno${staat.bewaardNaam ? ` · ${esc(staat.bewaardNaam)}` : ""}</div>
    ${paneel}
    <div class="tabel-wrap">
      <table class="tabel-kingen">
        <thead><tr><th class="ronde-kop kingen-label"></th>${kop}</tr></thead>
        <tbody>${rijen}</tbody>
      </table>
    </div>
    <div class="acties">
      <button type="button" class="bewaar-knop" data-actie="bewaar-spel">💾 Bewaar spel</button>
      <button type="button" class="deel-knop" data-actie="deel-scores">📤 Deel scores</button>
      ${staat.rondes.length ? '<button type="button" class="reset-knop" data-actie="u-undo">Laatste ronde ongedaan maken</button>' : ""}
      ${staat.rondes.length ? '<button type="button" class="reset-knop" data-actie="u-stop">Stop spel · eindstand</button>' : ""}
      <button type="button" class="reset-knop" data-actie="reset">Reset spel</button>
    </div>`;
}

function unoTypSync() {
  const invoer = staat.uno;
  if (!invoer.typTekst) delete invoer.straf[invoer.typSpeler];
  else invoer.straf[invoer.typSpeler] = parseInt(invoer.typTekst, 10);
}
function unoSelecteer(i) {
  staat.uno.typSpeler = i;
  staat.uno.typTekst = staat.uno.straf[i] === undefined || staat.uno.straf[i] === null
    ? "" : String(staat.uno.straf[i]);
  staat.uno.typVers = true;
  bewaar(); render();
}
function unoCijfer(cijfer) {
  const invoer = staat.uno;
  if (invoer.typVers) {
    invoer.typTekst = String(cijfer);
    invoer.typVers = false;
  } else {
    if ((invoer.typTekst || "").length >= 3) return;
    invoer.typTekst = (invoer.typTekst || "") + cijfer;
  }
  unoTypSync(); bewaar(); render();
}
function unoWis() {
  staat.uno.typTekst = (staat.uno.typTekst || "").slice(0, -1);
  staat.uno.typVers = false;
  unoTypSync(); bewaar(); render();
}
function unoSluitRondeAf() {
  const invoer = staat.uno;
  if (invoer.winnaar === null || invoer.winnaar === undefined) return;
  const rest = staat.spelers.map((_, i) => i).filter((i) => i !== invoer.winnaar);
  if (!rest.every((i) => invoer.straf[i] !== undefined && invoer.straf[i] !== null)) return;
  staat.rondes.push({ type: "uno", winnaar: invoer.winnaar,
    deler: delerIndex(staat, staat.rondes.length) });
  staat.spelers.forEach((sp, i) =>
    sp.resultaten.push({ straf: i === invoer.winnaar ? 0 : invoer.straf[i] }));
  staat.uno = nieuweUnoInvoer();
  bewaar(); render();
}
function unoUndo() {
  if (!staat.rondes.length) return;
  staat.rondes.pop();
  staat.spelers.forEach((sp) => sp.resultaten.pop());
  staat.uno = nieuweUnoInvoer();
  staat.scherm = "spel";
  bewaar(); render();
}

// ---------- Spel bewaren / hervatten / verwijderen ----------
function toonBewaarSpelModal() {
  const standaardNaam = staat.bewaardNaam ||
    `${variantNaam(staat.variant)} · ${staat.spelers.map((sp) => sp.naam).join(" & ")}`;
  const achtergrond = document.createElement("div");
  achtergrond.className = "modal-achtergrond";
  achtergrond.innerHTML = `
    <div class="modal" role="dialog" aria-label="Spel bewaren">
      <h2>💾 Spel bewaren</h2>
      <p>Geef het spel een naam. Je vindt het terug op het startscherm en schrijft later gewoon verder.</p>
      <input class="naam-veld" id="bewaar-naam" type="text" autocomplete="off" value="${esc(standaardNaam)}">
      <button type="button" class="neutraal" data-bewaar="ja">Bewaren</button>
      <button type="button" class="annuleer" data-bewaar="annuleer">Annuleren</button>
    </div>`;
  achtergrond.addEventListener("click", (e) => {
    const keuze = e.target.dataset ? e.target.dataset.bewaar : null;
    if (!keuze && e.target !== achtergrond) return;
    if (keuze === "ja") {
      const naam = document.getElementById("bewaar-naam").value.trim() || standaardNaam;
      const lijst = laadBewaardeSpellen();
      const id = staat.bewaardId || "spel-" + Date.now();
      const snapshot = JSON.parse(JSON.stringify(staat));
      snapshot.bewaardId = id;
      snapshot.bewaardNaam = naam;
      snapshot.scherm = "spel";
      const bestaand = lijst.findIndex((spel) => spel.id === id);
      const item = { id, naam, datum: Date.now(), staat: snapshot };
      if (bestaand >= 0) lijst[bestaand] = item; else lijst.unshift(item);
      bewaarBewaardeSpellen(lijst);
      staat.bewaardId = id;
      staat.bewaardNaam = naam;
      bewaar();
      toonToast(`"${naam}" bewaard.`);
    }
    achtergrond.remove();
    render();
  });
  document.body.appendChild(achtergrond);
  const veld = document.getElementById("bewaar-naam");
  veld.focus();
  veld.select();
}

function hervatSpel(id) {
  const spel = laadBewaardeSpellen().find((s) => s.id === id);
  if (!spel) { toonToast("Bewaard spel niet gevonden."); render(); return; }
  staat = Object.assign(standaardStaat(), JSON.parse(JSON.stringify(spel.staat)));
  staat.scherm = "spel";
  if (!staat.uno) staat.uno = nieuweUnoInvoer();
  if (!staat.youssef) staat.youssef = nieuweYoussefInvoer();
  if (!staat.pietjes) staat.pietjes = nieuwePietjes();
  bewaar(); render();
}

function toonVerwijderSpelModal(id) {
  const spel = laadBewaardeSpellen().find((s) => s.id === id);
  if (!spel) return;
  const achtergrond = document.createElement("div");
  achtergrond.className = "modal-achtergrond";
  achtergrond.innerHTML = `
    <div class="modal" role="dialog" aria-label="Bewaard spel verwijderen">
      <h2>Bewaard spel verwijderen?</h2>
      <p>"${esc(spel.naam)}" wordt definitief verwijderd.</p>
      <button type="button" class="gevaar" data-verwijder="ja">Verwijderen</button>
      <button type="button" class="annuleer" data-verwijder="annuleer">Annuleren</button>
    </div>`;
  achtergrond.addEventListener("click", (e) => {
    const keuze = e.target.dataset ? e.target.dataset.verwijder : null;
    if (!keuze && e.target !== achtergrond) return;
    if (keuze === "ja") {
      bewaarBewaardeSpellen(laadBewaardeSpellen().filter((s) => s.id !== id));
      if (staat.bewaardId === id) { staat.bewaardId = null; staat.bewaardNaam = null; bewaar(); }
    }
    achtergrond.remove();
    render();
  });
  document.body.appendChild(achtergrond);
}

// ---------- Scores delen (WhatsApp / e-mail / kopiëren) ----------
function scoresTekst() {
  if (staat.variant === "pietjesbak") {
    const datum = new Date().toLocaleDateString("nl-BE",
      { day: "numeric", month: "long", year: "numeric" });
    const record = staat.pietjes ? staat.pietjes.record : null;
    if (!record) return `🎲 Pietjesbak (${datum})\nNog geen score genoteerd.`;
    const score = typeof record === "number" ? record : record.score;
    const worpen = typeof record === "number" ? null : record.worpen;
    const label = worpen === 1 ? " in 1 worp · STOEF 😎" : worpen ? ` in ${worpen} worpen` : "";
    return `🎲 Pietjesbak (${datum})\n🏆 Hoogste score: ${score}${label}`;
  }
  const laagsteWint = staat.variant === "uno" || staat.variant === "youssef";
  const ranglijst = staat.spelers
    .map((sp) => ({ naam: sp.naam, punten: totaalPunten(sp, staat) }))
    .sort((a, b) => laagsteWint ? a.punten - b.punten : b.punten - a.punten);
  const datum = new Date().toLocaleDateString("nl-BE",
    { day: "numeric", month: "long", year: "numeric" });
  const titel = staat.bewaardNaam
    ? `${variantNaam(staat.variant)} · ${staat.bewaardNaam}`
    : variantNaam(staat.variant);
  const regels = ranglijst.map((s, i) =>
    `${i + 1}. ${s.naam} — ${s.punten}${laagsteWint ? " strafpunten" : " pt"}`);
  return `🃏 ${titel} (${datum})\n${regels.join("\n")}\n` +
    `Na ${staat.rondes.length} ronde${staat.rondes.length === 1 ? "" : "s"}.`;
}

function toonDeelModal() {
  const tekst = scoresTekst();
  const onderwerp = `Scores ${variantNaam(staat.variant)}`;
  const achtergrond = document.createElement("div");
  achtergrond.className = "modal-achtergrond";
  achtergrond.innerHTML = `
    <div class="modal" role="dialog" aria-label="Scores delen">
      <h2>📤 Scores delen</h2>
      <pre class="deel-voorbeeld">${esc(tekst)}</pre>
      <a class="deel-link whatsapp" href="https://wa.me/?text=${encodeURIComponent(tekst)}"
        target="_blank" rel="noopener">Via WhatsApp</a>
      <a class="deel-link mail" href="mailto:?subject=${encodeURIComponent(onderwerp)}&body=${encodeURIComponent(tekst)}">Via e-mail</a>
      <button type="button" class="neutraal" data-deel="kopieer">Kopieer tekst</button>
      <button type="button" class="annuleer" data-deel="annuleer">Annuleren</button>
    </div>`;
  achtergrond.addEventListener("click", async (e) => {
    const keuze = e.target.dataset ? e.target.dataset.deel : null;
    if (keuze === "kopieer") {
      try {
        await navigator.clipboard.writeText(tekst);
        toonToast("Scores gekopieerd.");
      } catch (err) {
        toonToast("Kopiëren lukte niet op dit toestel.");
      }
      achtergrond.remove();
      return;
    }
    if (keuze === "annuleer" || e.target === achtergrond ||
        (e.target.classList && e.target.classList.contains("deel-link"))) {
      achtergrond.remove();
    }
  });
  document.body.appendChild(achtergrond);
}

// ---------- Pietjesbak: enkel hoogste score, via cijferklavier ----------
function nieuwePietjes() {
  return { invoer: "", worpen: 3, record: null, geschiedenis: [] };
}
function renderPietjesbak() {
  if (!staat.pietjes || (staat.pietjes.record && staat.pietjes.record.stenen)) {
    staat.pietjes = nieuwePietjes();
  }
  const pj = staat.pietjes;
  pj.geschiedenis = pj.geschiedenis.map((g) =>
    typeof g === "number" ? { score: g, worpen: null } : g);
  if (typeof pj.record === "number") pj.record = { score: pj.record, worpen: null };
  if (!pj.worpen) pj.worpen = 3;
  const waarde = pj.invoer === "" ? null : parseInt(pj.invoer, 10);
  const worpenLabel = (w) => w === 1 ? "1 worp · STOEF 😎" : `${w} worpen`;

  document.getElementById("app").innerHTML = `
    <div class="variant-titel">Pietjesbak</div>
    <div class="record-paneel">
      <div class="record-label">🏆 Hoogste score van dit spel</div>
      ${pj.record ? `
        <div class="record-score">${pj.record.score}</div>
        ${pj.record.worpen ? `<div class="record-worpen">${worpenLabel(pj.record.worpen)}</div>` : ""}
      ` : `<div class="record-leeg">Nog geen score genoteerd</div>`}
    </div>
    <div class="keuze-paneel">
      <div class="keuze-titel">Score ingeven
        <span class="keuze-sub">tik de geworpen score in</span>
      </div>
      <div class="score-invoer ${pj.invoer === "" ? "leeg" : ""}">${pj.invoer === "" ? "–" : pj.invoer}</div>
      <div class="worpen-rij">
        <span class="steen-label">In hoeveel worpen?</span>
        <span class="worpen-keuze">
          ${[1, 2, 3].map((w) =>
            `<button type="button" class="worpen-knop ${pj.worpen === w ? "gekozen" : ""}"
              data-actie="p-worpen" data-worpen="${w}">${w}${w === 1 ? " · STOEF" : ""}</button>`).join("")}
        </span>
      </div>
      <div class="klavier-rij">
        <div class="cijferklavier" role="group" aria-label="Score intikken">
          ${[1,2,3,4,5,6,7,8,9].map((c) =>
            `<button type="button" data-actie="p-cijfer" data-cijfer="${c}">${c}</button>`).join("")}
          <button type="button" data-actie="p-wis" aria-label="Wissen">⌫</button>
          <button type="button" data-actie="p-cijfer" data-cijfer="0">0</button>
          <button type="button" data-actie="p-leeg" aria-label="Leegmaken">C</button>
        </div>
        <div class="zij-knoppen">
          <button type="button" class="zij-knop" data-actie="p-speciaal" data-score="ZAND">ZAND</button>
          <button type="button" class="zij-knop" data-actie="p-speciaal" data-score="69">69</button>
        </div>
      </div>
      ${waarde !== null ? `<div class="worp-voorbeeld">${waarde} in ${worpenLabel(pj.worpen)} wordt de nieuwe hoogste score</div>` : ""}
      <button type="button" class="start-knop afsluit-knop" data-actie="p-noteer"
        ${waarde === null ? "disabled" : ""}>Score noteren</button>
    </div>
    ${pj.geschiedenis.length ? `
    <div class="keuze-paneel">
      <div class="keuze-titel">Verloop van de hoogste score</div>
      <div class="record-lijst">
        ${[...pj.geschiedenis].reverse().map((g) => `
          <div class="record-rij">
            <span class="record-rij-score">${g.score}</span>
            ${g.worpen ? `<span>${worpenLabel(g.worpen)}</span>` : ""}
          </div>`).join("")}
      </div>
    </div>` : ""}
    <div class="acties">
      <button type="button" class="deel-knop" data-actie="deel-scores">📤 Deel hoogste score</button>
      ${pj.record ? '<button type="button" class="reset-knop" data-actie="p-undo">Laatste record ongedaan maken</button>' : ""}
      <button type="button" class="reset-knop" data-actie="reset">Reset spel</button>
    </div>`;
}
function pietjesNoteer() {
  const pj = staat.pietjes;
  if (pj.invoer === "") return;
  const waarde = parseInt(pj.invoer, 10);
  // Geen controle: wat ingevoerd wordt, is beslissend (69 > 220 in pietjesbak).
  pj.record = { score: waarde, worpen: pj.worpen || 3 };
  pj.geschiedenis.push({ ...pj.record });
  toonToast(pj.record.worpen === 1
    ? `🏆 Hoogste score: ${waarde} in 1 worp · STOEF 😎`
    : `🏆 Hoogste score: ${waarde} in ${pj.record.worpen} worpen`);
  pj.invoer = "";
  bewaar(); render();
}

function wijzigVoorspelling(spelerIndex, richting) {
  const r = staat.actieveRonde;
  if (r === null) return;
  const ronde = staat.rondes[r];
  const res = staat.spelers[spelerIndex].resultaten[r];
  let nieuw = res.voorspeld === null
    ? (richting > 0 ? 0 : ronde.kaarten)
    : res.voorspeld + richting;

  // De deler mag het verboden getal niet kiezen: eroverheen stappen.
  const verboden = spelerIndex === delerIndex(staat, r) ? verbodenVoorDeler(staat, r) : null;
  if (verboden !== null && nieuw === verboden) nieuw += richting;

  if (nieuw < 0 || nieuw > ronde.kaarten) {
    if (verboden !== null && res.voorspeld !== null) {
      toonToast(`De deler mag geen ${verboden} voorspellen, anders klopt het totaal exact.`);
    }
    return;
  }
  res.voorspeld = nieuw;
  bewaar();
  render();
}

function markeer(spelerIndex, juist) {
  const r = staat.actieveRonde;
  if (r === null) return;
  const res = staat.spelers[spelerIndex].resultaten[r];
  if (res.voorspeld === null) {
    toonToast(`${staat.spelers[spelerIndex].naam} moet eerst voorspellen.`);
    return;
  }
  const iedereenVoorspeld = staat.spelers.every((s) => s.resultaten[r].voorspeld !== null);
  if (iedereenVoorspeld && totaalVoorspeld(staat, r) === staat.rondes[r].kaarten) {
    toonToast(`Het totaal voorspeld is ${staat.rondes[r].kaarten}, precies het aantal kaarten. De deler moet een ander getal kiezen.`);
    return;
  }
  res.juist = juist;
  bewaar();

  const rondeKlaar = staat.spelers.every((s) => s.resultaten[r].juist !== null);
  if (rondeKlaar) {
    if (r < staat.rondes.length - 1) {
      staat.actieveRonde = r + 1;
    } else {
      staat.actieveRonde = null;
      staat.scherm = "einde";
    }
    bewaar();
  }
  render();
}

function wijzigGehaald(spelerIndex, richting) {
  const r = staat.actieveRonde;
  if (r === null) return;
  const ronde = staat.rondes[r];
  const res = staat.spelers[spelerIndex].resultaten[r];
  let nieuw = res.gehaald === null || res.gehaald === undefined
    ? (richting > 0 ? 0 : ronde.kaarten)
    : res.gehaald + richting;
  if (nieuw < 0 || nieuw > ronde.kaarten) return;
  res.gehaald = nieuw;
  bewaar();
  controleerMassemsRonde(r);
  render();
}

// Massems-ronde is klaar als iedereen voorspeld én gehaald heeft ingevuld
// en het totaal gehaalde slagen klopt met het aantal kaarten.
function controleerMassemsRonde(r) {
  const ronde = staat.rondes[r];
  const iedereenVoorspeld = staat.spelers.every((sp) => sp.resultaten[r].voorspeld !== null);
  const iedereenGehaald = staat.spelers.every(
    (sp) => sp.resultaten[r].gehaald !== null && sp.resultaten[r].gehaald !== undefined);
  if (!iedereenVoorspeld || !iedereenGehaald) return;
  if (totaalVoorspeld(staat, r) === ronde.kaarten) {
    toonToast(`Het totaal voorspeld is ${ronde.kaarten}, precies het aantal kaarten. De deler moet een ander getal kiezen.`);
    return;
  }
  const gehaald = totaalGehaald(staat, r);
  if (gehaald !== ronde.kaarten) {
    toonToast(`Totaal gehaalde slagen is ${gehaald}, maar er zijn ${ronde.kaarten} kaarten. Kijk de ingave na.`);
    return;
  }
  if (r < staat.rondes.length - 1) {
    staat.actieveRonde = r + 1;
  } else {
    staat.actieveRonde = null;
    staat.scherm = "einde";
  }
  bewaar();
}

// ---------- Einde ----------
function renderEinde() {
  if (staat.variant === "youssef") { renderEindeYoussef(); return; }
  if (staat.variant === "uno") { renderEindeUno(); return; }
  const ranglijst = staat.spelers
    .map((s) => ({ naam: s.naam, punten: totaalPunten(s, staat) }))
    .sort((a, b) => b.punten - a.punten);
  const winnaar = ranglijst[0];
  const gedeeld = ranglijst.filter((s) => s.punten === winnaar.punten).length > 1;

  document.getElementById("app").innerHTML = `
    <div class="einde">
      <div class="variant-titel">${variantNaam(staat.variant)}</div>
      <div class="trofee">🏆</div>
      <h2>${gedeeld ? "Gedeelde winst!" : `${esc(winnaar.naam)} wint!`}</h2>
      <div class="ranglijst">
        ${ranglijst.map((s, i) => `
          <div class="rij"><span>${i + 1}. ${esc(s.naam)}</span><span class="punten">${s.punten} pt</span></div>
        `).join("")}
      </div>
      <div class="knoppen">
        <button type="button" class="start-knop" data-actie="opnieuw-zelfde">Nog een spel, zelfde spelers</button>
        <button type="button" class="tweede-knop" data-actie="naar-tabel">Bekijk de scoretabel</button>
        <button type="button" class="tweede-knop" data-actie="bewaar-spel">💾 Bewaar spel</button>
        <button type="button" class="tweede-knop" data-actie="deel-scores">📤 Deel scores</button>
        <button type="button" class="tweede-knop" data-actie="nieuw-spel">Nieuw spel met andere spelers</button>
      </div>
    </div>`;
}

function renderEindeUno() {
  const totalen = unoTotalen();
  const ranglijst = staat.spelers
    .map((s, i) => ({ naam: s.naam, punten: totalen[i] }))
    .sort((a, b) => a.punten - b.punten);
  const winnaar = ranglijst[0];
  const gedeeld = ranglijst.filter((s) => s.punten === winnaar.punten).length > 1;
  document.getElementById("app").innerHTML = `
    <div class="einde">
      <div class="variant-titel">Uno${staat.bewaardNaam ? ` · ${esc(staat.bewaardNaam)}` : ""}</div>
      <div class="trofee">🏆</div>
      <h2>${gedeeld ? "Gedeelde winst!" : `${esc(winnaar.naam)} wint!`}</h2>
      <div class="ranglijst">
        ${ranglijst.map((s, i) => `
          <div class="rij"><span>${i + 1}. ${esc(s.naam)}</span><span class="punten">${s.punten} strafpunten</span></div>
        `).join("")}
      </div>
      <div class="knoppen">
        <button type="button" class="start-knop" data-actie="u-verder">Verder spelen</button>
        <button type="button" class="tweede-knop" data-actie="bewaar-spel">💾 Bewaar spel</button>
        <button type="button" class="tweede-knop" data-actie="deel-scores">📤 Deel scores</button>
        <button type="button" class="tweede-knop" data-actie="u-undo">Laatste ronde ongedaan maken</button>
        <button type="button" class="tweede-knop" data-actie="opnieuw-zelfde">Nog een spel, zelfde spelers</button>
        <button type="button" class="tweede-knop" data-actie="nieuw-spel">Nieuw spel met andere spelers</button>
      </div>
    </div>`;
}

function renderEindeYoussef() {
  const totalen = youssefTotalen();
  const winnaarIndex = staat.winnaar !== null && staat.winnaar !== undefined
    ? staat.winnaar
    : totalen.indexOf(Math.min(...totalen));
  const ranglijst = staat.spelers
    .map((s, i) => ({ naam: s.naam, punten: totalen[i], index: i }))
    .sort((a, b) => (a.index === winnaarIndex ? -1 : b.index === winnaarIndex ? 1 : a.punten - b.punten));
  document.getElementById("app").innerHTML = `
    <div class="einde">
      <div class="variant-titel">Youssef</div>
      <div class="trofee">🏆</div>
      <h2>${esc(staat.spelers[winnaarIndex].naam)} wint!</h2>
      <div class="ranglijst">
        ${ranglijst.map((s, i) => `
          <div class="rij"><span>${i + 1}. ${esc(s.naam)}${s.punten >= 50 && s.index !== winnaarIndex ? " (afgevallen)" : ""}</span><span class="punten">${s.punten} strafpunten</span></div>
        `).join("")}
      </div>
      <div class="knoppen">
        <button type="button" class="start-knop" data-actie="opnieuw-zelfde">Nog een spel, zelfde spelers</button>
        <button type="button" class="tweede-knop" data-actie="y-undo">Laatste ronde ongedaan maken</button>
        <button type="button" class="tweede-knop" data-actie="deel-scores">📤 Deel scores</button>
        <button type="button" class="tweede-knop" data-actie="nieuw-spel">Nieuw spel met andere spelers</button>
      </div>
    </div>`;
}

// ---------- Reset ----------
function toonResetModal() {
  const achtergrond = document.createElement("div");
  achtergrond.className = "modal-achtergrond";
  achtergrond.innerHTML = `
    <div class="modal" role="dialog" aria-label="Spel resetten">
      <h2>Spel resetten?</h2>
      <p>Wil je een volledig nieuw spel starten of alleen de scores wissen?</p>
      <button type="button" class="gevaar" data-reset="nieuw">Nieuw spel beginnen</button>
      <button type="button" class="neutraal" data-reset="scores">Alleen scores wissen</button>
      <button type="button" class="annuleer" data-reset="annuleer">Annuleren</button>
    </div>`;
  achtergrond.addEventListener("click", (e) => {
    const keuze = e.target.dataset ? e.target.dataset.reset : null;
    if (!keuze && e.target !== achtergrond) return;
    achtergrond.remove();
    if (keuze === "nieuw") nieuwSpel();
    if (keuze === "scores") {
      staat.spelers = [];
      staat.actieveRonde = 0;
      staat.scherm = "setup"; // namen en startdeler blijven staan
      bewaar();
      render();
    }
  });
  document.body.appendChild(achtergrond);
}

function nieuwSpel() {
  const aantal = staat.aantalSpelers;
  const variant = staat.variant;
  staat = standaardStaat();
  staat.aantalSpelers = aantal;
  staat.variant = variant;
  staat.namen = Array.from({ length: aantal }, () => "");
  bewaar();
  render();
}

// ---------- Render + acties ----------
function render() {
  // Scrollpositie bewaren: opnieuw tekenen mag het scherm niet laten verspringen.
  const oudeWrap = document.querySelector(".tabel-wrap");
  const wrapScroll = oudeWrap ? oudeWrap.scrollTop : null;
  const paginaScroll = typeof window !== "undefined" && window.scrollY ? window.scrollY : 0;
  if (staat.scherm === "spel" && staat.spelers.length) renderSpel();
  else if (staat.scherm === "einde" && staat.spelers.length) renderEinde();
  else renderSetup();
  const wrap = document.querySelector(".tabel-wrap");
  if (wrap && wrapScroll !== null) {
    wrap.scrollTop = wrapScroll;
    // Actieve ronde binnen het tabelvak zichtbaar houden (alleen het vak
    // scrollt bij, de pagina zelf blijft staan).
    const actief = wrap.querySelector("tr.actief");
    if (actief) {
      const kopHoogte = wrap.querySelector("thead") ? wrap.querySelector("thead").offsetHeight : 0;
      const boven = actief.offsetTop - kopHoogte;
      const onder = actief.offsetTop + actief.offsetHeight;
      if (boven < wrap.scrollTop) wrap.scrollTop = boven;
      else if (onder > wrap.scrollTop + wrap.clientHeight) {
        wrap.scrollTop = onder - wrap.clientHeight;
      }
    }
  }
  if (paginaScroll && typeof window !== "undefined" && window.scrollTo) {
    window.scrollTo(0, paginaScroll);
  }
}

function verwerkActie(actie, el) {
  switch (actie) {
    case "meer-spelers":
      if (staat.aantalSpelers < (["youssef", "uno", "pietjesbak"].includes(staat.variant) ? 10 : 8)) {
        staat.aantalSpelers++;
        while (staat.namen.length < staat.aantalSpelers) staat.namen.push("");
        bewaar(); render();
      }
      break;
    case "minder-spelers":
      if (staat.aantalSpelers > (["youssef", "uno", "pietjesbak"].includes(staat.variant) ? 2 : 3)) {
        staat.aantalSpelers--;
        if (staat.startDeler >= staat.aantalSpelers) staat.startDeler = 0;
        bewaar(); render();
      }
      break;
    case "variant":
      staat.variant = ["massems", "kingen", "dubbel-kingen", "youssef", "uno", "pietjesbak"].includes(el.dataset.variant) ? el.dataset.variant : "wichels";
      if (["youssef", "uno", "pietjesbak"].includes(staat.variant)) {
        staat.aantalSpelers = Math.min(10, Math.max(2, staat.aantalSpelers));
        while (staat.namen.length < staat.aantalSpelers) staat.namen.push("");
      } else if (staat.aantalSpelers > 8) {
        staat.aantalSpelers = 8;
      }
      if (isKingen(staat.variant)) {
        staat.aantalSpelers = 4;
        while (staat.namen.length < 4) staat.namen.push("");
        if (staat.startDeler >= 4) staat.startDeler = 0;
      }
      bewaar(); render();
      break;
    case "start": startSpel(); break;
    case "voorspel-plus": wijzigVoorspelling(Number(el.dataset.speler), 1); break;
    case "voorspel-min": wijzigVoorspelling(Number(el.dataset.speler), -1); break;
    case "aantal-plus": wijzigAantal(Number(el.dataset.speler), 1); break;
    case "aantal-min": wijzigAantal(Number(el.dataset.speler), -1); break;
    case "wie": kiesWie(Number(el.dataset.speler), "aangeduid"); break;
    case "zevende": kiesWie(Number(el.dataset.speler), "zevende"); break;
    case "laatste": kiesWie(Number(el.dataset.speler), "laatste"); break;
    case "troef-kleur": kiesTroefKleur(el.dataset.kleur); break;
    case "strafronde": kiesStrafronde(el.dataset.ronde); break;
    case "y-mohammed":
      staat.youssef.mohammed = Number(el.dataset.speler);
      staat.youssef.fase = "ali";
      bewaar(); render();
      break;
    case "y-ali":
      staat.youssef.ali = Number(el.dataset.speler);
      staat.youssef.fase = "hand";
      staat.youssef.typSpeler = staat.youssef.mohammed;
      staat.youssef.typTekst = "";
      staat.youssef.typVers = true;
      bewaar(); render();
      break;
    case "y-geen-ali":
      staat.youssef.ali = null;
      staat.youssef.fase = "hand";
      staat.youssef.typSpeler = staat.youssef.mohammed;
      staat.youssef.typTekst = "";
      staat.youssef.typVers = true;
      bewaar(); render();
      break;
    case "y-opnieuw":
      staat.youssef = nieuweYoussefInvoer();
      bewaar(); render();
      break;
    case "y-selecteer": youssefSelecteer(Number(el.dataset.speler)); break;
    case "y-cijfer": youssefCijfer(el.dataset.cijfer); break;
    case "y-teken": youssefTeken(); break;
    case "y-wis": youssefWis(); break;
    case "y-volgende": youssefVolgende(); break;
    case "y-afsluiten": youssefSluitRondeAf(); break;
    case "y-undo": youssefUndo(); break;
    case "u-winnaar":
      staat.uno.winnaar = Number(el.dataset.speler);
      staat.uno.fase = "straf";
      staat.uno.straf = {};
      staat.uno.typSpeler = staat.spelers.findIndex((_, i) => i !== staat.uno.winnaar);
      staat.uno.typTekst = "";
      staat.uno.typVers = true;
      bewaar(); render();
      break;
    case "u-opnieuw":
      staat.uno = nieuweUnoInvoer();
      bewaar(); render();
      break;
    case "u-selecteer": unoSelecteer(Number(el.dataset.speler)); break;
    case "u-cijfer": unoCijfer(el.dataset.cijfer); break;
    case "u-wis": unoWis(); break;
    case "u-volgende": {
        let volgende = (staat.uno.typSpeler + 1) % staat.spelers.length;
        if (volgende === staat.uno.winnaar) volgende = (volgende + 1) % staat.spelers.length;
        unoSelecteer(volgende);
      }
      break;
    case "u-afsluiten": unoSluitRondeAf(); break;
    case "u-undo": unoUndo(); break;
    case "u-stop": staat.scherm = "einde"; bewaar(); render(); break;
    case "u-verder": staat.scherm = "spel"; bewaar(); render(); break;
    case "bewaar-spel": toonBewaarSpelModal(); break;
    case "hervat-spel": hervatSpel(el.dataset.id); break;
    case "verwijder-spel": toonVerwijderSpelModal(el.dataset.id); break;
    case "deel-scores": toonDeelModal(); break;
    case "p-cijfer":
      if (staat.pietjes.invoer.length < 4) staat.pietjes.invoer += el.dataset.cijfer;
      bewaar(); render();
      break;
    case "p-wis":
      staat.pietjes.invoer = staat.pietjes.invoer.slice(0, -1);
      bewaar(); render();
      break;
    case "p-leeg":
      staat.pietjes.invoer = "";
      bewaar(); render();
      break;
    case "p-worpen": staat.pietjes.worpen = Number(el.dataset.worpen); bewaar(); render(); break;
    case "p-noteer": pietjesNoteer(); break;
    case "p-speciaal": {
      const pj = staat.pietjes;
      pj.record = { score: el.dataset.score, worpen: pj.worpen || 3 };
      pj.geschiedenis.push({ ...pj.record });
      pj.invoer = "";
      toonToast(pj.record.worpen === 1
        ? `🏆 Hoogste score: ${pj.record.score} in 1 worp · STOEF 😎`
        : `🏆 Hoogste score: ${pj.record.score} in ${pj.record.worpen} worpen`);
      bewaar(); render();
      break;
    }
    case "p-undo": {
      staat.pietjes.geschiedenis.pop();
      const laatste = staat.pietjes.geschiedenis[staat.pietjes.geschiedenis.length - 1];
      staat.pietjes.record = laatste === undefined ? null : laatste;
      bewaar(); render();
      break;
    }
    case "gehaald-plus": wijzigGehaald(Number(el.dataset.speler), 1); break;
    case "gehaald-min": wijzigGehaald(Number(el.dataset.speler), -1); break;
    case "juist": markeer(Number(el.dataset.speler), true); break;
    case "fout": markeer(Number(el.dataset.speler), false); break;
    case "kies-ronde":
      staat.actieveRonde = Number(el.dataset.ronde);
      bewaar(); render();
      break;
    case "reset": toonResetModal(); break;
    case "naar-einde": staat.scherm = "einde"; bewaar(); render(); break;
    case "naar-tabel":
      staat.scherm = "spel";
      staat.actieveRonde = staat.rondes.length - 1;
      bewaar(); render();
      break;
    case "opnieuw-zelfde":
      if (staat.variant === "uno") {
        staat.rondes = [];
        staat.spelers.forEach((s) => { s.resultaten = []; });
        staat.uno = nieuweUnoInvoer();
        staat.bewaardId = null;
        staat.bewaardNaam = null;
        staat.actieveRonde = null;
      } else if (staat.variant === "youssef") {
        staat.rondes = [];
        staat.spelers.forEach((s) => { s.resultaten = []; });
        staat.youssef = nieuweYoussefInvoer();
        staat.winnaar = null;
        staat.actieveRonde = null;
      } else if (staat.variant === "dubbel-kingen") {
        staat.rondes = [];
        staat.troefKleuren = [];
        staat.spelers.forEach((s) => { s.resultaten = []; });
        staat.actieveRonde = null;
      } else {
        staat.spelers.forEach((s) => { s.resultaten = nieuweResultaten(staat.rondes); });
        staat.troefKleuren = staat.rondes.map(() => null);
        staat.actieveRonde = 0;
      }
      staat.scherm = "spel";
      bewaar(); render();
      break;
    case "nieuw-spel": nieuwSpel(); break;
  }
}

// ---------- Versiecontrole (zoals HoReCaLog) ----------
// Vergelijk versies als "2.0", "2.10" enz. (deel per deel, niet als getal).
function versieIsNieuw(kandidaat, huidig) {
  const a = kandidaat.split(".").map(Number);
  const b = huidig.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] || 0) !== (b[i] || 0)) return (a[i] || 0) > (b[i] || 0);
  }
  return false;
}

let versieControleBezig = false;
async function controleerVersie() {
  if (versieControleBezig) return;
  versieControleBezig = true;
  try {
    const antwoord = await fetch("versie.json", { cache: "no-store" });
    if (antwoord.ok) {
      const data = await antwoord.json();
      if (versieIsNieuw(String(data.versie), APP_VERSIE)) {
        document.getElementById("update-banner").hidden = false;
      }
    }
  } catch (e) { /* offline of lokaal bestand: geen melding */ }
  versieControleBezig = false;
}

// ---------- Start ----------
if (typeof document !== "undefined") {
  laad();
  document.getElementById("versie").textContent = `v${APP_VERSIE}`;
  document.getElementById("app").addEventListener("click", (e) => {
    const el = e.target.closest("[data-actie]");
    if (el) verwerkActie(el.dataset.actie, el);
  });
  document.getElementById("update-btn").addEventListener("click", () => location.reload());
  document.getElementById("update-close").addEventListener("click", () => {
    document.getElementById("update-banner").hidden = true;
  });
  render();
  controleerVersie();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") controleerVersie();
  });
  if ("serviceWorker" in navigator && location.protocol.startsWith("http")) {
    navigator.serviceWorker.register("sw.js").catch(() => {});
  }
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = {
    RONDES, rondesVoor, maxKaarten, rondeTitel, variantNaam, puntenVoor,
    totaalPunten, delerIndex, totaalVoorspeld, totaalGehaald,
    verbodenVoorDeler, volgendeVoorspeller, nieuweResultaten,
    KINGEN_RONDES, STRAF_RONDES, totaalAantal, kingenRondeKlaar, youssefStraf, nieuweUnoInvoer, nieuwePietjes,
  };
}
