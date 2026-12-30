/* ==========================================================================
   01 · STAMMDATEN & KONSTANTEN
   Muskelgruppen, Standard-Wochenziele, Farbschemata, Changelog und Start-Plan.
   IDs und Namen sind identisch zur bisherigen Version – bestehende
   Datenbanken und Backups bleiben dadurch vollständig kompatibel.
   ========================================================================== */

export const APP_VERSION = '8.1.1';
export const APP_BUILD = '8.1.1-pulse';
export const BACKUP_APP_ID = 'IRONLOG_GYM_TRACKER';
export const BACKUP_VERSION = 10;

export const DAY_MS = 86400000;
export const MAX_TIMER_SEC = 12600; // 3,5 Stunden – schützt vor vergessenem Timer über Nacht

export const WEEKDAYS_SHORT = ['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'];
export const MONTHS = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
export const MONTHS_SHORT = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sep.', 'Okt.', 'Nov.', 'Dez.'];

export const SET_TYPES = ['normal', 'warmup', 'dropset'];
export const SET_TYPE_NAMES = { normal: 'Arbeitssatz', warmup: 'Aufwärmsatz', dropset: 'Dropsatz' };

export const SKIP_KINDS = ['skip', 'sick'];
export const SKIP_META = {
  skip: { label: 'Geskippt', short: 'Skip', iconName: 'skip', toast: 'Weak stay weak, skip halt du skinny bitch.' },
  sick: { label: 'Krank', short: 'Krank', iconName: 'sick', toast: 'Gute Besserung, komm schnell wieder.' }
};

export const CATEGORIES = [
  { id: 'Brust', name: 'Brust', defaultTarget: 6 },
  { id: 'Rücken', name: 'Rücken', defaultTarget: 8 },
  { id: 'Schultern', name: 'Schultern', defaultTarget: 12 },
  { id: 'Bizeps', name: 'Bizeps', defaultTarget: 8 },
  { id: 'Trizeps', name: 'Trizeps', defaultTarget: 8 },
  { id: 'Beine', name: 'Beine', defaultTarget: 10 },
  { id: 'Po', name: 'Po', defaultTarget: 4 },
  { id: 'Bauch', name: 'Bauch', defaultTarget: 4 },
  { id: 'Sonstiges', name: 'Sonstiges', defaultTarget: 4 }
];
export const CATEGORY_IDS = CATEGORIES.map((c) => c.id);
export const TARGET_CATEGORIES = CATEGORIES.filter((c) => c.id !== 'Sonstiges');
export const DEFAULT_VOLUME_TARGETS = Object.fromEntries(CATEGORIES.map((c) => [c.id, c.defaultTarget]));

export const THEME_KEY = 'ironlogtest_theme';
export const TEST_THEME = 'orange';   // Start-Farbe der Test-App (Hauptversion: Graphit), auch in index.html
export const THEMES = [
  { id: 'graphit', name: 'Graphit', note: 'Mint auf Schwarz', kind: 'dark' },
  { id: 'ozean', name: 'Ozean', note: 'Blau auf Nachtblau', kind: 'dark' },
  { id: 'violett', name: 'Violett', note: 'Flieder auf Pflaume', kind: 'dark' },
  { id: 'limette', name: 'Limette', note: 'Neongrün auf Schwarz', kind: 'dark' },
  { id: 'rot', name: 'Rot', note: 'Rot auf Schwarz', kind: 'dark' },
  { id: 'gelb', name: 'Gelb', note: 'Gelb auf Schwarz', kind: 'dark' },
  { id: 'orange', name: 'Orange', note: 'Orange auf Schwarz', kind: 'dark' },
  { id: 'papier', name: 'Papier', note: 'Hell mit Grün', kind: 'light' },
  { id: 'sand', name: 'Sand', note: 'Warm-hell mit Petrol', kind: 'light' }
];
export const themeById = (id) => THEMES.find((t) => t.id === id) || THEMES[0];

