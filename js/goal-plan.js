/* Ernährung › Ziele: Kalorienziel aus dem gemessenen Verbrauch und dem gewünschten Tempo ausrechnen. */

import { raw, html, cls, icon, clamp, todayIso, addDays, fmtNum, parseNum, uid, haptic } from './utils.js';
import { toast, Sheets, renderView } from './ui.js';
import { Actions } from './registry.js';
import { NUTRI_KEYS, NUTRI_META, fmtN, kcalFromMacros } from './nutrition-logic.js';
import { fmtKg, fmtApproxDate, hallDays, WEIGHT_MIN, WEIGHT_MAX } from './body-logic.js';
import { Nutri } from './nutrition-store.js';
import { weightGoalView, openCheckinSheet } from './view-body-sheets.js';
import { tdeeNow, weekShare } from './view-body.js';

/** Tempo in kg pro Woche. Obergrenze ist 1 % des Körpergewichts, darüber geht vermehrt Muskelmasse verloren. */
export const PACES = { lose: [0.25, 0.5, 0.75], gain: [0.1, 0.2, 0.3] };
const MIN_KCAL = 1200;                       // darunter schlägt die App nichts vor
const step = (v, s) => Math.round(v / s) * s;

/**
 * tdee/rest/train aus estimateTdee, kg = Gewicht, rate = kg pro Woche mit Vorzeichen, own = bisherige Ziele.
 * Eiweiß, Fett und Ballaststoffe bleiben wie eingestellt, sonst 2 g bzw. 0,9 g je Kilo und 30 g. Kohlenhydrate füllen auf.
 * → { base, train (null ohne Trennung), low (unter dem Grundumsatz oder an der Untergrenze),
 *     pace (kg pro Woche mit diesen Kalorien), floored (Untergrenze greift, langsamer als gewählt),
 *     over (so viele kcal liegen die Makros über dem Ziel, 0 bis zu einem Abstand von 50) }
 */
export function planGoals({ tdee, rest, train = null, kg, rate = 0, own = null, split = false, bmr = null, heightCm = null }) {
  // Eiweiß und Fett richten sich nicht nach viel Körperfett: höchstens das Gewicht bei BMI 30 zählt
  const ref = heightCm ? Math.min(kg, 30 * (heightCm / 100) ** 2) : kg;
  const shift = (rate * 7700) / 7;
  const day = (burn, own) => {
    const kcal = Math.max(MIN_KCAL, step(burn + shift, 50));
    const pick = (o) => ({ protein: (o && o.protein) || step(ref * 2, 5), fat: (o && o.fat) || step(ref * 0.9, 5), fiber: (o && o.fiber) || 30 });
    const fill = (m) => step((kcal - kcalFromMacros({ ...m, carbs: 0 })) / 4, 5);
    let m = pick(own);
    if (fill(m) < 50) m = { ...m, fat: Math.min(m.fat, step(ref * 0.7, 5)) };      // sehr niedriges Ziel: erst am Fett sparen
    if (fill(m) < 50 && !(own && own.protein)) m = { ...m, protein: step(ref * 1.6, 5) };                  // dann Eiweiß an die untere Grenze, eigene Werte bleiben
    return { kcal, carbs: Math.max(0, fill(m)), ...m };
  };
  const two = split && train !== null && train > rest;
  const base = day(two ? rest : tdee, own);
  const extra = own && own.trainOn && own.train ? Object.fromEntries(NUTRI_KEYS.map((k) => [k, own.train[k] || own[k]])) : own;
  const hard = two ? day(train, extra) : null;
  const above = (d) => (d ? Math.round(kcalFromMacros(d)) - d.kcal : 0);
  const over = Math.max(above(base), above(hard));
  // Greift die Untergrenze, wird es langsamer als gewählt: Datum und Text rechnen mit dem Ziel, das wirklich dasteht
  const share = two ? clamp((tdee - rest) / (train - rest), 0, 1) : 0;
  const mean = base.kcal + (hard ? share * (hard.kcal - base.kcal) : 0);
  const floored = shift < 0 && mean - (tdee + shift) > 30;                         // bis 25 kcal kommen vom Runden
  const pace = floored ? Math.min(0, ((mean - tdee) * 7) / 7700) : rate;
  return { base, train: hard, pace, floored, over: over > 50 ? over : 0, low: base.kcal < (bmr ?? kg * 20) || base.kcal <= MIN_KCAL };
}

/** Gewogen in den letzten 90 Tagen? Aus einem uralten Gewicht wird kein Kalorienziel gerechnet. */
const recentWeight = () => Nutri.weights.some((w) => w.kg && w.date >= addDays(todayIso(), -90));

