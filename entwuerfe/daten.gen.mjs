import { demoData, day } from '../tests/demo-daten.mjs';
import { writeFileSync } from 'node:fs';
const d = demoData(); const wo = d.sessions.filter((s) => s.entries.length);
const split = d.splits[0];
const entries = split.items.map((it) => {
  const hist = wo.filter((s) => s.date < day(0)).map((s) => ({ date: s.date, e: s.entries.find((e) => e.exerciseId === it.exerciseId) })).filter((x) => x.e).slice(-8).reverse();
  const last = hist[0].e; const ex = d.exercises.find((e) => e.id === it.exerciseId); const m = d.machines.find((x) => x.id === last.machineId);
  return { name: ex.name, cat: ex.category, machine: m.name, note: m.setupNote, unit: m.unit, bw: ex.bodyweight ? 81.9 : 0,
    hist: hist.map((h) => ({ date: h.date, sets: h.e.sets.map((s) => ({ w: s.bwExtra ?? s.weight, r: s.reps, p: s.partials, t: s.type })) })),
    sets: last.sets.map((s) => ({ w: s.bwExtra ?? s.weight, r: s.reps, p: s.partials, t: s.type, done: false })) };
});
const log = d.nutrition.entries.filter((e) => e.date === day(0)).map((e) => ({ t: e.time, n: e.name, g: e.grams, por: e.portion ? `${e.portion.count} × ${e.portion.label}` : '', v: Object.values(e.per100).map((x) => x * e.grams / 100) }));
const foods = d.nutrition.foods.map((f) => ({ n: f.name, v: Object.values(f.per100), g: (f.portions[0] || { grams: 100 }).grams }));
writeFileSync(new URL('./daten.js', import.meta.url), `export const entries=${JSON.stringify(entries)};\nexport const log=${JSON.stringify(log)};\nexport const foods=${JSON.stringify(foods)};\nexport const goal=[2600,300,170,70,30];\n`);