export const CHANGELOG = [
  {
    v: '8.1.1',
    date: '2026-12-30',
    items: [
      'Meldungen am unteren Rand kannst du jetzt wegwischen, zur Seite oder nach unten.',
      'Ernährung: Ältere Einträge mit 0,25 Portionen zeigten 0,3 und wurden beim Kopieren falsch weitergerechnet. Das stimmt jetzt.'
    ]
  },
  {
    v: '8.1.0',
    date: '2026-12-30',
    items: ['Einstellungen: „Nach Updates suchen“ steht jetzt immer da. Ein Tipp sieht sofort nach und sagt dir, ob du die neueste Version hast.']
  },
  {
    v: '8.0.2',
    date: '2026-12-30',
    items: ['Ernährung: Die Zeile „Gewohnt“ ist weg, deine Mahlzeiten stehen direkt unter den Knöpfen.']
  },
  {
    v: '8.0.1',
    date: '2026-12-30',
    items: [
      'Ernährung: „Text“ ist jetzt der Knopf neben „Eintragen“, „Schnell eintragen“ steht im Menü mit den drei Punkten.',
      'Alle fünf Seiten durchgeprüft und viele Kleinigkeiten behoben, zum Beispiel die Zeit oben bei Trainings über einer Stunde und das Feld für die Uhrzeit bei offener Tastatur.',
      'Körper: Wer beim Ändern auf links und rechts umschaltet, verliert keine Maße mehr.'
    ]
  },
  {
    v: '8.0.0',
    date: '2026-12-30',
    items: [
      'Neues Aussehen: Alles ist rund, weich und sitzt auf der Mitte. Auf jeder Seite leuchtet nur eine Karte.',
      'Ernährung: Zwei große Ringe zeigen, was heute noch offen ist. Die Woche läuft von Montag bis Sonntag, Wischen blättert.',
      'Plan: Jeder Tag zeigt an einer kleinen Figur, welche Muskeln dran sind.',
      'Menge und Gewicht: Große Zahl mit Minus und Plus daneben.'
    ]
  },
  {
    v: '7.2.0',
    date: '2026-12-30',
    items: [
      'Zwei Timer: Oben läuft das ganze Training, der Satz-Timer steht klein unter der Satznummer.',
      'Der Satz-Timer läuft beim nächsten Satz und bleibt nach dem Haken stehen.',
      'Die alten Werte über den Sätzen sind weg. Du findest sie über ⋯ unter „Frühere Einheiten“.'
    ]
  },
  {
    v: '7.1.0',
    date: '2026-12-30',
    items: [
      'Viel weniger Text auf allen Seiten und in den Dialogen. Du siehst zuerst die Zahlen.',
      'Erklärungen stehen jetzt hinter „So wird gerechnet“ und „Wie Ziele gelten“.',
      'Plan: Die Wochenziele zeigen nur noch, wo Sätze fehlen. Der Rest klappt auf.'
    ]
  },
  {
    v: '7.0.0',
    date: '2026-12-30',
    items: [
      'Alles aus einem Guss: Jede Seite nutzt jetzt dieselben Karten, Abstände und Zeilen. Nichts schwebt mehr über deinen Einträgen.',
      'Training: Jede Übung ist eine eigene Karte. Die Kachel links zeigt, wie viele Sätze geschafft sind.',
      'Ernährung: Kalorien und Eiweiß stehen nebeneinander, mit einem Ring aus Stufen. Eintragen, Schnell und Scan liegen direkt darunter.',
      'Körper: Gewogen und Trend nebeneinander, darunter Verlauf und Weg zum Ziel in einer Karte.',
      'Fortschritt und Plan: alles in ruhigen Karten, jeder Trainingstag mit seinem Wochentag.',
      'Dazu eine neue Schrift und ein wärmeres Orange. Deine Daten bleiben, wie sie sind.'
    ]
  },
  {
    v: '6.0.0',
    date: '2026-12-30',
    items: [
      'Das neue Design ist da: tiefes Schwarz, ein Orange, und Licht heißt geschafft. Jeder erledigte Satz leuchtet auf.',
      'Training: Ein Lichtband oben zeigt jeden Satz deiner Einheit. Offen ist nur die Übung, an der du bist.',
      'Ernährung: Eine große Skala zeigt, was heute noch übrig ist, die Nährstoffe stehen ruhig darunter.',
      'Körper: Dein Gewicht steht groß über der Trendlinie, der Weg zum Ziel leuchtet Stück für Stück.',
      'Fortschritt: Trainierte Muskeln glühen, und jeder Satz ist ein Stück im Band. Auch das Bild zum Teilen ist neu.',
      'Plan: Deine Woche als eine Linie. In den Einstellungen siehst du sofort, wie frisch dein Backup ist.',
      'Dazu neue Schrift, neues App-Symbol und neues Startbild. Deine Daten bleiben, wie sie sind.'
    ]
  },
  {
    v: '5.0.0',
    date: '2026-12-29',
    items: [
      'Der große Umbau ist fertig: der Look, den du kennst, mit neuem Aufbau. Fünf Reiter: Training, Ernährung, Körper, Fortschritt und Plan.',
      'Training: Offen ist nur die Übung, an der du bist. Ein Tipp je Satz, auch bei zugeklappten Übungen.',
      'Ernährung: Gewohntes mit einem Tipp und Suche mit Menge, zum Beispiel „skyr 250“.',
      'Körper: IRONLOG rechnet deinen echten Tagesverbrauch aus und daraus dein Kalorienziel.',
      'Zuletzt noch: Eine aufgeklappte Übung rückt ganz ins Bild, lange Sätze werden nicht mehr abgeschnitten, und „eiweissriegel“ findet auch „Eiweißriegel“.'
    ]
  },
  {
    v: '4.63.0',
    date: '2026-12-29',
    items: [
      'Zugeklappte Übung: Neben dem Haken steht jetzt alles, was er speichert, auch Partials und Drop-Stufen.',
      '„In 28 Tagen bewegt“ vergleicht erst, wenn die vier Wochen davor ganz erfasst sind.',
      'Das Fenster „Gewichtsziele“ ist nur noch so hoch wie nötig.'
    ]
  },
  {
    v: '4.62.0',
    date: '2026-12-29',
    items: [
      'Tippst du nur ein neues Gewicht ein, gelten beim Abhaken auch die grauen Partials vom letzten Mal. Tippst du eigene Wiederholungen, stehen sie gleich auf +0.',
      'Der Kalender unter Fortschritt beginnt immer im laufenden Monat.',
      'Neue Übung: Der Vorschlag der Muskelgruppe stimmt jetzt für rund 580 übliche Namen, auch „Beinbizeps“.'
    ]
  },
  {
    v: '4.61.0',
    date: '2026-12-29',
    items: [
      'Neue Übung: Steht der Muskel im Namen, gilt er immer. „Trizepsdrücken über Kopf“ landet bei Trizeps.',
      'Nachgeholte Skip- und Kranktage sagen jetzt auch selbst, wann du sie nachgeholt hast.',
      'Sehr lange Notizen und Namen brechen überall um.'
    ]
  },
  {
    v: '4.60.0',
    date: '2026-12-29',
    items: [
      'Unter „Übungen und Geräte“ und im Trainingstag liegt der letzte Eintrag nicht mehr hinter dem Knopf.',
      'Neue Übung: Die Muskelgruppe stimmt jetzt für viel mehr deutsche und englische Namen, zum Beispiel „Latziehen“.',
      'Lange Übungsnamen passen in den Knopf „neu anlegen“.',
      'Ohne Trainingstag im Plan führt der Reiter Training direkt zum Plan.'
    ]
  },
  {
    v: '4.59.0',
    date: '2026-12-29',
    items: [
      'Neue Übung anlegen: Die Muskelgruppe wird richtig vorgeschlagen. „Trizepsdrücken“ landet bei Trizeps, „Kniebeuge“ bei Beine.',
      '„10 stück mandeln“ schlägt in der Suche keine zehn Handvoll mehr vor.'
    ]
  },
  {
    v: '4.58.0',
    date: '2026-12-29',
    items: [
      'Der letzte Eintrag des Tages verschwindet nicht mehr hinter den Vorschlägen.',
      'Skip und Krank bleiben stehen, auch wenn du dasselbe Training kurz davor extra gemacht hast.',
      'Zielgewicht festlegen geht jetzt mit einem Tipp weniger, „Ziel ausrechnen“ findest du auch am ersten Tag im Reiter Körper.',
      'Tagesstand: Tipp auf die Ringe, dort steht jetzt für jeden Nährwert, wie viel Prozent du erreicht hast, dazu die Zahl der Einträge.',
      'Die Übungssuche findet beim Hinzufügen und Tauschen auch Geräte und mitarbeitende Muskeln.'
    ]
  },
  {
    v: '4.57.0',
    date: '2026-12-29',
    items: [
      'Gericht neu gekocht oder Portion geändert: „1 ×“ trägt jetzt das neue Gewicht ein, nicht mehr das alte.',
      'Ein Extra-Training am Wochenende hakt den nächsten Montag nicht mehr vorab ab.',
      'Eingabefelder in Fenstern sind klar zu erkennen, und beim Scrollen durch den Tag machen die Vorschläge Platz.',
      '„Ziel ausrechnen“ fragt fehlende Angaben in einem Fenster ab und rechnet dann gleich weiter.',
      'Übungen und Geräte: Die Suche findet auch die Muskelgruppe, zum Beispiel „Beine“.'
    ]
  },
  {
    v: '4.56.0',
    date: '2026-12-29',
    items: [
      'Kleine Verbesserungen: „Weiter eintragen“ merkt sich auch gerechnete Kalorien, lange Trainingsnamen brechen oben nicht mehr um.'
    ]
  },
  {
    v: '4.55.0',
    date: '2026-12-29',
    items: [
      'Schnell eintragen aus Versehen geschlossen? „Weiter eintragen“ holt alles zurück.',
      'Training über Mitternacht: Name und Datum bleiben oben ganz lesbar.',
      'IRONLOG in zwei Fenstern: Auch bei Essen, Gewicht und Geräten geht nichts mehr verloren.'
    ]
  },
  {
    v: '4.54.0',
    date: '2026-12-29',
    items: [
      'Nährwerte aus Text: Bei „52 g Eiweiß von 170 g“ zählt wieder die gegessene Menge, nicht das Tagesziel.',
      'IRONLOG in zwei Fenstern: Änderungen am Plan überschreiben sich nicht mehr gegenseitig.'
    ]
  },
  {
    v: '4.53.0',
    date: '2026-12-29',
    items: [
      'Körper: Das Gewichts-Diagramm zeigt auch nach einer langen Wiegepause runde, verschiedene Werte an der Achse.',
      'Nährwerte aus Text: „Eiweißgehalt von 35 g“ und „Fettanteil beträgt 12 g“ werden erkannt.'
    ]
  },
  {
    v: '4.52.0',
    date: '2026-12-29',
    items: [
      'Training: Eine Übung, bei der du alle Sätze entfernt hast, konnte die Trainingsseite leer lassen. Behoben, und ein einzelner Fehler macht nie mehr die ganze Seite leer.',
      'Nährwerte aus Text: fett gesetzte Zahlen und Sätze wie „68 g an Kohlenhydraten“ oder „655 kcal: 52 g Eiweiß“ werden richtig gelesen.'
    ]
  },
  {
    v: '4.51.0',
    date: '2026-12-28',
    items: [
      'Training: Eine halb ausgefüllte Drop-Stufe ohne eingetragenes Körpergewicht konnte die Trainingsseite leer lassen. Behoben.',
      'Training: Die Bestwert-Zeile bei Dips und Klimmzügen bricht um, statt aus dem Bild zu laufen.',
      'Wochenvergleich: Die gezeigten Sätze passen jetzt immer zum Urteil daneben.',
      'Nährwerte aus Text: „mit 65 g Kohlenhydraten“ wird erkannt.'
    ]
  },
  {
    v: '4.50.0',
    date: '2026-12-28',
    items: [
      'Wochenvergleich: Entscheidet dein bester Satz, stehen jetzt genau diese beiden Sätze da.',
      'Verlauf der Ernährung: Das Datum im eigenen Zeitraum ist auch auf schmalen Handys ganz zu sehen.'
    ]
  },
  {
    v: '4.49.0',
    date: '2026-12-28',
    items: [
      'Wochenvergleich: Leichteres Gewicht mit klar besserem Satz gilt jetzt als „stärker“, passend zum Bestwert.',
      'Maße: Misst du am selben Tag erst gemeinsam und dann je Seite, zählt das Neuere. Die Figur zeigt immer dasselbe wie die Liste.',
      'Körpergewicht-Übungen lassen sich auch abhaken, bevor du dich das erste Mal gewogen hast.',
      'Große Schrift: Tabellen und Umschalter passen auch auf schmale Handys.'
    ]
  },
  {
    v: '4.48.0',
    date: '2026-12-28',
    items: [
      'Maße: Misst du erst nur eine Seite und später beide, zählt die neue Seite nicht mehr als Änderung. Einzelne Seiten heißen „links“ oder „rechts“.',
      'Klarere Sätze bei Gewichtsziel und „Ziel ausrechnen“.'
    ]
  },
  {
    v: '4.47.0',
    date: '2026-12-28',
    items: [
      'Vorgezogene Trainings zählen in der Woche, in der du sie gemacht hast, auch wenn in der Vorwoche eins ausfiel.',
      'Beim Nachtragen steht das geplante Training wieder ganz oben.',
      'Maße, die du einmal entspannt und danach nur angespannt misst, zeigen den neuen Wert mit Änderung.'
    ]
  },
  {
    v: '4.46.0',
    date: '2026-12-28',
    items: [
      'Gewichtstrend bleibt auch bei seltenem oder unregelmäßigem Wiegen durchgehend stehen.',
      'Maße, die du nur angespannt misst, sind so beschriftet und zeigen Änderung und Verlauf.',
      'Nachgeholtes zählt zuerst für dieselbe Woche. An einem Plan-Tag etwas anderes trainiert? Das ausgefallene Training steht jetzt unter „Nachholen“ und im Kalender als offen.',
      'Kalender und Einheiten öffnen schneller, wenn du oft an anderen Tagen trainierst.'
    ]
  },
  {
    v: '4.45.0',
    date: '2026-12-28',
    items: [
      'Gewichtstrend auch, wenn du dich nur alle ein bis zwei Wochen wiegst. Ein Tippfehler beim Gewicht verbiegt ihn kaum noch.',
      'Gleiches Training an mehreren Tagen: Nachgeholtes zählt der Reihe nach, „offen“ ist nur, was wirklich fehlt.',
      'Plan-Tage, die du nie gemacht hast, zählen in vergangenen Wochen als offen.',
      'Einheiten mit Pin-Geräten zeigen wieder die bewegten Kilos der übrigen Geräte.'
    ]
  },
  {
    v: '4.44.1',
    date: '2026-12-28',
    items: [
      'Kann dein Handy nicht speichern, steht die Warnung jetzt immer da, auch gleich nach dem Abschließen.'
    ]
  },
  {
    v: '4.44.0',
    date: '2026-12-28',
    items: [
      'Gewichtstrend und Prognose gibt es jetzt auch, wenn du dich nur einmal pro Woche wiegst.',
      'Auch nach zwei, drei Wochen ohne Waage siehst du deinen Trend noch.'
    ]
  },
  {
    v: '4.43.0',
    date: '2026-12-28',
    items: [
      'Fortschritt zeigt wieder deine längste Serie und wie viel Gewicht du in 28 Tagen bewegt hast.',
      'Übung: Jede Einheit nennt Maximum und Volumen.'
    ]
  },
  {
    v: '4.42.0',
    date: '2026-12-28',
    items: [
      'Fortschritt: Tipp auf die Woche und wähle jede alte Woche direkt aus. Auch vergleichen geht wieder mit jeder Woche.',
      'Bei Tagen, die lange her sind, steht jetzt überall das Jahr dabei.'
    ]
  },
  {
    v: '4.41.0',
    date: '2026-12-28',
    items: [
      'Ernährung, Verlauf: Datum und Balken überlappen sich im neuen Jahr nicht mehr.'
    ]
  },
  {
    v: '4.40.0',
    date: '2026-12-28',
    items: [
      'Plan ohne feste Wochentage: Fortschritt zeigt jede Einheit der Woche, und Training schlägt vor, was am längsten her ist.',
      'Zusätzliche Trainings stehen jetzt dabei, zum Beispiel „4 von 4 Trainings, 1 weiteres“.'
    ]
  },
  {
    v: '4.39.0',
    date: '2026-12-28',
    items: [
      'Körper: Was dein Kalorienziel bewirkt, stimmt jetzt auch, wenn dein Plan keine festen Wochentage hat.'
    ]
  },
  {
    v: '4.38.0',
    date: '2026-12-28',
    items: [
      'Körper: Was dein Kalorienziel bewirkt, stimmt jetzt auch nach einer Trainingspause.',
      'Ziel ausrechnen: bei hohem Gewicht nicht mehr zu viel Eiweiß und Fett.'
    ]
  },
  {
    v: '4.37.0',
    date: '2026-12-28',
    items: [
      'Ziel ausrechnen: Das Datum rechnet jetzt mit den Kalorien, die dastehen, und damit, dass das Tempo nachlässt.'
    ]
  },
  {
    v: '4.36.1',
    date: '2026-12-28',
    items: [
      'Verbrauch: Stehen Größe und Geschlecht schon da, fragt der Hinweis jetzt nach dem Gewicht.'
    ]
  },
  {
    v: '4.36.0',
    date: '2026-12-28',
    items: [
      'Nährwerte aus Text: Beim Prüfen steht dein Text jetzt über den Werten, mit „Text ändern“.',
      'Ein neuer Trainingstag für heute steht sofort im Training, sobald er eine Übung hat.'
    ]
  },
  {
    v: '4.35.0',
    date: '2026-12-28',
    items: [
      'Nährwerte aus Text rechnen Mengen mit: „2x Cheeseburger je 300 kcal“ sind 600. Ist die Menge unklar, fragt ein Knopf nach.',
      'Wochenvergleich sagt dazu, wenn auf dasselbe Körpergewicht gerechnet wurde.',
      'Zusatzgewicht lässt sich auch mit Plus eintippen, zum Beispiel „+7,5“.'
    ]
  },
  {
    v: '4.34.0',
    date: '2026-12-28',
    items: [
      'Nährwerte aus Text: Summen zählen nicht mehr doppelt, „je Stück“ wird malgenommen, und jede übergangene Zahl steht im Hinweis.',
      'Wochenvergleich: Bei Körpergewicht-Übungen steht jetzt das Zusatzgewicht, zum Beispiel „+5 kg × 8“.',
      'Auf schmalen Handys und mit großer Schrift ist nichts mehr abgeschnitten.'
    ]
  },
  {
    v: '4.33.0',
    date: '2026-12-28',
    items: [
      'Zielgewicht zum ersten Mal gewogen? Das steht jetzt dabei, bis dein Trend dort ankommt.',
      'Ziel ausrechnen sagt, wenn Eiweiß und Fett allein schon über den Kalorien liegen.',
      'Übungen: „wenig Daten“, wenn es für einen fairen Vergleich zu selten trainiert wurde.'
    ]
  },
  {
    v: '4.32.0',
    date: '2026-12-28',
    items: [
      'Übungen mit Körpergewicht: Zusatzgewicht und Wiederholungen entscheiden, nicht mehr die Waage.',
      'Tagesverbrauch: genauer in den ersten vier Wochen und beim Zunehmen.',
      'Zielgewicht gilt als erreicht, wenn dein Trend dort ist, nicht nach einer einzelnen Wiegung.',
      'Wieder da: Quote im Kalender, Veränderung beim Eintragen der Maße, Netto-Marke in der Tagesliste.'
    ]
  },
  {
    v: '4.31.0',
    date: '2026-12-28',
    items: [
      'Der alte Stil ist zurück: farbiger Schein, Verläufe, getönte Knöpfe und Abzeichen, in allen 9 Farbschemata.',
      'Kohlenhydrate, Eiweiß, Fett und Ballaststoffe haben wieder überall ihre eigene Farbe.',
      'Nährwerte aus Text versteht viele weitere Schreibweisen, zum Beispiel „1,250 kcal“ und Listen mit Überschrift.',
      'Löschst du ein Gerät mitten im Training, bleiben deine eingetragenen Sätze unverändert.'
    ]
  },
  {
    v: '4.30.0',
    date: '2026-12-28',
    items: [
      'Aus Versehen geschlossen? Maße, Gewicht und Produkte holst du mit „Weiter eintragen“ zurück.',
      'Zielgewicht geändert oder gelöscht: „Rückgängig“ stellt es wieder her.',
      'Nährwerte aus Text: Angaben wie „26 % vom Tagesziel“ stören nicht mehr, und was nicht zählt, steht immer dabei.'
    ]
  },
  {
    v: '4.29.0',
    date: '2026-12-28',
    items: [
      'Wochenvergleich mit dem Schnitt der 4 Wochen: Nach einer Pause steht „nach Pause“ statt „Neu“.',
      'Übungsseite: Liegt der Vergleich weiter zurück, steht dabei, bis wann.',
      'Nährwerte aus Text: „Du hast heute noch 650 kcal übrig“ zählt nicht mehr als Essen.'
    ]
  },
  {
    v: '4.28.0',
    date: '2026-12-28',
    items: [
      'Wochenvergleich: Lässt du einen Satz weg, gilt die Übung nicht mehr als stärker. War nur dein bester Satz besser, steht das dabei.',
      'Nährwerte aus Text: Auch Gerichte mit langem Namen zählen mit. Was nicht gezählt ist, nimmst du mit einem Tipp dazu.',
      'Barcode: Die App sagt genauer, ob eine Ziffer falsch ist, du offline bist oder das Produkt fehlt.'
    ]
  },
  {
    v: '4.27.0',
    date: '2026-12-28',
    items: [
      'Nährwerte aus Text: Beim Prüfen steht jetzt dabei, was zusammengezählt wurde und was nicht. Ist der Text nicht eindeutig, wechselst du mit einem Tipp zur anderen Lesart.',
      'Steht „pro 100 g“ und „pro Portion“ im Text, zählt die Portion. Werte in Klammern werden immer gelesen.',
      'Barcode: Bei einem Tippfehler sagt die App, dass eine Ziffer nicht stimmt.'
    ]
  },
  {
    v: '4.26.0',
    date: '2026-12-28',
    items: [
      'Verlauf einer Übung: Dropsätze mit mehreren Stufen sind ganz zu sehen, Sätze brechen nie mitten in der Zahl um.',
      'Nährwerte aus Text: Steht oben die Summe und darunter die Zutaten, wird nur einmal gezählt. „Pro Portion“ gilt vor dem ganzen Rezept, bei „650–750 kcal“ zählt die Mitte.',
      'Schnell eintragen: Nur Makros eingetippt? Die Kalorien werden daraus gerechnet.',
      'Übung suchen: Auch „Bizeps“ oder „Beine“ findet jetzt die passenden Übungen.',
      'Große Schrift am Handy: Nichts wird mehr abgeschnitten.'
    ]
  },
  {
    v: '4.25.0',
    date: '2026-12-28',
    items: [
      'Netto-Analyse und Mengen: Auch 1250 g und 102,5 g sind im Feld ganz zu sehen.',
      'Nährwerte aus Text: Zutaten mit eigener Überschrift und den Werten darunter werden erkannt.',
      'Verlauf einer Übung: Bei älteren Einheiten steht das Jahr dabei.',
      'War der Speicher einmal nicht erreichbar, lassen sich auch Essen und Gewicht aus dieser Zeit übernehmen (Plan › Zahnrad).'
    ]
  },
  {
    v: '4.24.0',
    date: '2026-12-28',
    items: [
      'Nährwerte aus Text: Zutaten werden nur addiert, wenn wirklich eine Zutatenliste dasteht. Sätze wie „mit extra Soße eher 950 kcal“ zählen nicht mit.',
      'Fehlen im Text die Kalorien, rechnet die App sie aus den Makros und sagt es dir.',
      'Körper: Links und rechts gemessene Werte stehen auch beim ersten Mal ganz in der Karte.',
      'Eigene Tabellen: Spalten wie „Eiweiß (g)“ werden erkannt.'
    ]
  },
  {
    v: '4.23.0',
    date: '2026-12-28',
    items: [
      'Nährwerte aus Text: Bei einem Rezept mit Zutaten zählt jetzt „Gesamt“, sonst die Summe aller Zutaten. Auch Tabellen und Kurzformen wie „35P 18F 50C“ gehen.',
      'Plan: Ein Training an vier oder mehr Tagen steht lesbar in der Liste.',
      'Meldungen verdecken in Fenstern nicht mehr den Titel und das Kreuz zum Schließen.',
      'Löschst du eine Übung mitten im Training, zählen deine Sätze weiter für ihren Muskel.'
    ]
  },
  {
    v: '4.22.0',
    date: '2026-12-28',
    items: [
      'Plan in einer Woche mehrmals ändern: Kein Training verschwindet, kommt zurück oder zählt für die falsche Woche.',
      'Gilt ein neuer Wochentag erst ab nächster Woche, sagt dir das die Meldung beim Speichern.',
      'Schmale Handys: Nährwerte wie „221,2 / 240 g“ und Namen im Kalender haben genug Platz.',
      'Die Suche nach Übungen hat dasselbe feine Löschkreuz wie die beim Essen.'
    ]
  },
  {
    v: '4.21.0',
    date: '2026-12-28',
    items: [
      'App-Symbol lang drücken und „Barcode scannen“ öffnet jetzt wirklich den Scanner.',
      'Plan mitten in der Woche ändern: Gemachte Trainings bleiben an ihrem Tag, nichts wird doppelt gezählt.',
      'Auf schmalen Handys stehen Gewichte wie 102,75 ganz im Feld.',
      'Sehr große Schrift: Nährwerte und Maße überdecken sich nicht mehr.',
      'Das Daily-Fenster ist nur noch so hoch wie sein Inhalt.'
    ]
  },
  {
    v: '4.20.0',
    date: '2026-12-28',
    items: [
      'Änderst du den Plan, bleiben vergangene Wochen, wie sie waren. Das gilt auch, wenn du einen Trainingstag löschst.',
      'Nach einer langen Lücke läuft die Trainingszeit mit dem nächsten Haken weiter.',
      'Neue Dropsätze sind auch in abgehakten Sätzen als Felder zu erkennen.',
      'Die Wochenseite zeigt bei den Sätzen den echten Unterschied zur Vergleichswoche.',
      'In der Suche gehen auch Kilo und Liter, z. B. „magerquark 0,5 kg“.'
    ]
  },
  {
    v: '4.19.0',
    date: '2026-12-28',
    items: [
      'Lange Übungsnamen stehen im Fortschritt ganz da.',
      'Auf schmalen Handys steht die Pause im Training unter der Zeit, der Name bricht nicht mehr mitten im Wort.',
      'Kommt nach dem letzten Haken 90 Minuten nichts mehr, endet die Trainingszeit dort.',
      '„Freies Training“ bleibt auch nach einem Neustart offen.',
      'Bei der Netto-Analyse kannst du Zutaten mit Menge suchen, z. B. „magerquark 500“.'
    ]
  },
  {
    v: '4.18.0',
    date: '2026-12-28',
    items: [
      'Training vergessen abzuschließen? Am nächsten Tag steht oben ein Hinweis, und die Trainingszeit endet beim letzten Haken.',
      '„Freies Training“ beginnt leer und zeigt nicht mehr „Heute ist Pause“.',
      'Ziehst du ein Training vor, gilt am geplanten Tag das Kalorienziel für Ruhetage.',
      'Viertel und andere krumme Portionen bleiben beim Ändern genau.',
      'Die Figur zeigt gute Veränderungen in Grün, alle Messungen stehen in einer Tabelle.',
      'Skip und Krank haben im Kalender eigene Zeichen, Knöpfe in hellen Farben sind besser zu sehen.'
    ]
  },
  {
    v: '4.17.0',
    date: '2026-12-28',
    items: [
      'Änderst du im Plan den Wochentag, zeigt Training sofort den richtigen Tag.',
      'Der Reiter Körper rechnet nach einer Zieländerung sofort mit dem neuen Kalorienziel.',
      'Holst du ein Training nach, steht am alten Tag, wann du es gemacht hast.',
      'Maße links und rechts stehen lesbar untereinander. Misst du nur einen Arm nach, bleibt der Vergleich richtig.',
      'Löschst du eine Übung, bleiben die Muskelsätze vergangener Wochen erhalten.',
      'Gerichte rechnen genauer, auch bei großen Töpfen.'
    ]
  },
  {
    v: '4.16.1',
    date: '2026-12-28',
    items: [
      'Passt jetzt auch mit breiter Handy-Schrift: Ringe verdecken keine Zahl, die Reiter unten werden nicht gekürzt.',
      'Balken sind an beiden Enden rund, der Kalender kürzt lange Namen sauber und umrandet heute.'
    ]
  },
  {
    v: '4.16.0',
    date: '2026-12-28',
    items: [
      'Das Aussehen von früher ist zurück: echtes Schwarz, runde Knöpfe, weiche Karten und die schwebende Leiste.',
      'Ringe zeigen auf einen Blick, wie weit du bei Kalorien, Eiweiß und Sätzen bist.',
      'Alle 9 Farbschemata haben wieder ihre alten Farben.',
      'Aufbau, neue Funktionen und Berechnungen bleiben, wie sie sind.'
    ]
  },
  {
    v: '4.15.0',
    date: '2026-12-28',
    items: [
      'Updates laden jetzt immer komplett, bevor sie übernehmen. Reißt das Netz dabei ab, läuft die bisherige Version einfach weiter.',
      'Der zweite Tipp eines Doppeltipps trägt nichts Falsches mehr ein, zum Beispiel beim Gewohnten in der Ernährung.',
      'Klimmzüge und Dips: „Nach unten kopieren“ übernimmt nur das Zusatzgewicht, nicht mehr dein ganzes Körpergewicht.',
      'Drop-Stufen gehen beim Abhaken und Abschließen nicht mehr verloren, ungespeicherte Änderungen an alten Einheiten auch nicht.',
      'Fortschritt und Kalender zählen geplante und nachgeholte Trainings jetzt gleich, auch bei mehreren Tagen je Woche.',
      'Neue Wochentage im Plan gelten ab heute und machen vergangene Wochen nicht mehr „offen“.'
    ]
  },
  {
    v: '4.14.0',
    date: '2026-12-28',
    items: [
      'Pausentage bekommen jetzt das Ruhetag-Ziel. Bisher stand dort das höhere Kalorienziel für Trainingstage.',
      'Training aus Versehen abgeschlossen? „Rückgängig“ bringt dich mit allen offenen Sätzen zurück.',
      'Suche mit Menge versteht mehr: „haferflocken 3 el“, „2 x 125 g milch“, „brot 2 scheiben“.',
      'Einstellungen und Backup stehen jetzt gut sichtbar unten im Plan.',
      'Kalender mit Erklärung der Farben, Gewichtsprognose mit klarerer Angabe, wenn sie noch unsicher ist.'
    ]
  },
  {
    v: '4.13.0',
    date: '2026-12-28',
    items: [
      'Suche mit Menge: Tipp „skyr 250“ oder „2x banane“ und dann auf das Plus, fertig.',
      'Ziel ausrechnen: Abnehmen, Halten oder Zunehmen wählen, IRONLOG rechnet die Kalorien aus deinem echten Verbrauch. Du findest es unter Körper und bei den Tageszielen.',
      'App-Symbol lange drücken: direkt zu Essen, Barcode-Scan oder Gewicht (Android).',
      'Nährwerte aus einer anderen App über „Teilen“ an IRONLOG schicken (Android, installierte App).'
    ]
  },
  {
    v: '4.12.0',
    date: '2026-12-28',
    items: [
      'Gewichtstrend neu gerechnet: Er läuft nicht mehr hinterher, und Zahl, Linie und Prognose zeigen denselben Wert. Einzelne Ausreißer stören kaum.',
      'Kalorien beim Training realistischer, also meist etwas niedriger. Dein geschätzter Tagesverbrauch bleibt fast gleich.',
      'Wochenvergleich: Mehr Gewicht mit viel weniger Wiederholungen gilt nicht mehr als stärker.',
      'Schätzungen zeigen, wie genau sie sind, zum Beispiel beim Körperfett und beim Tagesverbrauch.'
    ]
  },
  {
    v: '4.11.0',
    date: '2026-12-27',
    items: [
      'Plan: Die Woche steht auf einen Blick da, jeder Tag hat eine eigene Seite. Wochentage wählst du über Knöpfe, nicht mehr über den Namen.',
      'Der Plan rechnet mit: Du siehst, ob eine Woche genau nach Plan für deine Wochenziele reicht und welchem Muskel am meisten fehlt.',
      'Tippe eine Übung im Tag an, um Sätze zu ändern, zu tauschen oder sie zu verschieben. Neue Übungen bekommen gleich eine passende Satzzahl.',
      'Übungen und Geräte lassen sich durchsuchen. Jede Übung hat eine Seite mit Geräten, Einstellungen und dem Weg zum Verlauf.',
      'Training teilen: neues Bild in Dunkel, Hell oder ohne Hintergrund für eigene Fotos.',
      'Einstellungen aufgeräumt. Ein kleiner Punkt am Plan erinnert dich, wenn das letzte Backup lange her ist.'
    ]
  },
  {
    v: '4.10.0',
    date: '2026-12-27',
    items: [
      'Neue Reiter: „Körper“ steht jetzt für sich, „Statistik“ heißt „Fortschritt“. Einstellungen, Backup und Farbschema liegen im Plan hinter dem Zahnrad.',
      'Fortschritt zeigt zuerst, was zählt: deine Sätze je Muskel, welche Übungen stärker werden und welche nicht vorankommen.',
      'Jede Übung hat eine eigene Seite mit Diagramm, Bestwerten und allen Einheiten.',
      'Muskeln: neu gezeichneter Körper von vorn und hinten. Tippe einen Muskel an, um die Übungen dazu zu sehen.',
      'Kalender und Liste der Einheiten sind jetzt eine Seite. Tippe einen Tag an, um ihn anzusehen, zu ändern oder nachzutragen.',
      'Körper: Dein Gewicht mit Messpunkten und Trend, dazu was dein Kalorienziel mit deinem Gewicht macht.',
      'Tippe auf ein Maß, um seinen Verlauf zu sehen.'
    ]
  },
  {
    v: '4.9.0',
    date: '2026-12-27',
    items: [
      'Ernährung neu: Oben steht groß, was dir heute noch fehlt. Darunter dein Tag nach Mahlzeiten.',
      'Was du sonst um diese Zeit isst, steht unten bereit: ein Tipp trägt es ein, mit „Rückgängig“.',
      'In der Suche trägt das Plus deine übliche Menge sofort ein. Antippen öffnet wie bisher die Menge.',
      'Über die Leiste mit den letzten 7 Tagen wechselst du den Tag. Wischen geht weiter zurück, das Datum öffnet den Kalender.',
      'Tippe auf eine Mahlzeit, um sie heute nochmal einzutragen, ihre Uhrzeit zu ändern oder sie zu löschen.',
      'Der Verlauf steckt oben im Diagramm-Symbol. Heute zählt im Durchschnitt erst mit, wenn der Tag vorbei ist.',
      'Tagesziele, Dailys und der Import aus Text liegen oben unter den drei Punkten.',
      'Behoben: Ein Schnell-Eintrag mit mehreren Portionen behält beim Ändern seine Anzahl.'
    ]
  },
  {
    v: '4.8.0',
    date: '2026-12-27',
    items: [
      'Neuer Trainingsbildschirm: eine Liste statt vieler Karten. Offen ist nur die Übung, an der du bist, danach klappt die nächste von selbst auf.',
      'Striche oben zählen deine Sätze. Neben der Trainingszeit steht klein und blass, wie lange der letzte Satz her ist.',
      'Der Haken rechts trägt den nächsten Satz auch bei zugeklappten Übungen ein, praktisch für Supersätze. Zusätzliche Sätze schlagen die Werte von heute vor.',
      'Skip und Krank gehen mit einem Tipp, mit „Rückgängig“. Pausentage zählen von selbst, Nachgeholtes gilt als erledigt.',
      'Tippe oben auf den Trainingstag, um zu wechseln, auf das Datum für den Kalender, und wische über die Woche.',
      'Neue Schrift und neu abgestimmte Farben in allen 9 Schemata. Die übrigen Bereiche folgen.'
    ]
  },
  {
    v: '4.7.2',
    date: '2026-12-27',
    items: [
      'Test-App klar erkennbar: heißt jetzt „IRONLOG Test“, oranges Symbol mit Schraubenschlüssel und Orange als Start-Farbe (unter Daten › Farbschema änderbar).',
      'Adresse in einem Hinweis und die Begrüßung beim ersten Start stimmen jetzt (dort stand noch „IRONLOG 2.0 – Das ist neu“).'
    ]
  },
  {
    v: '4.7.1',
    date: '2026-12-27',
    items: [
      'Eigene Datenbank für die Test-App: Was du hier einträgst oder löschst, ändert deine echten Daten in der Hauptversion nicht mehr. Die Test-App startet deshalb leer – mit einem Backup aus der Hauptversion kannst du sie füllen.',
      'Stand der Hauptversion 4.7.0 übernommen.'
    ]
  },
  {
    v: '4.7.0',
    date: '2026-12-24',
    items: [
      'Ernährung › Tracking – neuer „Import“ neben „Daily“: Nährwerte aus der Zwischenablage oder als Text einfügen, kurz prüfen, speichern. Erkennt Text mit Bezeichnungen (z. B. „Kalorien: 1250“) und die Kurzform „1250, 110, 45, 55, 8“ (Kalorien, Kohlenhydrate, Eiweiß, Fett, Ballaststoffe).',
      'Der Restbudget-Matcher wurde dafür entfernt.'
    ]
  },
  {
    v: '4.6.1',
    date: '2026-12-18',
    items: [
      'Sekundäre Muskelgruppen pro Übung: Optional kannst du weitere Muskelgruppen angeben – sie zählen mit 0,5 Sätzen (Fractional Sets) ins Wochenvolumen.',
      'Korrektur bei Körpergewicht-Übungen: Alte Sätze (nur Zusatzgewicht) und neue Sätze mit Gesamtgewicht werden nicht mehr direkt verglichen – keine falschen PRs nach dem Einschalten, Wochenstand und Verlauf springen nicht mehr. Alte Werte siehst du im Verlauf als eigene Linie.',
      'Mehr Schutz für deine Daten: Ist der Ersatzspeicher beschädigt, wird er nicht mehr überschrieben – du bekommst stattdessen eine Meldung.',
      'Aufgeräumt: ungenutzter android-Ordner entfernt.'
    ]
  },
  {
    v: '4.6.0',
    date: '2026-12-11',
    items: [
      'Körpergewicht automatisch mitrechnen (Klimmzüge, Dips, Push-Ups): Lässt sich an jeder Übung und jedem Gerät (auch nachträglich beim Bearbeiten) aktivieren – mit frei eintragbarem Prozent-Anteil (Standard 100 %), realistischem Kleidungs-Zuschlag (Standard 1,5 kg) und optionalem Gürtel (+1 kg).',
      'Alle 3 Werte im Training sichtbar: Im Satz trägst du nur noch das Zusatzgewicht (+ kg) ein; Basis, Zusatz und Gesamtgewicht stehen direkt darunter und zählen sauber für Volumen, Bestwerte & Wochenstand.'
    ]
  },
  {
    v: '4.5.1',
    date: '2026-12-11',
    items: [
      'Aufgeräumte Übersicht in allen Tabs: Detailkarten wie Wochenplan, Muskelgruppen-Volumen, Konsistenz & Symmetrie, Bestwerte, Geräte-Verlauf, Aktuelle Maße, Körper-Analyse (Figur & Heatmap), Tageswerte (Ernährung) sowie das Farbschema (Daten) starten jetzt eingeklappt mit kompakter Zusammenfassung und öffnen sich auf Antippen.',
      'Im Wochenstand lassen sich zusätzlich einzelne Trainingstage unter „Übungen im Vergleich“ auf- und zuklappen.'
    ]
  },
  {
    v: '4.5.0',
    date: '2026-12-11',
    items: [
      'Statistik › Fortschritt – neuer „Wochenstand“: Zeigt jederzeit den aktiven Wochenvergleich für Gewicht, Wiederholungen und Volumen (ohne e1RM) – umschaltbar zwischen Vorwoche, Ø 4 Wochen und jeder beliebigen Kalenderwoche (z. B. KW 16 vs. KW 50).',
      'Nachhol-Erkennung: Wenn eine geplante Einheit verschoben oder später in der Woche nachgeholt wird (z. B. Montag-Push am Mittwoch), wird sie automatisch als „nachgeholt“ erkannt und sauber mit ihrem regulären Vorgänger verglichen.',
      'Visueller Aufbau mit Wochen-Puls, Plan-Status, Muskelgruppen-Volumenbalken und aufklappbaren Übungsdetails.'
    ]
  },
  {
    v: '4.4.1',
    date: '2026-12-08',
    items: [
      'Geschätzter Tagesverbrauch deutlich genauer & ruhiger: Rechnet jetzt über die gesamte kumulative Kalorienbilanz statt anfälliger Tagessprünge und dämpft Ausreißer durch unterschiedliche Wiegezeiten automatisch.'
    ]
  },
  {
    v: '4.4.0',
    date: '2026-12-04',
    items: [
      'Ernährung – Daily-Menü (statt Vorlagen & Einzel-Creatine): Eigene Haken wie Creatine, Omega 3 oder Vitamin D mit freiem Rhythmus (täglich, alle X Tage oder bestimmte Wochentage) anlegen – fällige Termine laufen automatisch weiter und werden erst am jeweiligen Tag zum Abhaken freigegeben.',
      'Ernährung – Mahlzeiten-Serie: Kleine Flamme direkt neben dem Datum zeigt, wie viele Tage am Stück du bereits Mahlzeiten getrackt hast.',
      'Tab-Leiste: Wieder die ruhige, umschlossene Kapsel um Symbol und Beschriftung aus ironlog-test.'
    ]
  },
  {
    v: '4.3.0',
    date: '2026-12-04',
    items: [
      'Ernährung: Neuer Daily Creatine Haken direkt im Tagesstand – pro Tag unabhängig abhakbar und in der Übersicht sichtbar.',
      'Ruhigeres & farbenfroheres Design: Jedes Farbschema erhält eine abgestimmte Partnerfarbe, sanften Lichtschimmer, mehrfarbige Verläufe auf Ringen, Balken und Diagrammen sowie weichere Übergänge.'
    ]
  },
  {
    v: '4.2.3',
    date: '2026-12-04',
    items: [
      'Android: Nach Statistik › Verlauf und dann Ernährung wurde die Seite breiter als der Bildschirm und die Tab-Leiste rutschte aus dem Bild – behoben.',
      'Gewählte Chips (z. B. „Kalorien“ in der Ernährungs-Übersicht, vorgewählte Portion) waren fast unsichtbar – jetzt wieder gut lesbar.',
      'Farbige Hinweise (z. B. „Ungespeicherte Änderungen“) und die Symbole für Ausfall/Krank im Verlauf haben wieder ihre Farbe.',
      'Rot etwas heller, damit Schrift in Rot überall gut lesbar ist; Zahlen an den Muskel-Chips der Heatmap kräftiger.',
      'Fortschrittsring wächst mit großer Systemschrift mit; das Datum über dem Titel bricht nicht mehr mitten im Datum um.',
      'Samsung Internet: Unter Daten › Farbschema steht jetzt, wie du den erzwungenen Dunkelmodus ausschaltest (den kann eine Website nicht selbst abschalten).',
      'Tab-Leiste: die farbige Kapsel sitzt auf jedem Gerät genau hinter dem Symbol; Bereichs-Umschalter mit 44-pt-Tippfläche.'
    ]
  },
  {
    v: '4.2.2',
    date: '2026-12-04',
    items: [
      'Farbschema „Rot“ ist jetzt ein klares Rot – vorher war es auf vielen Handys kaum von „Orange“ zu unterscheiden.',
      'Training: Ohne Einstellungs-Notiz bleibt die Zeile unter dem Gerät jetzt ausgeblendet. Eine Notiz legst du über „…“ › „Einstellung notieren“ an – danach steht sie wie gewohnt unter dem Gerät.',
      'Android: Browser mit erzwungenem Dunkelmodus (z. B. Samsung Internet) färben IRONLOG nicht mehr selbst um – helle Schemata bleiben hell, Farben bleiben echt.'
    ]
  },
  {
    v: '4.2.1',
    date: '2026-12-04',
    items: [
      'Training: Im Fortschrittsring passt „von 11“ wieder ganz hinein (Ring etwas größer), und die Datumszeile über dem Titel steht in normaler Schreibweise, damit sie seltener umbricht.'
    ]
  },
  {
    v: '4.2.0',
    date: '2026-12-04',
    items: [
      'Neues Design „Pulse“: große Titel, ruhige Flächen ohne Rahmen, runde Zahlen-Schrift (SF Pro Rounded auf dem iPhone, Roboto auf Android) und eine schwebende Tab-Leiste mit Kapsel hinter dem aktiven Symbol.',
      'Training: die Woche als ruhiges Band mit runden Tagen, der Kopf der Einheit als Karte mit Akzent-Schein, größere Eingabefelder und Haken in den Sätzen.',
      'Listen wie in den Systemeinstellungen (farbige Symbol-Kacheln), helle Farbschemata mit grauem Grund und weißen Karten, Sheets mit runderen Ecken.',
      'Alle Funktionen, Daten und Farbschemata bleiben unverändert.'
    ]
  },
  {
    v: '4.1.1',
    date: '2026-12-03',
    items: [
      'Kalorien mit Tausenderpunkt („2.500“) werden als Tagesziel und im Schnell-Eintrag richtig gespeichert – vorher wurden daraus 3 bzw. 1,2 kcal.',
      'Zugeklappte Übungen zeigen Kommagewichte wie 62,5 korrekt statt „–“.',
      'Mahlzeiten-Vorlagen aus Schnell-Einträgen zeigen die richtige Summe (vorher 100-fach).',
      'Open Food Facts: „Packung“ wird auch angeboten, wenn das Produkt keine Portionsgröße hat. Recap: Bestwerte gelöschter Übungen tragen ihren Namen.'
    ]
  },
  {
    v: '4.1.0',
    date: '2026-12-02',
    items: [
      'Neue Umfänge im Check-in: Unterarm und Unterschenkel (Waden) – entspannt und angespannt, zusammen oder links/rechts getrennt. Die Figur zeichnet sie nach deinen Maßen und färbt sie als eigene Zonen ein.',
      'Bestwerte: werden auch bei Kommazahlen erkannt (z. B. 62,5 kg), „Gewichts-PR“ zeigt die tatsächliche Last, und dieselbe Leistung wird nur einmal gefeiert.',
      'Recap: auf dem iPhone über das Teilen-Menü („Bild sichern“), keine doppelten Exporte, neue Höchstlast erscheint auf der Karte.',
      'Korrekturen: Restbudget-Matcher und Mahlzeiten-Vorlagen tragen wieder ein, Zielgewicht-Richtungswechsel, Gewichtsprognose nach Wiegepausen, Scanner-Kamera geht immer aus, „Alles zurücksetzen“ löscht auch Vorlagen und Ziel.'
    ]
  },
  {
    v: '4.0.2',
    date: '2026-12-02',
    items: [
      'Quiet Luxury Redesign: echte OLED-Tiefe mit eloxierten 1px-Top-Light-Kanten über alle 9 Farbschemata.',
      'Präzisions-Typografie mit durchgehenden tabular-nums, ruhigere Übungskarten, veredelte Satz-Tabellen und harmonisierte Statistik- & Ernährungsansichten.',
      'Fließende Übergänge: gleitende Kapsel in der Tab-Leiste und allen Umschaltern, weich animierte Fortschrittsringe und federnde Bottom-Sheets mit Backdrop-Blur.'
    ]
  },
  {
    v: '4.0.1',
    date: '2026-12-02',
    items: [
      'Aufgeräumt: Scheibenrechner und Progressions-Hinweise („Nächstes Ziel“) entfernt – Live-PR-Erkennung, PR-Animation, Muskel-Heatmap, Konsistenz & Symmetrie, Workout-Recap und Ernährungs-Power-Ups bleiben unverändert.'
    ]
  },
  {
    v: '4.0.0',
    date: '2026-12-02',
    items: [
      'Unchained Overhaul: Modulare ES-Architektur, veredeltes OLED-Telemetrie-Design mit dynamischem Akzent-Glow und geschmeidigen Mikro-Animationen.',
      'Interaktive Muskel-Heatmap (Vorder- und Rückansicht) unter Statistik › Körper mit Wochen- und 4-Wochen-Volumen.',
      'Intelligente Progressions-Hinweise für deinen nächsten e1RM-Rekord und Live-PR-Effekte beim Abhaken neuer Bestleistungen.',
      'Integrierter Scheibenrechner (Plate Calculator) mit Hantel-Visualisierung direkt an kg-Übungen und unter Daten.',
      'Shareable Workout-Recap-Karten als hochauflösende PNG-Grafik nach jeder Trainingseinheit und im Verlauf.',
      'Konsistenz- & Symmetrie-Telemetrie (Push/Pull, Ober-/Unterkörper, 12-Wochen-Streak) sowie Mahlzeiten-Vorlagen und Restbudget-Makro-Matcher.'
    ]
  },
  { v: '3.5.1', date: '2026-12-02', items: ['Drei weitere Farbschemata: Rot, Gelb und Orange.'] },
  {
    v: '3.5.0',
    date: '2026-12-02',
    items: [
      'Farbschema wählbar unter Daten: Graphit, Ozean, Violett, Limette sowie die hellen Schemata Papier und Sand. Die ganze App stellt sich sofort um und merkt sich die Wahl auf diesem Gerät.'
    ]
  },
  {
    v: '3.4.0',
    date: '2026-12-02',
    items: [
      'Gewichtsziele: Zielgewicht und beliebig viele Zwischenziele unter Statistik › Körper – erreichte Etappen werden mit Datum abgehakt.',
      'Prognose: ungefähre Wochen und voraussichtliches Datum bis zum nächsten Zwischenziel und zum Zielgewicht, als Spanne und mit Fortschrittsbalken.',
      'Die Kachel „Gewicht“ zeigt das nächste Ziel, den Restabstand und die ungefähre Restzeit. Antippen öffnet alle Ziele.',
      'Ziele werden im Backup mitgesichert.'
    ]
  },
  { v: '3.3.2', date: '2026-12-02', items: ['Barcode-Scanner liest auch leicht unscharfe Strichcodes und nutzt Autofokus und Zoom, wo das Gerät es erlaubt.'] },
  { v: '3.3.1', date: '2026-12-02', items: ['Titel in der Kopfleiste auf dem iPhone wieder scharf.'] },
  {
    v: '3.3.0',
    date: '2026-12-02',
    items: [
      'Speichern-Knopf in langen Formularen bleibt sichtbar, auch auf kleinen iPhones.',
      'Größere Tippflächen, keine abgeschnittenen Beschriftungen mehr, bessere Lesbarkeit.'
    ]
  },
  {
    v: '3.2.0',
    date: '2026-12-01',
    items: [
      'Unabhängige Prüfung für iPhone und Samsung/Android mit zahlreichen Korrekturen.',
      'Barcode-Erkennung funktioniert ohne Internet. Samsung-Health-Import genauer.',
      'Geschätzter Verbrauch springt bei seltenem Wiegen nicht mehr.'
    ]
  },
  { v: '3.1.0', date: '2026-12-01', items: ['Neues Design für alle Ansichten.'] }
];

