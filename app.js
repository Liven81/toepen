"use strict";

// Toepen-scorebord — webversie van Lievens Swift-app (Toepen_OK.swiftpm).
// Zelfde regels: rondes 1-2-3-4-5-6-6z-5-4-3-2-1, voorspellen hoeveel slagen
// je haalt, deler laatst en mag het totaal niet gelijk maken aan het aantal
// kaarten, juist = 10 + voorspelling (dubbel bij alle slagen vanaf 4 kaarten).

const APP_VERSIE = "2.0";
const OPSLAG_SLEUTEL = "toepen-spel-v1";

const RONDES = [
  { kaarten: 1, troef: true },
  { kaarten: 2, troef: true },
  { kaarten: 3, troef: true },
  { kaarten: 4, troef: true },
  { kaarten: 5, troef: true },
  { kaarten: 6, troef: true },
  { kaarten: 6, troef: false }, // 6z: zonder troef
  { kaarten: 5, troef: true },
  { kaarten: 4, troef: true },
  { kaarten: 3, troef: true },
  { kaarten: 2, troef: true },
  { kaarten: 1, troef: true },
];

function rondeTitel(ronde) {
  return !ronde.troef && ronde.kaarten === 6 ? "6z" : String(ronde.kaarten);
}

function puntenVoor(ronde, resultaat) {
  if (!resultaat || resultaat.voorspeld === null || resultaat.juist !== true) return 0;
  let punten = 10 + resultaat.voorspeld;
  if (ronde.kaarten >= 4 && resultaat.voorspeld === ronde.kaarten) punten *= 2;
  return punten;
}

function totaalPunten(speler) {
  return RONDES.reduce((som, ronde, i) => som + puntenVoor(ronde, speler.resultaten[i]), 0);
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
  const verboden = RONDES[rondeIndex].kaarten - somAnderen;
  return verboden >= 0 && verboden <= RONDES[rondeIndex].kaarten ? verboden : null;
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

function nieuweResultaten() {
  return RONDES.map(() => ({ voorspeld: null, juist: null }));
}

function standaardStaat() {
  return {
    scherm: "setup",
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
  document.getElementById("app").innerHTML = `
    <h1>Toepen</h1>
    <div class="setup">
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
  staat.spelers = [];
  for (let i = 0; i < staat.aantalSpelers; i++) {
    staat.spelers.push({ naam: spelerNaam(i), resultaten: nieuweResultaten() });
  }
  if (staat.startDeler >= staat.aantalSpelers) staat.startDeler = 0;
  staat.actieveRonde = 0;
  staat.scherm = "spel";
  bewaar();
  render();
}

// ---------- Scoretabel ----------
function renderSpel() {
  const totalen = staat.spelers.map(totaalPunten);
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

  const rijen = RONDES.map((ronde, r) => {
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
          <div class="juist-fout">
            <button type="button" data-actie="juist" data-speler="${i}"
              class="${res.juist === true ? "gekozen-juist" : ""}" aria-label="Juist voorspeld">✔</button>
            <button type="button" data-actie="fout" data-speler="${i}"
              class="${res.juist === false ? "gekozen-fout" : ""}" aria-label="Fout voorspeld">✘</button>
          </div>
        </td>`;
      }
      if (res.voorspeld !== null && res.juist !== null) {
        const punten = puntenVoor(ronde, res);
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
      </td>
      ${cellen}
    </tr>`;
  }).join("");

  const allesKlaar = staat.spelers.every((s) => s.resultaten.every((res) => res.juist !== null));

  document.getElementById("app").innerHTML = `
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
  const ronde = RONDES[r];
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
  if (iedereenVoorspeld && totaalVoorspeld(staat, r) === RONDES[r].kaarten) {
    toonToast(`Het totaal voorspeld is ${RONDES[r].kaarten}, precies het aantal kaarten. De deler moet een ander getal kiezen.`);
    return;
  }
  res.juist = juist;
  bewaar();

  const rondeKlaar = staat.spelers.every((s) => s.resultaten[r].juist !== null);
  if (rondeKlaar) {
    if (r < RONDES.length - 1) {
      staat.actieveRonde = r + 1;
    } else {
      staat.actieveRonde = null;
      staat.scherm = "einde";
    }
    bewaar();
  }
  render();
}

// ---------- Einde ----------
function renderEinde() {
  const ranglijst = staat.spelers
    .map((s) => ({ naam: s.naam, punten: totaalPunten(s) }))
    .sort((a, b) => b.punten - a.punten);
  const winnaar = ranglijst[0];
  const gedeeld = ranglijst.filter((s) => s.punten === winnaar.punten).length > 1;

  document.getElementById("app").innerHTML = `
    <div class="einde">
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
  staat = standaardStaat();
  staat.aantalSpelers = aantal;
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
    case "start": startSpel(); break;
    case "voorspel-plus": wijzigVoorspelling(Number(el.dataset.speler), 1); break;
    case "voorspel-min": wijzigVoorspelling(Number(el.dataset.speler), -1); break;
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
      staat.actieveRonde = RONDES.length - 1;
      bewaar(); render();
      break;
    case "opnieuw-zelfde":
      staat.spelers.forEach((s) => { s.resultaten = nieuweResultaten(); });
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
    RONDES, rondeTitel, puntenVoor, totaalPunten, delerIndex,
    totaalVoorspeld, verbodenVoorDeler, volgendeVoorspeller, nieuweResultaten,
  };
}