/** Was für die erste Rechnung noch fehlt, in einem Fenster. Danach geht es gleich mit dem Ergebnis weiter. */
function openBasics() {
  const p = Nutri.profile;
  const need = { kg: !recentWeight(), cm: p.heightCm === null, sex: !p.sex };
  const word = [need.kg && (Nutri.weights.some((w) => w.kg) ? 'dein aktuelles Gewicht' : 'dein Gewicht'), need.cm && 'deine Größe', need.sex && 'dein Geschlecht'].filter(Boolean);
  if (!word.length) { openCheckinSheet(); return; }                       // nur alte Wiegungen: ein frisches Gewicht fehlt
  const list = word.length > 1 ? `${word.slice(0, -1).join(', ')} und ${word[word.length - 1]}` : word[0];
  Sheets.open({
    title: 'Ziel ausrechnen',
    body: html`
      <form class="form" novalidate>
        <p class="form-intro">Dafür braucht IRONLOG noch ${list}. Später zählt, was du wirklich isst und wiegst.</p>
        ${need.kg ? html`<div class="field"><label class="field-label" for="gb-kg">Gewicht heute</label><div class="input-unit"><input class="input" id="gb-kg" type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off"><span>kg</span></div></div>` : ''}
        ${need.cm || need.sex ? html`<div class="bw-two">
          ${need.cm ? html`<div class="field"><label class="field-label" for="gb-cm">Größe</label><div class="input-unit"><input class="input" id="gb-cm" type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off"><span>cm</span></div></div>` : ''}
          ${need.sex ? html`<div class="field"><label class="field-label" for="gb-sex">Geschlecht</label><div class="select-wrap"><select class="input" id="gb-sex"><option value="">–</option><option value="m">männlich</option><option value="w">weiblich</option></select>${icon('chevron-down', 'select-chevron')}</div></div>` : ''}
        </div>` : ''}
        <p class="form-error" role="alert" hidden></p>
        <button type="submit" class="btn btn--primary btn--lg btn--block">Weiter</button>
      </form>`,
    onMount(el, handle) {
      el.addEventListener('submit', (e) => {
        e.preventDefault();
        const err = el.querySelector('.form-error');
        const fail = (msg, id) => { err.textContent = msg; err.hidden = false; haptic('warn'); el.querySelector(id).focus(); };
        const val = (id) => { const f = el.querySelector(id); return f ? f.value.trim() : ''; };
        const kg = parseNum(val('#gb-kg'));
        const cm = parseNum(val('#gb-cm'));
        const sex = val('#gb-sex');
        if (need.kg && (kg === null || kg < WEIGHT_MIN || kg > WEIGHT_MAX)) return fail(`Gewicht: bitte einen Wert zwischen ${WEIGHT_MIN} und ${WEIGHT_MAX} kg eintragen.`, '#gb-kg');
        if (need.cm && (cm === null || cm < 120 || cm > 230)) return fail('Größe bitte zwischen 120 und 230 cm eintragen.', '#gb-cm');
        if (need.sex && !sex) return fail('Bitte das Geschlecht wählen, der Grundumsatz hängt davon ab.', '#gb-sex');
        if (need.kg) Nutri.saveWeight({ id: uid('bw'), date: todayIso(), kg, m: {}, note: '', createdAt: Date.now() });
        if (need.cm || need.sex) Nutri.setProfile({ ...(need.cm ? { heightCm: cm } : {}), ...(need.sex ? { sex } : {}) });
        haptic();
        handle.close();
        renderView();
        if (tdeeNow().ok) openGoalPlan(); else toast('Gespeichert', { type: 'success' });
      });
    }
  });
}

export function openGoalPlan() {
  const t = tdeeNow();
  if (!t.ok || !recentWeight()) { openBasics(); return; }
  const today = todayIso();
  const goal = weightGoalView(today);
  const kg = goal.trend.ok ? goal.trend.trendKg : goal.status.currentKg ?? Nutri.weights.filter((w) => w.kg).slice(-1)[0].kg;
  const target = goal.status.hasTarget && !goal.status.reached ? goal.status.targetKg : null;
  const rec = Nutri.goalRecord(today);
  const st = {
    dir: target === null ? 'keep' : target < kg ? 'lose' : 'gain',
    pace: 1,
    split: rec ? rec.trainOn : t.train !== null
  };
  const plan = () => planGoals({
    tdee: t.tdee, rest: t.rest, train: t.train, kg, own: rec, split: st.split, bmr: t.anchor ? t.anchor.bmr : null, heightCm: Nutri.profile ? Nutri.profile.heightCm : null,
    rate: st.dir === 'keep' ? 0 : PACES[st.dir][st.pace] * (st.dir === 'lose' ? -1 : 1)
  });
  /** Vorauswahl: mittleres Tempo, bei wenig Verbrauch das ruhige. Die App schlägt nichts vor, wovor sie gleich warnt. */
  const presetPace = () => { st.pace = 1; if (st.dir === 'lose' && plan().low) st.pace = 0; };
  presetPace();
  const seg = (name, value, options, label) => html`
    <div class="seg" role="group" aria-label="${label}" style="--seg-n:${options.length};--seg-i:${options.findIndex(([v]) => v === value)}">
      ${options.map(([v, l]) => html`<button type="button" class="${cls('seg-btn', v === value && 'is-active')}" data-gp="${name}" data-v="${v}" aria-pressed="${v === value ? 'true' : 'false'}">${l}</button>`)}
    </div>`;
  const unit = (k) => (k === 'kcal' ? '' : ' g');
  /** Bisheriges Ziel zum Vergleich: getrennt je Spalte, sonst der Schnitt der Woche. */
  const before = (k, train) => {
    if (!rec) return null;
    if (train && rec.trainOn) return rec.train[k] || rec[k];
    if ((st.split && t.train !== null) || !rec.trainOn) return rec[k];
    return rec[k] ? Math.round(rec[k] + weekShare(t).share * ((rec.train[k] || rec[k]) - rec[k])) : null;
  };
  const cell = (k, v, train) => {
    const old = before(k, train);
    return html`<td><b>${fmtN(k, v)}${unit(k)}</b>${old && old !== v ? html`<small>bisher ${fmtN(k, old)}</small>` : ''}</td>`;
  };

  /** Was mit Eiweiß und Fett wirklich passiert: Bei sehr niedrigem Ziel wird zuerst am Fett gespart. */
  const macroNote = (p) => {
    if (!rec || !(rec.protein || rec.fat)) return p.base.protein < kg * 1.9 ? 'Eiweiß liegt unter 2 g je Kilo, das reicht hier. Kohlenhydrate füllen auf.' : 'Eiweiß mit rund 2 g je Kilo Körpergewicht, Kohlenhydrate füllen auf.';
    if (!p.base.carbs) return 'Dein Eiweiß und Fett füllen das Ziel schon aus, für Kohlenhydrate bleibt nichts übrig.';
    const was = (train) => (train && rec.trainOn && rec.train && rec.train.fat) || rec.fat;
    const less = rec.fat && (p.base.fat < was(false) || (p.train && p.train.fat < was(true)));
    if (less) return `${rec.protein ? 'Eiweiß bleibt wie bei dir, ' : ''}Fett ist niedriger, damit noch Kohlenhydrate übrig bleiben.`;
    return `${[rec.protein && 'Eiweiß', rec.fat && 'Fett'].filter(Boolean).join(' und ')} ${rec.protein && rec.fat ? 'bleiben' : 'bleibt'} wie bei dir, Kohlenhydrate füllen auf.`;
  };

  const body = () => {
    const p = plan();
    const pace = Math.abs(p.pace);
    // Wie bei den Gewichtszielen: Mit gleichem Kalorienziel lässt das Tempo nach und nach nach
    const days = target !== null && pace >= 0.07 && (st.dir === 'lose') === (target < kg) ? hallDays(Math.abs(target - kg), pace / 7) : null;
    const goalKg = target === null ? '' : fmtKg(target).replace(' ', '\u00a0');
    const date = Number.isFinite(days) && days !== null ? fmtApproxDate(addDays(today, Math.round(days)), today) : '';
    const when = days === null ? '' : Number.isFinite(days) ? `Damit wiegst du ${date || 'in den nächsten Tagen'} etwa ${goalKg}. `
      : `Bis ${goalKg} reicht dieses Ziel allein nicht, das Tempo lässt mit der Zeit nach. Rechne unterwegs neu. `;
    return html`
      <p class="form-intro gp-intro">Du verbrauchst am Tag etwa <b>${fmtNum(t.tdee, 0)} kcal</b>. Was willst du mit deinem Gewicht machen?</p>
      ${seg('dir', st.dir, [['lose', 'Abnehmen'], ['keep', 'Halten'], ['gain', 'Zunehmen']], 'Richtung')}
      ${st.dir === 'keep' ? '' : html`
        <div class="gp-pace" role="group" aria-label="Tempo in Kilo pro Woche">
          ${PACES[st.dir].map((v, i) => html`<button type="button" class="${cls(i === st.pace && 'is-active')}" data-gp="pace" data-v="${i}" aria-pressed="${i === st.pace ? 'true' : 'false'}"><span>${['ruhig', 'mittel', 'zügig'][i]}</span><b>${fmtNum(v, 2)}</b></button>`)}
        </div>
        <p class="gp-unit">kg pro Woche</p>`}
      <table class="vals gp-vals">
        <thead><tr><th scope="col"><span class="sr-only">Nährwert</span></th><th scope="col">${p.train ? 'Ruhetag' : 'Jeden Tag'}</th>${p.train ? html`<th scope="col">Trainingstag</th>` : ''}</tr></thead>
        <tbody>${NUTRI_KEYS.map((k) => html`<tr data-k="${k}"><th scope="row">${NUTRI_META[k].label}</th>${cell(k, p.base[k], false)}${p.train ? cell(k, p.train[k], true) : ''}</tr>`)}</tbody>
      </table>
      <p class="hint gp-note">${when}${macroNote(p)}</p>
      ${t.source === 'prior' || !t.confidence || t.confidence.days < 18 ? html`<p class="hint">Noch ein grober Startwert. Nach vier Wochen Essen und Wiegen wird er genau.</p>` : ''}
      ${p.floored ? html`<p class="hint gp-low">Weniger als ${fmtNum(MIN_KCAL, 0)} kcal schlägt IRONLOG nicht vor. Damit ${pace >= 0.07 ? `verlierst du etwa ${fmtNum(pace, 1)} kg pro Woche` : 'hältst du dein Gewicht etwa'}.</p>` : ''}
      ${p.over ? html`<p class="hint gp-low">Dein Eiweiß und Fett ergeben schon ${fmtNum(p.over, 0)} kcal mehr als das Ziel.</p>` : ''}
      ${p.low ? html`<p class="hint gp-low">Das ist sehr wenig, etwa so viel, wie dein Körper im Liegen braucht.${st.dir === 'lose' && st.pace > 0 ? ' Nimm lieber ein ruhigeres Tempo.' : ''}</p>` : ''}
      ${t.train !== null ? html`
        <label class="switch-row gp-switch"><span class="switch-text"><b>An Trainingstagen mehr essen</b><small>Im Schnitt der Woche bleibt es gleich viel.</small></span>
          <input type="checkbox" class="switch" data-gp-split ${st.split ? raw('checked') : ''}></label>` : ''}
      <button type="button" class="btn btn--primary btn--lg btn--block btn--stick" data-gp="take" style="margin-top:14px">Als Ziel übernehmen</button>`;
  };
  Sheets.open({
    title: 'Ziel ausrechnen',
    body: body(),
    onMount(el, handle) {
      el.addEventListener('change', (e) => {
        if (!e.target.matches('[data-gp-split]')) return;
        st.split = e.target.checked;
        haptic();
        handle.setBody(body());
      });
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-gp]');
        if (!b) return;
        if (b.dataset.gp === 'take') {
          const p = plan();
          const prev = Nutri.goals.find((g) => g.from === today) || null;
          const zero = Object.fromEntries(NUTRI_KEYS.map((k) => [k, null]));
          Nutri.setGoal({ from: today, ...p.base, trainOn: Boolean(p.train), train: p.train || (rec && rec.train) || zero });
          haptic('success');
          handle.close();
          renderView();
          toast(`Neues Ziel: ${fmtNum(p.base.kcal, 0)} kcal${p.train ? `, an Trainingstagen ${fmtNum(p.train.kcal, 0)}` : ''}`, {
            type: 'success',
            action: { label: 'Rückgängig', run: () => { if (prev) Nutri.setGoal(prev); else Nutri.removeGoal(today); renderView(); } }
          });
          return;
        }
        if (b.dataset.gp === 'dir') { st.dir = b.dataset.v; presetPace(); } else st.pace = Number(b.dataset.v);
        haptic();
        handle.setBody(body());
      });
    }
  });
}
Actions['goal-plan'] = () => openGoalPlan();

/** Zeile, die zur Rechnung führt (Ziele und Tagesverbrauch). */
export const goalPlanRow = (sub) => html`
  <button type="button" class="row" data-act="goal-plan"><span class="row-icon">${icon('target')}</span><span class="row-text"><span class="row-title">Ziel ausrechnen</span><span class="row-sub">${sub}</span></span><span class="row-end">${icon('chevron-right')}</span></button>`;