export const INITIAL_EXERCISES = [
  { id: 'ex_shoulder_press', name: 'Schulterdrücken Maschine', category: 'Schultern' },
  { id: 'ex_lat_raise', name: 'Seitheben Kabel (oder Maschine)', category: 'Schultern' },
  { id: 'ex_oh_triceps', name: 'Overhead Trizeps Extensions', category: 'Trizeps' },
  { id: 'ex_triceps_pushdown', name: 'Trizeps Pushdowns', category: 'Trizeps' },
  { id: 'ex_chest_press', name: 'Brustpresse', category: 'Brust' },
  { id: 'ex_lat_pulldown', name: 'Latzug', category: 'Rücken' },
  { id: 'ex_chest_row', name: 'Brustgestütztes Rudern', category: 'Rücken' },
  { id: 'ex_rev_pec_deck', name: 'Reverse Pec Deck', category: 'Schultern' },
  { id: 'ex_preacher_curls', name: 'Preacher Curls', category: 'Bizeps' },
  { id: 'ex_hammer_curls', name: 'Hammer Curls', category: 'Bizeps' },
  { id: 'ex_seated_leg_curl', name: 'Beinbeuger sitzend', category: 'Beine' },
  { id: 'ex_squat_legpress', name: 'Squats (oder Beinpresse)', category: 'Beine' },
  { id: 'ex_rdl', name: 'Romanian Deadlift', category: 'Beine' },
  { id: 'ex_leg_extension', name: 'Beinstrecker', category: 'Beine' },
  { id: 'ex_adductor', name: 'Adduktoren-Maschine', category: 'Beine' },
  { id: 'ex_abductor', name: 'Abduktoren-Maschine', category: 'Po' },
  { id: 'ex_calf_raise', name: 'Wadenheben', category: 'Beine' },
  { id: 'ex_facepulls', name: 'Facepulls am Kabel', category: 'Schultern' },
  { id: 'ex_single_triceps_pushdown', name: 'Single-Arm Trizeps Pushdowns', category: 'Trizeps' },
  { id: 'ex_incline_hammer_curls', name: 'Incline Hammer Curls', category: 'Bizeps' }
];

