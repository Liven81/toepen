"use strict";

// Toepen-scorebord — webversie van Lievens Swift-app (Toepen_OK.swiftpm).
// Zelfde regels: rondes 1-2-3-4-5-6-6z-5-4-3-2-1, voorspellen hoeveel slagen
// je haalt, deler laatst en mag het totaal niet gelijk maken aan het aantal
// kaarten, juist = 10 + voorspelling (dubbel bij alle slagen vanaf 4 kaarten).

const APP_VERSIE = "2.1";
const OPSLAG_SLEUTEL = "toepen-spel-v1";

// Wichels toepen: vast tot 6 kaarten. Massems toepen: tot zoveel kaarten als
// er in een spel van 52 passen, met een plafond van 10. Beide: oplopen tot
// het maximum, één ronde maximum zonder troef (z), terug afbouwen tot 1.
function maxKaarten(variant, aantalSpelers) {
  if (variant === "massems") return Math.min(10, Math.floor(52 / aantalSpelers));
  return 6;
}

function rondesVoor(variant, aantalSpelers) {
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
  return variant === "massems" ? "Massems toepen" : "Wichels toepen";
}

function puntenVoor(ronde, resultaat, variant) {
  if (!resultaat || resultaat.voorspeld === null) return 0;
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
  return (rondes || RONDES).map(() => ({ voorspeld: null, juist: null, gehaald: null }));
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
      if (!Array.isArray(staat.rondes) || !staat.rondes.length) staat.rondes = RONDES;
      if (staat.variant !== "massems") staat.variant = "wichels";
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
    : `Rondes tot 6 kaarten (6z), fout voorspeld = 0 punten`;
  document.getElementById("app").innerHTML = `
    <h1>Toepen</h1>
    <div class="setup">
      <div class="variant-keuze" role="group" aria-label="Variant kiezen">
        <button type="button" data-actie="variant" data-variant="wichels"
          class="${staat.variant === "wichels" ? "gekozen" : ""}">Wichels toepen</button>
        <button type="button" data-actie="variant" data-variant="massems"
          class="${staat.variant === "massems" ? "gekozen" : ""}">Massems toepen</button>
      </div>
      <div class="variant-info">${rondesInfo}</div>
      <div class="stepper-row">
        <span>Aantal spelers</span>
        <span class="stepper">
          <button type="button" data-actie="minder-spelers" ${staat.aantalSpelers <= 3 ? "disabled" : ""} aria-label="Minder spelers">−</button>
          <span class="aantal">${staat.aantalSpelers}</span>
          <button type="button" data-actie="meer-spelers" ${staat.aantalSpelers >= 8 ? "disabled" : ""} aria-label="Meer spelers">+</button>
        </span>
      </div>
      ${velden.join("")}
      <label class="dealer-rij">
        <span>Wie deelt eerst?</span>
        <select id="start-deler">${opties.join("")}</select>
      </label>
      <button type="button" class="start-knop" data-actie="start">Start spel</button>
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
  document.getElementById("start-deler").addEventListener("change", (e) => {
    staat.startDeler = Number(e.target.value);
    bewaar();
  });
}

function startSpel() {
  staat.rondes = rondesVoor(staat.variant, staat.aantalSpelers);
  staat.spelers = [];
  for (let i = 0; i < staat.aantalSpelers; i++) {
    staat.spelers.push({ naam: spelerNaam(i), resultaten: nieuweResultaten(staat.rondes) });
  }
  if (staat.startDeler >= staat.aantalSpelers) staat.startDeler = 0;
  staat.actieveRonde = 0;
  staat.scherm = "spel";
  bewaar();
  render();
}

// ---------- Scoretabel ----------
function renderSpel() {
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
    <div class="variant-titel">${variantNaam(staat.variant)}</div>
    <div class="tabel-wrap">
      <table>
        <thead><tr><th class="ronde-kop"></th>${kop}</tr></thead>
        <tbody>${rijen}</tbody>
      </table>
    </div>
    <div class="acties">
      ${allesKlaar ? '<button type="button" class="start-knop" data-actie="naar-einde">Naar de eindstand</button>' : ""}
      <button type="button" class="reset-knop" data-actie="reset">Reset spel</button>
    </div>`;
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
  if (staat.scherm === "spel" && staat.spelers.length) renderSpel();
  else if (staat.scherm === "einde" && staat.spelers.length) renderEinde();
  else renderSetup();
}

function verwerkActie(actie, el) {
  switch (actie) {
    case "meer-spelers":
      if (staat.aantalSpelers < 8) {
        staat.aantalSpelers++;
        while (staat.namen.length < staat.aantalSpelers) staat.namen.push("");
        bewaar(); render();
      }
      break;
    case "minder-spelers":
      if (staat.aantalSpelers > 3) {
        staat.aantalSpelers--;
        if (staat.startDeler >= staat.aantalSpelers) staat.startDeler = 0;
        bewaar(); render();
      }
      break;
    case "variant":
      staat.variant = el.dataset.variant === "massems" ? "massems" : "wichels";
      bewaar(); render();
      break;
    case "start": startSpel(); break;
    case "voorspel-plus": wijzigVoorspelling(Number(el.dataset.speler), 1); break;
    case "voorspel-min": wijzigVoorspelling(Number(el.dataset.speler), -1); break;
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
      staat.spelers.forEach((s) => { s.resultaten = nieuweResultaten(staat.rondes); });
      staat.actieveRonde = 0;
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
  document.getElementById("versie").textContent = `Toepen · v${APP_VERSIE}`;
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
  };
}
