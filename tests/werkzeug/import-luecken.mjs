// Jede kcal-Zahl im Text muss gezählt sein oder im Hinweis stehen
import { readNutriText as n } from '../../js/nutri-paste.js';
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../features.test.mjs', import.meta.url),'utf8');
const T = []; for (const m of src.matchAll(/\['((?:[^'\\]|\\.)*kcal(?:[^'\\]|\\.)*)'/g)) T.push(eval(`'${m[1]}'`));
for (const f of process.argv.slice(2)) T.push(...readFileSync(f,'utf8').split(/\n====\n/));
let c = 0;
for (const t of new Set(T)) { const r = n(t); if (!r) continue; const nums = [...t.matchAll(/(\d[\d.]*)\s*kcal/gi)].map((m) => +m[1].replace(/\./g,'')); const note = r.note.replace(/\./g,'');
  const miss = nums.filter((x) => x !== r.vals.kcal && !new RegExp(`(^|\\D)${x}(\\D|$)`).test(note)); if (miss.length && !/gesamt|summe|zusammen|insgesamt|ergeb|100 ?g|portion/i.test(t)) { c++; console.log(r.vals.kcal, miss.join(','), '|', t.replace(/\n/g,' / ').slice(0,190), '|', r.note.replace(/\n/g,' ')); } }
console.log(c, 'von', new Set(T).size);