export const INITIAL_MACHINES = [
  { id: 'm_sp_1', exerciseId: 'ex_shoulder_press', name: 'Gym80 Schulterpresse (Pin)', setupNote: 'Sitz auf 4, Griff eng', unit: 'pin' },
  { id: 'm_sp_2', exerciseId: 'ex_shoulder_press', name: 'Hammer Strength Plate-Loaded', setupNote: 'Sitz auf 3', unit: 'kg' },
  { id: 'm_lr_1', exerciseId: 'ex_lat_raise', name: 'Kabelturm A (1:2 Übersetzung)', setupNote: 'Rolle auf Hüfthöhe', unit: 'pin' },
  { id: 'm_lr_2', exerciseId: 'ex_lat_raise', name: 'Seitheben Maschine', setupNote: 'Sitz 5', unit: 'pin' },
  { id: 'm_oht_1', exerciseId: 'ex_oh_triceps', name: 'Kabelturm A (Seil über Kopf)', setupNote: 'Rolle unten', unit: 'pin' },
  { id: 'm_tp_1', exerciseId: 'ex_triceps_pushdown', name: 'Kabelturm A (V-Griff / Stange)', setupNote: 'Rolle ganz oben', unit: 'pin' },
  { id: 'm_cp_1', exerciseId: 'ex_chest_press', name: 'Brustpresse Sitzend (Pin)', setupNote: 'Sitz 4, Rückenpolster 2', unit: 'pin' },
  { id: 'm_cp_2', exerciseId: 'ex_chest_press', name: 'Plate-Loaded Brustpresse', setupNote: 'Sitz 3', unit: 'kg' },
  { id: 'm_lp_1', exerciseId: 'ex_lat_pulldown', name: 'Latzug - Turm A (schwer)', setupNote: 'Beinpolster 3, weiter Mag-Grip', unit: 'pin' },
  { id: 'm_lp_2', exerciseId: 'ex_lat_pulldown', name: 'Latzug - Gym80', setupNote: 'Sitz 4', unit: 'pin' },
  { id: 'm_cr_1', exerciseId: 'ex_chest_row', name: 'T-Bar / Chest Supported Row (Plate)', setupNote: 'Brustpolster 3, Fußraste hoch', unit: 'kg' },
  { id: 'm_cr_2', exerciseId: 'ex_chest_row', name: 'Rudermaschine (Pin)', setupNote: 'Sitz 4, Brustpolster 2', unit: 'pin' },
  { id: 'm_rpd_1', exerciseId: 'ex_rev_pec_deck', name: 'Pec Deck Maschine (Reverse)', setupNote: 'Sitz 5, Arme auf Raste 1', unit: 'pin' },
  { id: 'm_pc_1', exerciseId: 'ex_preacher_curls', name: 'Preacher Curl Maschine', setupNote: 'Sitz 3', unit: 'pin' },
  { id: 'm_pc_2', exerciseId: 'ex_preacher_curls', name: 'Scott-Bank + SZ-Stange', setupNote: 'Polster auf 4', unit: 'kg' },
  { id: 'm_hc_1', exerciseId: 'ex_hammer_curls', name: 'Kurzhanteln (Stehend/Sitzend)', setupNote: 'Bank 80°', unit: 'kg' },
  { id: 'm_slc_1', exerciseId: 'ex_seated_leg_curl', name: 'Beinbeuger Sitzend (Gym80)', setupNote: 'Rücken 4, Rolle 3, Oberschenkelpolster fest', unit: 'pin' },
  { id: 'm_sq_1', exerciseId: 'ex_squat_legpress', name: '45° Beinpresse (Plate-Loaded)', setupNote: 'Rückenlehne Stufe 2', unit: 'kg' },
  { id: 'm_sq_2', exerciseId: 'ex_squat_legpress', name: 'Hackenschmidt / Pendulum Squat', setupNote: 'Schulterpolster Standard', unit: 'kg' },
  { id: 'm_sq_3', exerciseId: 'ex_squat_legpress', name: 'Langhantel Rack (Frei)', setupNote: 'Safety Pins auf 8', unit: 'kg' },
  { id: 'm_rdl_1', exerciseId: 'ex_rdl', name: 'Langhantel (Olympia 20kg)', setupNote: 'Zughilfen ab WS 1', unit: 'kg' },
  { id: 'm_le_1', exerciseId: 'ex_leg_extension', name: 'Beinstrecker Maschine', setupNote: 'Rücken 3, Schienbeinrolle 4', unit: 'pin' },
  { id: 'm_add_1', exerciseId: 'ex_adductor', name: 'Adduktoren Maschine', setupNote: 'Startweite maximal, Rücken 2', unit: 'pin' },
  { id: 'm_abd_1', exerciseId: 'ex_abductor', name: 'Abduktoren Maschine', setupNote: 'Startweite 1', unit: 'pin' },
  { id: 'm_cr_calf_1', exerciseId: 'ex_calf_raise', name: 'Wadenheben Stehend / Beinpresse', setupNote: 'Schulterpolster 5', unit: 'kg' },
  { id: 'm_fp_1', exerciseId: 'ex_facepulls', name: 'Kabelturm A (langes Seil)', setupNote: 'Rolle auf Brusthöhe', unit: 'pin' },
  { id: 'm_satp_1', exerciseId: 'ex_single_triceps_pushdown', name: 'Kabelturm A (Einhand-Schlaufe)', setupNote: 'Rolle ganz oben', unit: 'pin' },
  { id: 'm_ihc_1', exerciseId: 'ex_incline_hammer_curls', name: 'Schrägbank + Kurzhanteln', setupNote: 'Schrägbank Raste 4 (ca. 60°)', unit: 'kg' }
];

