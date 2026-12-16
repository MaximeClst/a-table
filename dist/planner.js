'use strict';
/* Planificateur du profil Maxime : recalcule les 4 journées types à partir des aliments choisis dans « Mes courses ».
   Règles reprises des menus V2 : cibles par prise (page 13 mise à l'échelle), une seule protéine par repas sauf
   « protéine + œuf », jambon de poulet au petit déjeuner seulement, nouilles sans matière grasse ajoutée,
   grammages arrondis à 5 g (huile au gramme, œufs à l'unité). Répartition des féculents et des protéines équilibrée
   sur la semaine (la journée de repos compte 4 fois).
   Séance le matin ou l'après-midi (choix par journée, « times ») : mêmes cibles par prise, remises dans l'ordre
   pour que les glucides restent autour de la séance. Le total de la journée ne change pas.
   Choix par repas (« picks », clé « jour|type de repas ») : la protéine ou le féculent choisi remplace celui prévu
   pour ce déjeuner ou ce dîner, sans redistribuer les autres. */
(function () {
  const NUT = ['P', 'L', 'G', 'kcal'];
  const SLOW = ['riz', 'pates', 'pdt', 'nouilles'];
  const MEATS = ['poulet', 'thon', 'steak', 'sardines'];
  const FATTY = ['steak', 'sardines'];
  const VEG = ['haricots', 'tomate', 'concombre', 'legumes'];
  const CAPS = { pdt: 300 }; // grammes par repas (pommes de terre : volume)
  const PAQUET = 60; // nouilles : toujours 1 paquet entier (Wai Wai, 60 g sec)
  const FRUITS = ['banane', 'mangue', 'ananas', 'letchi', 'mandarine', 'pompote', 'dattes']; // collations
  const AUTRES = ['pomme', 'poire', 'orange', 'kiwi', 'raisin', 'fraise', 'peche', 'pasteque']; // ajoutés par l'utilisateur : servis en priorité
  const FRUITS_AVANT = ['dattes', 'mangue', 'banane', 'letchi', 'pompote', 'ananas', 'raisin']; // au choix avant la séance (petit volume)
  const WHEY_MAX = 2; // prises par jour
  const SCOOP = 22.5; // créatine NPL : 2 scoops par jour de séance, un le matin et un avant la séance
  const FRUITS_SEANCE = ['dattes', 'mangue', 'banane', 'letchi', 'pompote']; // digestes, avant la séance

  function apports(F, q) {
    const t = { P: 0, L: 0, G: 0, kcal: 0 };
    for (const k in q) for (const n of NUT) t[n] += q[k] * F[k][n] / 100;
    return t;
  }

  function solve(F, fixed, free, target) {
    const q = { ...fixed };
    const tgt = { P: target[0], L: target[1], G: target[2] };
    for (const k in free) q[k] = 0;
    for (let it = 0; it < 200; it++) {
      for (const k in free) {
        const n = free[k], per = F[k][n] / 100;
        if (per <= 0) continue;
        const others = apports(F, q)[n] - q[k] * per;
        q[k] = Math.max((tgt[n] - others) / per, 0);
      }
    }
    return q;
  }

  function round(k, v) {
    if (k === 'huile') return Math.round(v);
    if (k === 'jus') return Math.round(v / 10) * 10;
    if (k === 'oeuf') return Math.round(v / 50) * 50;
    if (k === 'galette') return Math.round(v / 7) * 7;
    if (k === 'pain_mie') return Math.round(v / 12.5) * 12.5;
    if (k === 'pompote') return Math.round(v / 45) * 45;
    return Math.round(v / 5) * 5;
  }

  const TRAINING = ['CrossFit', 'Calisthénie A', 'Calisthénie B'];

  function plan(engine, selected, times = {}, picks = {}) {
    const am = d => times[TRAINING[d]] === 'matin';
    const F = engine.foods, T = engine.targets;
    const has = k => selected.has(k);
    const pick = list => list.find(has) || null;
    const pickRot = (list, i) => { const l = list.filter(has); return l.length ? l[i % l.length] : null; };
    const warnings = [];
    let wheyLeft = WHEY_MAX; // remis à zéro chaque jour
    const takeWhey = () => (has('whey') && wheyLeft > 0 ? (wheyLeft--, 'whey') : null);
    const scoop = has('creatine_npl') ? SCOOP : 0, scoopG = scoop * F.creatine_npl.G / 100;
    const plusG = (t, g) => [t[0], t[1], t[2] + g]; // les glucides du scoop du matin sont retirés de la boisson de séance
    const extra = AUTRES.filter(has);
    const chosenFruit = (key, list, auto) => { const w = (picks[key] || {}).fruit; return list.includes(w) ? w : auto; };
    function withFruit(m, key, list, auto, fruit) {
      if (!list.length) return m;
      m.pick = { key, picked: fruit !== auto, auto: { fruit: auto }, fruit, fruits: list };
      m.alerts = m.pick.picked ? ecarts(m) : [];
      return m;
    }

    function prise(name, target, fixed, free, opts = {}) {
      fixed = Object.fromEntries(Object.entries(fixed).filter(([k, v]) => k && k !== 'null' && v > 0));
      free = Object.fromEntries(Object.entries(free).filter(([k]) => k && k !== 'null' && !(k in fixed)));
      let q = solve(F, fixed, free, target);
      for (const [k, cap, alt] of opts.caps || []) {
        if (free[k] && q[k] > cap && alt) {
          fixed[k] = cap; delete free[k];
          if (alt && !(alt in fixed)) free[alt] = 'G';
          q = solve(F, fixed, free, target);
        }
      }
      const r = {};
      for (const k in q) { const v = k in free ? round(k, q[k]) : q[k]; if (v > 0) r[k] = v; }
      return { name, q: r, macros: apports(F, r), target, note: opts.note || '' };
    }

    // ---- Répartition des déjeuners et dîners sur la semaine -----------------------------------------
    const slots = [
      { day: 3, kind: 'repas', meal: 'Déjeuner', w: 4 }, { day: 3, kind: 'repas', meal: 'Dîner', w: 4 },
      { day: 0, kind: 'midi', meal: am(0) ? 'Dîner' : 'Déjeuner', w: 1 }, { day: 0, kind: 'post', meal: am(0) ? 'Déjeuner après la séance' : 'Dîner après la séance', w: 1 },
      { day: 1, kind: 'midi', meal: am(1) ? 'Dîner' : 'Déjeuner', w: 1 }, { day: 1, kind: 'post', meal: am(1) ? 'Déjeuner après la séance' : 'Dîner après la séance', w: 1 },
      { day: 2, kind: 'midi', meal: am(2) ? 'Dîner' : 'Déjeuner', w: 1 }, { day: 2, kind: 'post', meal: am(2) ? 'Déjeuner après la séance' : 'Dîner après la séance', w: 1 }];
    let carbs = SLOW.filter(has);
    if (!carbs.length) carbs = ['pain_mie', 'galette'].filter(has);
    if (!carbs.length) warnings.push('Aucun féculent choisi : les repas principaux n’ont pas de glucides lents.');
    const meats = MEATS.filter(has);
    if (!meats.length && !has('oeuf')) warnings.push('Aucune viande, aucun poisson ni œuf choisi : les repas principaux manquent de protéines.');
    const useC = {}, useP = { poulet: has('poulet') ? 3 : 0 }; // le poulet sert déjà avant chaque séance
    const sameDay = (s, field) => slots.filter(o => o !== s && o.day === s.day).map(o => o[field]);
    const pen = (s, c) => (s.kind === 'post' && c === 'pdt' ? 3 : 0); // 75 g G en pommes de terre : trop de volume
    const best = (cands, use, s, field, order) => cands.slice().sort((a, b) =>
      (use[a] || 0) + pen(s, a) - (use[b] || 0) - pen(s, b) || (sameDay(s, field).includes(a) - sameDay(s, field).includes(b)) ||
      order.indexOf(a) - order.indexOf(b))[0] || null;
    for (const s of slots) {
      const okC = carbs.filter(c => !(c === 'nouilles' && s.kind === 'post'));
      s.carb = best(okC.length ? okC : carbs, useC, s, 'carb', SLOW);
      if (s.carb) useC[s.carb] = (useC[s.carb] || 0) + s.w;
      // Steak (très gras) : jours de séance avec des pâtes. Sardines : déjeuner de séance, ou dîner de séance avec des pâtes.
      const okP = meats.filter(m => m === 'steak' ? s.kind !== 'repas' && s.carb === 'pates'
        : m === 'sardines' ? s.carb !== 'nouilles' && (s.kind === 'midi' || (s.kind === 'post' && s.carb === 'pates')) : true);
      s.prot = best(okP, useP, s, 'prot', MEATS) || (has('oeuf') ? 'oeuf' : meats[0] || null);
      if (s.prot) useP[s.prot] = (useP[s.prot] || 0) + s.w;
    }
    const mainProts = MEATS.concat('oeuf').filter(has), mainCarbs = SLOW.concat('pain_mie', 'galette').filter(has);
    slots.forEach(s => {
      s.key = `${s.day === 3 ? 'Repos' : TRAINING[s.day]}|${s.kind === 'repas' ? s.meal : s.kind}`;
      s.auto = { prot: s.prot, carb: s.carb };
      const want = picks[s.key] || {};
      const prot = mainProts.includes(want.prot) ? want.prot : null, carb = mainCarbs.includes(want.carb) ? want.carb : null;
      s.picked = !!(prot || carb);
      if (prot) s.prot = prot;
      if (carb) s.carb = carb;
      // Viande grasse et nouilles (déjà grasses) : on change celui des deux qui n'a pas été choisi.
      if (s.picked && s.carb === 'nouilles' && FATTY.includes(s.prot)) {
        if (!carb) s.carb = carbs.find(c => c !== 'nouilles') || s.carb;
        else if (!prot) s.prot = ['poulet', 'thon'].find(has) || s.prot;
      }
    });
    slots.forEach((s, i) => {
      const lean = s.prot === 'poulet' || s.prot === 'thon';
      s.egg = has('oeuf') && lean && s.carb !== 'nouilles' && (s.kind === 'midi' || s.meal === 'Déjeuner' || s.carb === 'riz');
      const nouilles = s.carb === 'nouilles';
      s.fat = (nouilles || FATTY.includes(s.prot)) ? null : pickRot(['huile', 'beurre'], i);
      s.veg = nouilles ? (has('legumes') ? 'legumes' : pickRot(VEG, i)) : pickRot(VEG.filter(v => v !== 'legumes').concat(['legumes']), i);
      s.alt = carbs.filter(c => c !== s.carb && c !== 'nouilles').sort((a, b) => (useC[a] || 0) - (useC[b] || 0))[0]
        || pick(['pain_mie', 'galette']);
    });

    function ecarts(m) {
      const [P, L, G] = m.target, x = m.macros, out = [];
      if (x.P < P - 4) out.push(`${fmt(x.P)} g de protéines pour ${fmt(P)} g visés`);
      if (Math.abs(x.L - L) > 4) out.push(`${fmt(x.L)} g de lipides pour ${fmt(L)} g visés`);
      if (Math.abs(x.G - G) > 8) out.push(`${fmt(x.G)} g de glucides pour ${fmt(G)} g visés`);
      return out.map(t => `${m.name} : ${t}.`);
    }

    function mainMeal(s) {
      const nouilles = s.carb === 'nouilles';
      const fixed = {};
      if (s.veg) fixed[s.veg] = nouilles ? 150 : 100;
      if (nouilles) { fixed.sauce_huitre = 10; fixed.nouilles = PAQUET; }
      if (s.egg) fixed.oeuf = 50;
      const free = {};
      if (s.prot) free[s.prot] = 'P';
      if (s.carb && !nouilles) free[s.carb] = 'G';
      else if (nouilles && T[s.kind][2] >= 45 && s.alt) free[s.alt] = 'G'; // complément si la cible dépasse le paquet
      if (s.fat) free[s.fat] = 'L';
      const caps = s.carb in CAPS ? [[s.carb, CAPS[s.carb], s.alt]] : [];
      const notes = [];
      if (nouilles) notes.push('Bol de nouilles maison : 1 paquet de 60 g, bouillon à la sauce d’huître et aux épices, légumes' + (s.egg ? ', 1 œuf poché ou dur' : '') + '. Sans matière grasse ajoutée.');
      else if (s.prot === 'steak' && s.carb === 'pates') notes.push('Pâtes bolognaise express : steak émietté, sans matière grasse ajoutée.');
      else if (s.prot === 'sardines') notes.push('Sardines égouttées écrasées à la fourchette, sans matière grasse ajoutée.');
      else if (s.egg && s.carb === 'riz' && s.kind !== 'midi' && s.meal !== 'Déjeuner') notes.push('Riz sauté avec l’œuf brouillé dans la poêle.');
      else if (s.egg) notes.push('1 œuf dur, au plat ou brouillé, avec la viande ou le poisson.');
      if (s.fat === 'beurre') notes.push('Le beurre fond sur le féculent chaud.');
      if (s.kind === 'post') notes.push('40 à 60 minutes après la séance.');
      const m = prise(s.meal, T[s.kind], fixed, free, { caps, note: '' });
      if (s.picked && s.alt && s.alt !== s.carb && m.q[s.alt]) notes.push(`${F[s.alt].name} en complément, pour atteindre les glucides du repas.`);
      m.note = notes.join(' ');
      m.pick = { key: s.key, picked: s.picked, auto: s.auto, prot: s.prot, carb: s.carb, prots: mainProts, carbs: mainCarbs };
      m.alerts = s.picked ? ecarts(m) : [];
      return m;
    }

    // ---- Autres prises ------------------------------------------------------------------------------
    const pdEnt = i => {
      const fixed = { oeuf: has('oeuf') ? 100 : 0, jambon_poulet: has('jambon_poulet') ? 30 : 0, creatine_npl: scoop };
      const free = {};
      const g = pick(['pain_mie', 'galette', 'banane', 'dattes']); if (g) free[g] = 'G';
      const l = pickRot(['emmental', 'beurre'], i) || pick(['cacahuete']); if (l) free[l] = 'L';
      if (!fixed.oeuf && !fixed.jambon_poulet) { const p = pick(['poulet', 'thon']) || takeWhey(); if (p) free[p] = 'P'; }
      const t = [fixed.oeuf ? '2 œufs au plat ou brouillés' : '', g === 'pain_mie' ? 'tartines' : '', fixed.jambon_poulet ? '1 tranche de jambon de poulet' : '',
        l === 'beurre' ? 'beurre sur les tartines' : l === 'emmental' ? 'emmental' : ''].filter(Boolean).join(', ');
      return prise('Petit déjeuner', plusG(T.pd, scoopG), fixed, free, { note: (t ? t.charAt(0).toUpperCase() + t.slice(1) + '.' : '') + (scoop ? ' Créatine : 1er scoop de la journée.' : '') });
    };
    const matin = (i, soir) => {
      const free = {}, key = `${TRAINING[i]}|collation`, list = extra.concat(FRUITS.filter(has), ['papaye'].filter(has));
      const p = takeWhey() || pick(['oeuf', 'poulet', 'thon']); if (p) free[p] = 'P';
      const l = pick(['cacahuete']); if (l) free[l] = 'L';
      const auto = (extra.length ? list[i % list.length] : pickRot(FRUITS, i + (soir ? 1 : 0))) || pick(['papaye', 'pain_mie', 'galette', 'bonbons', 'jus']);
      const g = chosenFruit(key, list, auto); if (g) free[g] = 'G';
      return withFruit(prise(soir ? 'Avant le coucher' : 'Collation du matin', T.matin, {}, free, { note: p !== 'whey' ? '' : soir ? 'Shaker de whey à l’eau, fruit et beurre de cacahuète.' : 'Shaker de whey à l’eau, à prendre aussi en dessert du déjeuner si besoin.' }), key, list, auto, g);
    };
    const avant = (i, petitDej) => {
      const fixed = {};
      if (has('galette')) fixed.galette = 14; else if (has('pain_mie')) fixed.pain_mie = 25;
      if (has('miel')) fixed.miel = 15;
      const free = {}, key = `${TRAINING[i]}|avant`, list = FRUITS_AVANT.filter(has);
      const p = petitDej ? pick(['jambon_poulet', 'poulet', 'thon', 'oeuf']) || takeWhey() : pick(['poulet', 'thon', 'oeuf']); if (p) free[p] = 'P';
      if (petitDej) { fixed.creatine_npl = scoop; if (has('oeuf') && p !== 'oeuf') fixed.oeuf = 100; }
      const l = pick(['cacahuete', 'beurre']); if (l) free[l] = 'L';
      const auto = pickRot(FRUITS_SEANCE, i) || pick(['ananas', 'raisin', 'bonbons', 'pain_mie', 'jus']);
      const g = chosenFruit(key, list, auto); if (g && !(g in fixed)) free[g] = 'G';
      return withFruit(prise(petitDej ? 'Petit déjeuner avant la séance' : 'Collation avant la séance', petitDej ? plusG(T.avant, scoopG) : T.avant, fixed, free, { note: '1 h 30 à 2 h avant la séance.' + (petitDej && scoop ? ' Créatine : 1er scoop de la journée.' : '')
        + (petitDej ? ' Séance très tôt : prenez seulement une petite part des glucides 30 à 45 minutes avant, et le reste après.' : '') }), key, list, auto, g);
    };
    // Séance le matin : le sandwich de l'après-midi reprend la cible du petit déjeuner habituel (27 / 15 / 22).
    const collSeance = i => {
      const free = {}, fixed = {}, key = `${TRAINING[i]}|gouter`, list = extra.concat(FRUITS.filter(has), ['papaye'].filter(has));
      const p = pick(['poulet', 'thon', 'oeuf']) || takeWhey(); if (p) free[p] = 'P';
      const fruit = chosenFruit(key, list, null);
      const g = pick(['pain_mie', 'galette', 'banane', 'dattes']);
      if (fruit) { free[fruit] = 'G'; if (g === 'pain_mie') fixed.pain_mie = 25; else if (g === 'galette') fixed.galette = 14; } else if (g) free[g] = 'G'; // fruit choisi : 1 tranche de pain et le fruit
      const l = pickRot(['emmental', 'beurre'], i) || pick(['cacahuete']); if (l) free[l] = 'L';
      return withFruit(prise('Collation de l’après-midi', T.pd, fixed, free, { note: g === 'pain_mie' && p && p !== 'whey' ? (fruit ? 'Petit sandwich (1 tranche pliée) et fruit.' : 'Sandwich à préparer la veille.') : '' }), key, list, null, fruit);
    };
    const shaker = () => {
      const fixed = { creatine_npl: scoop, pompote: has('pompote') ? 90 : 0 };
      const free = {};
      const w = takeWhey(); if (w) free[w] = 'P';
      const g = pick(['bonbons', 'jus', 'dattes', 'miel', 'banane']); if (g) free[g] = 'G';
      const note = (fixed.creatine_npl ? 'Créatine : 2e scoop dans un verre d’eau, 15 minutes avant la séance' : 'Pendant la séance : les glucides rapides')
        + (fixed.pompote ? (scoop ? '. Pendant la séance : 1 Pom’Potes' : ', avec 1 Pom’Potes') : '') + '. Juste après : ' + (w ? 'whey à l’eau' : 'une source de protéines') + (g ? ' et ' + F[g].name.toLowerCase() : '') + '.';
      return prise('Boisson et shaker de la séance', plusG(T.shaker, -scoopG), fixed, free, { note });
    };
    const pdRepos = () => {
      const fixed = { oeuf: has('oeuf') ? 100 : 0, jambon_poulet: has('jambon_poulet') ? 30 : 0, pain_mie: has('pain_mie') ? 75 : 0 };
      const free = {};
      const g = pick(['mangue', 'banane', 'ananas', 'dattes', 'pompote']) || (!fixed.pain_mie ? pick(['galette']) : null); if (g) free[g] = 'G';
      if (!fixed.oeuf && !fixed.jambon_poulet) { const p = pick(['poulet', 'thon']) || takeWhey(); if (p) free[p] = 'P'; }
      return prise('Petit déjeuner', T.repas, fixed, free, { note: 'Œufs au plat ou brouillés, tartines' + (fixed.jambon_poulet ? ' et 1 tranche de jambon de poulet' : '') + '.' });
    };
    const collRepos = lunchProt => {
      const fixed = {};
      if (has('pain_mie')) fixed.pain_mie = 50; else if (has('galette')) fixed.galette = 14;
      if (has('pompote')) fixed.pompote = 90;
      const free = {};
      const p = pick(['poulet', 'thon', 'oeuf'].sort((a, b) => (a === lunchProt) - (b === lunchProt))); if (p) free[p] = 'P';
      const l = pick(['emmental', 'cacahuete', 'beurre']); if (l) free[l] = 'L';
      const key = 'Repos|gouter', list = extra.concat(['ananas', 'papaye', 'mandarine', 'mangue', 'letchi', 'banane', 'dattes'].filter(has));
      const auto = extra.length ? extra[3 % extra.length] : pick(['ananas', 'papaye', 'mandarine', 'banane', 'dattes', 'mangue', 'letchi', 'bonbons']);
      const g = chosenFruit(key, list, auto); if (g) free[g] = 'G';
      return withFruit(prise('Collation de l’après-midi', T.repas, fixed, free, { note: fixed.pain_mie ? 'Sandwich' + (p ? ' ' + F[p].name.toLowerCase() : '') + (l === 'emmental' ? ' et emmental' : '') + ', à préparer la veille.' : '' }), key, list, auto, g);
    };
    const dodo = () => {
      const free = {};
      const w = takeWhey(); if (w) free[w] = 'P';
      const l = pick(['cacahuete']); if (l) free[l] = 'L';
      return prise('Avant le coucher', T.dodo, {}, free, { note: 'Shaker de whey à l’eau et beurre de cacahuète à la cuillère.' });
    };

    const names = [...TRAINING, 'Repos'];
    const desc = d => d === 3 ? 'Les 4 jours sans séance de la semaine'
      : `Séance de ${d ? 'calisthénie' : 'CrossFit'} ${am(d) ? 'le matin' : 'l’après-midi'}`;
    const days = names.map((name, d) => {
      const own = slots.filter(s => s.day === d);
      wheyLeft = WHEY_MAX;
      // La whey va d'abord à la séance, puis au shaker du matin ou du coucher : ces prises sont calculées en premier.
      const sh = d < 3 ? shaker() : null, coll = d < 3 ? matin(d, am(d)) : dodo();
      const meals = d < 3 && am(d)
        ? [avant(d, true), sh, mainMeal(own[1]), collSeance(d), mainMeal(own[0]), coll]
        : d < 3
        ? [pdEnt(d), coll, mainMeal(own[0]), avant(d), sh, mainMeal(own[1])]
        : [pdRepos(), mainMeal(own[0]), collRepos(own[0].prot), mainMeal(own[1]), coll];
      const sansP = has('whey') && !wheyLeft ? meals.filter(m => m.macros.P < m.target[0] - 10).map(m => m.name) : [];
      const limite = sansP.length ? [`Whey limitée à ${WHEY_MAX} prises par jour : il manque des protéines (${sansP.join(', ')}). Ajoutez des œufs, du jambon, du poulet ou du thon.`] : [];
      const total = { P: 0, L: 0, G: 0, kcal: 0 };
      meals.forEach(m => NUT.forEach(n => total[n] += m.macros[n]));
      return { name, type: d < 3 ? 'training' : 'rest', desc: desc(d), meals, breakfasts: [], total, warnings: warnings.concat(limite, meals.flatMap(m => m.alerts || [])) };
    });

    const needs = {};
    days.forEach((day, d) => day.meals.forEach(m => Object.entries(m.q).forEach(([k, v]) => { needs[k] = (needs[k] || 0) + v * (d === 3 ? 4 : 1); })));
    const oublies = extra.filter(k => !needs[k]).map(k => F[k].name.toLowerCase());
    if (oublies.length) warnings.push(`Fruits cochés mais pas encore placés : ${oublies.join(', ')}. Choisissez-les dans une collation de Mes menus.`);
    const weekly = {};
    slots.forEach(s => { if (s.carb) weekly[s.carb] = (weekly[s.carb] || 0) + s.w; });
    return { days, needs, warnings, carbsPerWeek: weekly };
  }

  function fmt(v) { return Number(v.toFixed(1)).toLocaleString('fr-FR'); }
  function amount(F, k, v) {
    const f = F[k];
    if (f.unit) { const c = v / f.unit[0]; return fmt(Math.round(c * 2) / 2) + ' ' + (c <= 1 ? f.unit[1] : f.unit[2]); }
    return fmt(v) + (k === 'jus' ? ' ml' : ' g');
  }
  const up50 = x => Math.ceil(x / 50) * 50;
  const BUY = {
    poulet: v => `≈ ${up50(v * 1.6)} g crus ; peser après cuisson`, steak: v => `≈ ${up50(v * 1.6)} g crus`,
    riz: v => `≈ ${up50(v / 2.6)} g secs`, pates: v => `≈ ${up50(v / 2.3)} g sèches`, pdt: v => `≈ ${up50(v * 1.15)} g crues, épluchées et cuites à l’eau`,
    nouilles: v => `${Math.round(v / 60)} paquet(s) de 60 g`,
    mangue: v => `≈ ${Math.ceil(v / 230)} mangue(s)`, ananas: v => `≈ ${Math.ceil(v / 350)} ananas Victoria`,
    letchi: v => `≈ ${up50(v * 1.7)} g avec la peau`, papaye: v => `≈ ${up50(v * 1.5)} g entière`, mandarine: v => `≈ ${Math.ceil(v / 70)} mandarines`, thon: v => `≈ ${Math.ceil(v / 100)} petites boîtes égouttées`,
    sardines: v => `≈ ${Math.ceil(v / 90)} boîte(s)`, oeuf: v => `${Math.ceil(v / 50 / 12)} boîte(s) de 12`,
    whey: v => `≈ ${Math.round(v / 43)} doses de 43 g`, creatine_npl: v => `≈ ${fmt(v)} g de poudre, 2 scoops par jour de séance`,
    pomme: v => `≈ ${Math.ceil(v / 140)} pomme(s)`, poire: v => `≈ ${Math.ceil(v / 140)} poire(s)`, orange: v => `≈ ${Math.ceil(v / 150)} orange(s)`, kiwi: v => `≈ ${Math.ceil(v / 75)} kiwi(s)`,
    raisin: v => `≈ ${up50(v * 1.05)} g en grappe`, fraise: v => `≈ ${up50(v * 1.05)} g en barquette`, peche: v => `≈ ${Math.ceil(v / 120)} pêche(s)`, pasteque: v => `≈ ${up50(v * 1.8)} g avec la peau`,
    banane: v => `≈ ${Math.ceil(v / 110)} bananes`, legumes: () => 'Frais ou surgelés', jus: v => v <= 1000 ? '1 litre' : `${Math.ceil(v / 1000)} litres`
  };
  function shopping(engine, needs) {
    const F = engine.foods;
    const groups = engine.categories.map(c => ({ title: c, items: [] }));
    groups.push({ title: 'Épicerie', items: [] });
    Object.entries(needs).sort((a, b) => Object.keys(F).indexOf(a[0]) - Object.keys(F).indexOf(b[0])).forEach(([k, v]) => {
      const g = groups.find(x => x.title === F[k].cat) || groups[groups.length - 1];
      const state = { poulet: ' cuits', steak: ' cuits', riz: ' cuits', pates: ' cuites', pdt: ' cuites', thon: ' égouttés', sardines: ' égouttées' }[k] || '';
      g.items.push({ id: 'f-' + k, key: k, name: F[k].name, quantity: amount(F, k, v) + state, note: BUY[k] ? BUY[k](v) : '' });
    });
    return groups.filter(g => g.items.length);
  }
  function ingredients(engine, q) {
    const F = engine.foods;
    return Object.keys(F).filter(k => k in q).map(k => ({ key: k, name: F[k].name, amount: amount(F, k, q[k]), state: F[k].state || '' }));
  }
  window.Planner = { plan, shopping, ingredients };
})();
