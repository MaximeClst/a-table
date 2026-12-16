'use strict';
/* Planificateur du profil Elodie : part des menus V13 validés. Une prise dont tous les aliments sont choisis
   reste identique à la V13. Sinon, chaque aliment retiré est remplacé par un aliment choisi du même rôle
   (viande, féculent, fruit, légume…), puis les leviers de la prise sont recalculés sur ses cibles V13 :
   protéines par la viande ou le fromage blanc, lipides par l'huile ou le beurre de cacahuète (le steak sans huile),
   glucides par le fruit ou le féculent. Une seule viande par repas, 100 g de légumes par prise solide,
   poids cuits, lipides à 1 g près de la cible (sinon un avertissement).
   Choix par repas (« picks », clé « jour|repas ») : même calcul, avec la viande ou le féculent demandé. */
(function () {
  const NUT = ['P', 'L', 'G', 'kcal'];
  const MEATS = ['poulet', 'thon', 'steak', 'sardines'];
  const CARBS = ['riz', 'pates', 'pdt'];
  const BREADS = ['biscotte_seigle', 'galette'];
  const FRUITS = ['pomme', 'poire', 'banane'];
  const VEG = ['haricots', 'tomate', 'concombre'];
  const PIECE = { oeuf: 50, blanc_oeuf: 33, biscotte_seigle: 10, galette: 7 };
  const isMain = n => n === 'Déjeuner' || n === 'Dîner';

  function apports(F, q) {
    const t = { P: 0, L: 0, G: 0, kcal: 0 };
    for (const k in q) for (const n of NUT) t[n] += q[k] * F[k][n] / 100;
    return t;
  }
  function solve(F, q, free, tgt) {
    for (const k in free) q[k] = 0;
    for (let it = 0; it < 200; it++) {
      for (const k in free) {
        const n = free[k], per = F[k][n] / 100;
        if (per <= 0) continue;
        q[k] = Math.max((tgt[n] - (apports(F, q)[n] - q[k] * per)) / per, 0);
      }
    }
    return q;
  }
  function round(k, v) {
    if (k === 'huile') return Math.round(v * 10) / 10;
    if (PIECE[k]) return Math.round(v / PIECE[k]) * PIECE[k];
    return Math.round(v);
  }
  const fr = x => String(Number(x.toFixed(1))).replace('.', ',');

  function plan(engine, selected, times = {}, picks = {}) {
    const F = engine.foods, has = k => selected.has(k);
    const warnings = new Set();
    let dayWarn = [];
    const use = {};
    const count = k => { use[k] = (use[k] || 0) + 1; };
    const pickLeast = (list, avoid, penal) => list.filter(k => has(k) && !avoid.includes(k))
      .sort((a, b) => (use[a] || 0) + (penal ? penal(a) : 0) - (use[b] || 0) - (penal ? penal(b) : 0) || list.indexOf(a) - list.indexOf(b))[0] || null;

    function replacement(k, prise, q, dayMain) {
      const inMeal = Object.keys(q);
      if (MEATS.includes(k)) {
        // Steak et sardines sont gras : seulement là où la cible de lipides le permet (≥ 10 g) ; pas de steak hors repas.
        const fatty = (prise.target[1] ?? 0) < 10 ? ['steak', 'sardines'] : isMain(prise.name) ? [] : ['steak'];
        const avoid = inMeal.concat(fatty, isMain(prise.name) ? dayMain.meats : []);
        return pickLeast(MEATS, avoid) || pickLeast(MEATS, inMeal.concat(fatty)) || (has('oeuf') && !('oeuf' in q) ? 'oeuf' : null)
          || (has('fromage_blanc') && !isMain(prise.name) ? 'fromage_blanc' : null);
      }
      if (CARBS.includes(k)) {
        const pen = c => (c === 'pdt' && (prise.target[2] || 0) >= 45 ? 3 : 0);
        // Varier dans la journée, sauf si cela impose les pommes de terre pour une grosse portion de glucides.
        const c1 = pickLeast(CARBS, inMeal.concat(dayMain.carbs), pen), c2 = pickLeast(CARBS, inMeal, pen);
        return (c1 && !(c1 === 'pdt' && pen(c1)) ? c1 : c2 || c1) || pickLeast(BREADS, inMeal);
      }
      if (BREADS.includes(k)) return pickLeast(BREADS, inMeal);
      if (FRUITS.includes(k)) return pickLeast(FRUITS, inMeal) || pickLeast(BREADS, inMeal);
      if (VEG.includes(k)) return pickLeast(VEG, inMeal);
      const chain = {
        whey: ['fromage_blanc', 'blanc_oeuf'], fromage_blanc: ['blanc_oeuf', 'whey', 'poulet', 'thon'],
        blanc_oeuf: ['fromage_blanc'], oeuf: ['blanc_oeuf'], jus: ['banane', 'pomme', 'poire', 'galette']
      }[k] || [];
      return chain.find(c => has(c) && !(c in q)) || null;
    }

    const mainProts = MEATS.concat('oeuf').filter(has), mainCarbs = CARBS.concat(BREADS).filter(has);
    function adapt(prise, dayName, dayMain) {
      if (!isMain(prise.name)) return adaptWith(prise, dayMain, {});
      const key = `${dayName}|${prise.name}`, want = picks[key] || {}, base = Object.keys(prise.q);
      const force = { prot: mainProts.includes(want.prot) ? want.prot : null, carb: mainCarbs.includes(want.carb) ? want.carb : null };
      const m = adaptWith(prise, dayMain, force);
      const auto = { prot: base.find(k => MEATS.includes(k) && has(k)) || null, carb: base.find(k => CARBS.includes(k) && has(k)) || null };
      m.pick = { key, picked: !!(force.prot || force.carb), auto, prot: mainProts.find(k => k in m.q) || null,
        carb: mainCarbs.find(k => k in m.q) || null, prots: mainProts, carbs: mainCarbs };
      return m;
    }

    function adaptWith(prise, dayMain, force) {
      const q0 = prise.q;
      const T = { P: prise.target[0], L: prise.target[1], G: prise.target[2] };
      const main = isMain(prise.name);
      const forced = k => { const r = MEATS.includes(k) ? force.prot : CARBS.includes(k) ? force.carb : null; return r && r !== k ? r : null; };
      if (Object.keys(q0).every(k => has(k) && !forced(k))) {
        Object.keys(q0).forEach(count);
        return { name: prise.name, q: { ...q0 }, macros: apports(F, q0), note: prise.note || '', target: prise.target, changed: false };
      }
      const q = {}, subs = [], chosen = [], dropped = [];
      for (const [k, v] of Object.entries(q0)) {
        const f = forced(k);
        if (f) { q[f] = v; chosen.push([k, f]); continue; }
        if (has(k)) { q[k] = v; continue; }
        const r = replacement(k, prise, { ...q0, ...q }, dayMain);
        if (!r || r in q) { dropped.push(k); continue; }
        // portion de départ : pièce pour pièce, 100 g de légumes ; les leviers seront recalculés
        q[r] = PIECE[k] && PIECE[r] ? v / PIECE[k] * PIECE[r] : VEG.includes(r) ? 100 : v;
        subs.push([k, r]);
      }
      const meat = MEATS.find(m => m in q);
      // Steak (20 % MG) : jamais d'huile, la portion de steak règle les lipides (comme en V13).
      if (meat === 'steak') delete q.huile;
      // Petit déjeuner sans huile : beurre de cacahuète sur les tartines, si choisi.
      if (prise.name === 'Petit déjeuner' && !('huile' in q) && meat !== 'steak' && has('cacahuete')) q.cacahuete = 0;
      const free = {};
      if (T.L != null) {
        const l = ['huile', 'cacahuete'].find(k => k in q);
        if (l) free[l] = 'L';
        else if (meat === 'steak' || meat === 'sardines') free[meat] = 'L';
        else if (has('huile') && (main || prise.name === 'Petit déjeuner')) { q.huile = 0; free.huile = 'L'; }
        else if (has('cacahuete') && !main) { q.cacahuete = 0; free.cacahuete = 'L'; }
      }
      if (T.P != null) {
        const p = (meat && !(meat in free) ? meat : null)
          || ['fromage_blanc', 'whey', 'blanc_oeuf'].find(k => k in q && !(k in free))
          || (!meat && 'oeuf' in q && main ? 'oeuf' : null);
        if (p) free[p] = 'P';
      }
      if (T.G != null) {
        const g = FRUITS.find(k => k in q && !(k in free)) || CARBS.find(k => k in q) || BREADS.find(k => k in q) || ('jus' in q ? 'jus' : null);
        if (g) free[g] = 'G';
      }
      solve(F, q, free, { P: T.P ?? 0, L: T.L ?? 0, G: T.G ?? 0 });
      const r = {};
      for (const k in q) { const v = k in free ? round(k, q[k]) : q[k]; if (v > 0) r[k] = v; }
      Object.keys(r).forEach(count);
      const m = apports(F, r);
      const where = prise.name;
      const warn = t => { if (!dayWarn.includes(t)) dayWarn.push(t); };
      if (T.L != null && Math.abs(m.L - T.L) > 1) warn(`${where} : ${fr(m.L)} g de lipides pour ${fr(T.L)} g visés.`);
      if (T.P != null && m.P < T.P - 4) warn(`${where} : ${fr(m.P)} g de protéines pour ${fr(T.P)} g visés.`);
      if (T.G != null && Math.abs(m.G - T.G) > 6) warn(`${where} : ${fr(m.G)} g de glucides pour ${fr(T.G)} g visés.`);
      const name = k => F[k].name.charAt(0).toLowerCase() + F[k].name.slice(1);
      const swap = ([a, b]) => `${name(b)} au lieu de ${name(a)}`;
      const parts = subs.map(swap).concat(dropped.map(a => `sans ${name(a)}`));
      let note = [chosen.length ? 'Votre choix : ' + chosen.map(swap).join(' ; ') + '.' : '',
        parts.length ? 'Adapté à vos aliments : ' + parts.join(' ; ') + '.' : ''].filter(Boolean).join(' ');
      if (meat === 'steak' && main) note += ' Steak sans matière grasse ajoutée.';
      if (r.oeuf && r.fromage_blanc && prise.name === 'Collation de l’après-midi') note += ' Flan œuf et fromage blanc comme d’habitude.';
      return { name: prise.name, q: r, macros: m, note, target: prise.target, changed: true };
    }

    const days = engine.days.map(day => {
      const dayMain = { meats: [], carbs: [] };
      dayWarn = [];
      let opts = day.breakfasts.filter(b => b.requires.every(has));
      if (!opts.length) opts = [day.breakfasts[0]];
      const breakfasts = opts.map(b => ({ id: b.id, label: b.label, ...adapt(b, day.name, dayMain) }));
      const meals = [breakfasts[0]].concat(day.prises.map(p => {
        const m = adapt(p, day.name, dayMain);
        if (isMain(p.name)) {
          const meat = MEATS.find(k => k in m.q), carb = CARBS.find(k => k in m.q);
          if (meat) dayMain.meats.push(meat);
          if (carb) dayMain.carbs.push(carb);
        }
        return m;
      }));
      const total = { P: 0, L: 0, G: 0, kcal: 0 };
      meals.forEach(m => NUT.forEach(n => total[n] += m.macros[n]));
      const withIng = m => ({ ...m, ingredients: ingredients(engine, m.q) });
      return { name: day.name, type: day.type, meals: meals.map(withIng), breakfasts: breakfasts.map(withIng), total, warnings: dayWarn };
    });

    if (!MEATS.some(has)) warnings.add('Aucune viande ni poisson choisi : les déjeuners et dîners manquent de protéines.');
    if (!CARBS.some(has)) warnings.add('Aucun féculent choisi (riz, pâtes, pommes de terre).');
    if (!VEG.some(has)) warnings.add('Aucun légume choisi : il manque 100 g de légumes à chaque prise solide.');
    const carbsPerWeek = {};
    days.forEach(d => d.meals.filter(m => isMain(m.name)).forEach(m => { const c = CARBS.find(k => k in m.q); if (c) carbsPerWeek[c] = (carbsPerWeek[c] || 0) + 1; }));
    const off = days.reduce((n, d) => n + d.warnings.length, 0);
    if (off) warnings.add(`${off} prise${off > 1 ? 's' : ''} s’écarte${off > 1 ? 'nt' : ''} des cibles avec ces aliments : le détail est indiqué dans Mes menus, journée par journée.`);
    return { days, warnings: [...warnings], carbsPerWeek };
  }

  function ingredients(engine, q) {
    const F = engine.foods;
    return Object.keys(q).map(k => {
      let v = q[k], unit = 'g', state = '';
      if (PIECE[k]) {
        v = v / PIECE[k]; unit = '';
        state = { oeuf: 'à cuire, jaunes conservés', blanc_oeuf: '≈ 33 g / blanc, ou blanc liquide', biscotte_seigle: '10 g / pièce estimés', galette: '7 g / pièce estimés' }[k];
      } else if (k === 'jus') unit = 'ml';
      else if (['poulet', 'steak', 'riz', 'pates'].includes(k)) state = 'pesé cuit';
      else if (k === 'pdt') state = 'épluchées, cuites à l’eau';
      else if (['thon', 'sardines', 'haricots'].includes(k)) state = 'égoutté';
      return { key: k, name: F[k].name, amount: fr(v) + (unit ? ' ' + unit : ''), state };
    });
  }

  const r50 = x => Math.ceil(x / 50) * 50, r10 = x => Math.ceil(x / 10) * 10;
  const SHOP = {
    oeuf: (v, c) => { const k = Math.round(v / 50), b = Math.round((c.blanc_oeuf || 0) / 33);
      return b ? [`${k} œufs entiers + ${b} blancs`, `${k + b} œufs (${b} jaunes non utilisés), ou ${k} œufs et ${fr(c.blanc_oeuf)} g de blanc liquide en brique`] : [`${k} œufs entiers`, '']; },
    blanc_oeuf: v => [`${Math.round(v / 33)} blancs`, `Blanc liquide en brique (${fr(v)} g) ou œufs entiers dont les jaunes ne sont pas utilisés`],
    poulet: v => [`${fr(v)} g cuits`, `Prévoir environ ${r50(v * 1.6)} g crus pour avoir une marge de cuisson ; peser le résultat et réserver le surplus`],
    steak: v => [`${fr(v)} g cuits`, `Prévoir environ ${r10(v * 1.64)} g crus`],
    thon: v => [`${fr(v)} g égouttés`, 'Vérifier le poids égoutté sur les boîtes'],
    sardines: v => [`${fr(v)} g égouttés`, `Une réserve totalisant au moins ${fr(v)} g égouttés`],
    fromage_blanc: v => [`${fr(v)} g`, `Au moins ${fr(v)} g, selon le conditionnement disponible`],
    whey: v => [`${fr(v)} g de poudre`, `${fr(v)} g minimum du produit retenu`],
    riz: v => [`${fr(v)} g cuits`, `Prévoir environ ${r10(v / 2)} g secs ; le poids cuit final prime`],
    pates: v => [`${fr(v)} g cuites et égouttées`, `Prévoir environ ${r10(v / 2)} g sèches`],
    pdt: v => [`${fr(v)} g cuites à l’eau, épluchées`, `Prévoir environ ${r10(v * 1.43)} g avant épluchage`],
    biscotte_seigle: v => [`${Math.round(v / 10)} biscotte${v > 10 ? 's' : ''}`, 'Hypothèse de 10 g par pièce'],
    galette: v => [`${Math.round(v / 7)} galette${v > 7 ? 's' : ''}`, 'Hypothèse de 7 g par pièce'],
    haricots: v => [`${fr(v)} g égouttés`, `Boîtes totalisant au moins ${fr(v)} g de poids net égoutté`],
    tomate: v => [`${fr(v)} g`, `Environ ${fr(v + 50)} g pour la marge de préparation`],
    concombre: v => [`${fr(v)} g`, `Environ ${fr(v + 50)} g`],
    pomme: v => [`${fr(v)} g sans trognon`, `Environ ${r50(v * 1.28)} g entières`],
    poire: v => [`${fr(v)} g sans trognon`, `Environ ${r50(v * 1.23)} g entières`],
    banane: v => [`${fr(v)} g de chair`, `Environ ${Math.max(1, Math.ceil(v / 120))} banane(s) avec la peau`],
    cacahuete: v => [`${fr(v)} g`, `Au moins ${r50(v)} g disponibles`],
    huile: v => [`${fr(v)} g`, `${fr(v)} g disponibles ; ce total inclut toutes les prises`],
    jus: v => [`${fr(v)} ml`, v <= 1000 ? 'Un contenant de 1 litre' : `${Math.ceil(v / 1000)} litres`]
  };
  const GROUP = { 'Protéines': 'Protéines et produits frais', 'Féculents': 'Féculents', 'Légumes': 'Légumes et fruits', 'Fruits': 'Légumes et fruits', 'Épicerie': 'Épicerie et boisson' };

  function shopping(engine, needs) {
    const F = engine.foods, groups = [];
    for (const k of Object.keys(F)) {
      const v = needs[k];
      if (!v || (k === 'blanc_oeuf' && needs.oeuf)) continue;
      const title = GROUP[F[k].cat];
      let g = groups.find(x => x.title === title);
      if (!g) groups.push(g = { title, items: [] });
      const [quantity, note] = SHOP[k] ? SHOP[k](v, needs) : [fr(v) + ' g', ''];
      g.items.push({ id: 'f-' + k, key: k, name: F[k].name, quantity, note });
    }
    let e = groups.find(x => x.title === 'Épicerie et boisson');
    if (!e) groups.push(e = { title: 'Épicerie et boisson', items: [] });
    e.items.push({ id: 'f-epices', name: 'Sel, poivre, épices', quantity: 'Selon votre goût', note: 'Vérifier le placard ; aucune sauce supplémentaire prévue' });
    return groups;
  }

  window.PlannerElodie = { plan, shopping, ingredients };
})();