export const INITIAL_SPLITS = [
  {
    id: 'day_mon_push',
    order: 1,
    name: 'Montag – Push',
    isRest: false,
    items: [
      { exerciseId: 'ex_shoulder_press', labelOverride: 'Schulterdrücken Maschine', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_sp_1' },
      { exerciseId: 'ex_lat_raise', labelOverride: 'Seitheben Kabel', targetSets: 3, targetRepRange: '2–3 WS', defaultMachineId: 'm_lr_1' },
      { exerciseId: 'ex_oh_triceps', labelOverride: 'Overhead Trizeps Extensions', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_oht_1' },
      { exerciseId: 'ex_triceps_pushdown', labelOverride: 'Trizeps Pushdowns', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_tp_1' },
      { exerciseId: 'ex_chest_press', labelOverride: 'Brustpresse', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_cp_1' }
    ]
  },
  {
    id: 'day_tue_pull',
    order: 2,
    name: 'Dienstag – Pull',
    isRest: false,
    items: [
      { exerciseId: 'ex_lat_pulldown', labelOverride: 'Latzug', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_lp_1' },
      { exerciseId: 'ex_chest_row', labelOverride: 'Brustgestütztes Rudern', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_cr_1' },
      { exerciseId: 'ex_rev_pec_deck', labelOverride: 'Reverse Pec Deck', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_rpd_1' },
      { exerciseId: 'ex_preacher_curls', labelOverride: 'Preacher Curls', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_pc_1' },
      { exerciseId: 'ex_hammer_curls', labelOverride: 'Hammer Curls', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_hc_1' }
    ]
  },
  { id: 'day_wed_rest', order: 3, name: 'Mittwoch – Pause', isRest: true, items: [] },
  {
    id: 'day_thu_legs',
    order: 4,
    name: 'Donnerstag – Beine',
    isRest: false,
    items: [
      { exerciseId: 'ex_seated_leg_curl', labelOverride: 'Beinbeuger sitzend', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_slc_1' },
      { exerciseId: 'ex_squat_legpress', labelOverride: 'Squats (oder Beinpresse)', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_sq_1' },
      { exerciseId: 'ex_rdl', labelOverride: 'Romanian Deadlift', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_rdl_1' },
      { exerciseId: 'ex_leg_extension', labelOverride: 'Beinstrecker', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_le_1' },
      { exerciseId: 'ex_adductor', labelOverride: 'Adduktoren-Maschine', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_add_1' },
      { exerciseId: 'ex_abductor', labelOverride: 'Abduktoren-Maschine', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_abd_1' },
      { exerciseId: 'ex_calf_raise', labelOverride: 'Wadenheben', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_cr_calf_1' }
    ]
  },
  {
    id: 'day_fri_shoulders_arms',
    order: 5,
    name: 'Freitag – Schultern & Arme',
    isRest: false,
    items: [
      { exerciseId: 'ex_shoulder_press', labelOverride: 'Schulterdrücken Maschine', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_sp_1' },
      { exerciseId: 'ex_lat_raise', labelOverride: 'Seitheben Kabel (oder Maschine)', targetSets: 3, targetRepRange: '2–3 WS', defaultMachineId: 'm_lr_1' },
      { exerciseId: 'ex_facepulls', labelOverride: 'Facepulls am Kabel', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_fp_1' },
      { exerciseId: 'ex_oh_triceps', labelOverride: 'Overhead Trizeps Extensions', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_oht_1' },
      { exerciseId: 'ex_single_triceps_pushdown', labelOverride: 'Single-Arm Trizeps Pushdowns', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_satp_1' },
      { exerciseId: 'ex_preacher_curls', labelOverride: 'Preacher Curls', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_pc_1' },
      { exerciseId: 'ex_incline_hammer_curls', labelOverride: 'Incline Hammer Curls', targetSets: 2, targetRepRange: '2 WS', defaultMachineId: 'm_ihc_1' }
    ]
  },
  { id: 'day_weekend_rest', order: 6, name: 'Samstag & Sonntag – Pause', isRest: true, items: [] }
];
