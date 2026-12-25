# Toepen

Scorebord-PWA voor Toepen (twee varianten), Kingen, Dubbel Kingen en
Youssef. Bij de start kies je welk spel je speelt.

## Wichels toepen

- 3 tot 8 spelers
- Rondes: 1-2-3-4-5-6-6z (6 zonder troef)-5-4-3-2-1 kaarten
- Juist voorspeld: 10 + voorspelling punten; alle slagen voorspeld en gehaald
  vanaf 4 kaarten telt dubbel; fout voorspeld: 0 punten

## Massems toepen

- 3 tot 8 spelers
- Rondes oplopend tot zoveel kaarten als er in een spel van 52 passen
  (plafond 10): 3-5 spelers tot 10, 6 spelers tot 8, 7 tot 7, 8 tot 6;
  daarna één ronde maximum zonder troef (z) en terug afbouwen tot 1
- Juist voorspeld: +(10 + gevraagde slagen); fout voorspeld:
  -(10 + verschil tussen gehaalde en gevraagde slagen)
- Alle slagen vragen vanaf 4 kaarten: dubbele punten bij winst én verlies

In beide toepenvarianten voorspelt de deler laatst en mag hij het totaal niet
gelijk maken aan het aantal kaarten.

## Kingen

- Exact 4 spelers, deler schuift elke ronde op
- Deel 1 strafpunten: minst slagen -1/slag, minst harten -1/stuk,
  geen harten heer -5, geen dames -2/stuk, geen venten -1 per zot/heer,
  7de slag -2 en laatste slag -3 (totaal -52)
- Deel 2: 4 troefrondes, iedereen deelt 1 keer verder in dezelfde volgorde,
  kiest de troefkleur en krijgt +1 per behaalde slag (totaal +52)

## Dubbel Kingen

- Elke strafronde wordt 2 keer gespeeld (12 rondes), niet in vaste
  volgorde: de deler kiest telkens welke strafronde er gespeeld wordt
- Daarna 8 troefrondes (iedereen deelt 2 keer); totaal -104 / +104

Webversie van de Swift Playgrounds-app `Toepen_OK.swiftpm`, met lokale opslag
zodat een lopend spel bewaard blijft. Live via GitHub Pages:
https://liven81.github.io/toepen/

## Youssef

- 2 tot 10 spelers, iedereen 5 kaarten
- Mohammed roept met maximum 5 punten op hand, Ali mag tegenroepen
- Ali lager: Mohammed verschil x10 strafpunten; Ali hoger: Ali verschil x10;
  gelijk: Ali 10 strafpunten; anderen: verschil met Mohammed als strafpunten
- Handpunten kunnen negatief zijn (3 jokers van -1)
- Afvallen bij 50+ strafpunten; laatste overblijver wint
