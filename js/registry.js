/* Verzeichnisse für Ereignisse (Actions/Changes/Inputs) und Ansichten – ohne eigene Importe, damit sich jedes Modul gefahrlos eintragen kann. */

/* ---------- Ereignis-Delegation ----------------------------------------------
   Statt hunderter inline-onclick-Attribute (mit von Hand zusammengesetzten
   Parametern) gibt es genau einen Listener je Ereignistyp. Elemente tragen
   data-act="name" und ihre Parameter als data-Attribute. */
export const Actions = {};   // click
export const Changes = {};   // change (select, checkbox, date …)
export const Inputs = {};    // input (Tippen)
export const Views = {};            // name → { render(), header?() }
