"""Données d'affichage du profil Maxime (recomposition) : dist/data-maxime.json.

Sources : maxime/donnees/calculs-homme-v2.json, maxime/menus/MENUS-HOMME-RECOMPO.md,
maxime/courses/LISTE-COURSES-HOMME-RECOMPO.md. Même schéma que data.json (profil Elodie).
"""
from pathlib import Path
import json, re, html

root = Path(__file__).resolve().parents[2]
out = Path(__file__).parent / 'dist'
src = root / 'maxime'


def fmt(x):
    return f'{x:g}'.replace('.', ',')


labels = {'poulet': 'Filet de poulet', 'steak': 'Steak haché 20 % MG', 'thon': 'Thon au naturel',
          'sardines': 'Sardines à l’huile', 'riz': 'Riz blanc', 'pates': 'Pâtes classiques',
          'haricots': 'Haricots verts', 'tomate': 'Tomates', 'concombre': 'Concombre', 'banane': 'Banane',
          'cacahuete': 'Beurre de cacahuète', 'huile': 'Huile', 'whey': 'Whey NPL Anabolic',
          'jus': 'Jus de pomme sans sucres ajoutés', 'oeuf': 'Œufs entiers', 'galette': 'Galettes de riz',
          'pain_mie': 'Pain de mie complet', 'jambon_poulet': 'Jambon de poulet', 'emmental': 'Emmental',
          'miel': 'Miel', 'dattes': 'Dattes', 'pompote': 'Pom’Potes', 'bonbons': 'Bonbons Trolli', 'creatine_npl': 'NPL Anabolic Creatine',
          'nouilles': 'Nouilles instantanées', 'pdt': 'Pommes de terre', 'legumes': 'Légumes variés', 'sauce_huitre': 'Sauce d’huître'}
units = {'oeuf': (50, 'œuf', 'œufs', 'dur, au plat ou brouillé, sans matière grasse'),
         'galette': (7, 'galette', 'galettes', '7 g / pièce estimés'),
         'pain_mie': (25, 'tranche', 'tranches', '25 g / tranche à vérifier'),
         'pompote': (90, 'gourde', 'gourdes', 'gourde de 90 g')}
states = {'poulet': 'pesé cuit', 'steak': 'pesé cuit', 'riz': 'pesé cuit', 'pates': 'pesées cuites',
          'thon': 'égoutté', 'sardines': 'égouttées', 'haricots': 'égouttés', 'banane': 'sans peau',
          'whey': 'à l’eau', 'jambon_poulet': '1 tranche ≈ 30 g',
          'nouilles': 'bloc sec, sans les sachets', 'pdt': 'épluchées, cuites à l’eau', 'dattes': 'dénoyautées',
          'legumes': 'pour le bouillon', 'sauce_huitre': 'dans le bouillon', 'bonbons': 'juste après la séance',
          'creatine_npl': '1 dose dans 300 ml d’eau, avant et pendant'}


def ings(q):
    res = []
    for k, v in q.items():
        if k in units:
            w, one, many, state = units[k]
            c = v / w
            amount = f'{fmt(round(c, 1))} {one if c <= 1 else many}'
        else:
            amount = fmt(v) + (' ml' if k == 'jus' else ' g')
            state = states.get(k, '')
        res.append({'key': k, 'name': labels[k], 'amount': amount, 'state': state})
    return res


desc = {'CrossFit': 'Séance de CrossFit en fin de journée',
        'Calisthénie A': 'Séance de calisthénie en fin de journée',
        'Calisthénie B': 'Séance de calisthénie en fin de journée',
        'Repos': 'Les 4 jours sans séance de la semaine'}
calc = json.loads((src / 'donnees/calculs-homme-v2.json').read_text())
days = []
for name, day in calc.items():
    meals = [{'name': m['prise'], 'ingredients': ings(m['quantites_g_sauf_jus_ml']), 'q': m['quantites_g_sauf_jus_ml'],
              'macros': m['apports'], **({'note': m['note']} if m.get('note') else {})} for m in day['prises']]
    days.append({'name': name, 'type': 'training' if day['type'] == 'entrainement' else 'rest', 'desc': desc.get(name, ''),
                 'meals': meals, 'breakfasts': [], 'total': day['total']})

shopping = []
current = None
for line in (src / 'courses/LISTE-COURSES-HOMME-RECOMPO.md').read_text().splitlines():
    if line.startswith('## '):
        current = {'title': line[3:], 'items': []}
    if line.startswith('| ☐'):
        row = [x.strip().replace('**', '') for x in line.strip('|').split('|')]
        if not current['items']:
            shopping.append(current)
        current['items'].append({'id': 'm-item-' + str(sum(len(g['items']) for g in shopping)),
                                 'name': row[0].replace('☐', '').strip(), 'quantity': row[1], 'note': row[2], 'key': None})


def inline(t):
    t = html.escape(t)
    t = re.sub(r'\*\*(.*?)\*\*', r'<strong>\1</strong>', t)
    t = re.sub(r'\[([^\]]+)\]\((https?[^)]+)\)', r'<a href="\2" target="_blank" rel="noopener">\1 ↗</a>', t)
    return re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', t)


def render(s):
    result, table = [], False
    for l in s.strip().splitlines():
        l = l.strip()
        if not l or l.startswith('<!--'):
            continue
        if l.startswith('|'):
            cells = [x.strip() for x in l.strip('|').split('|')]
            if all(re.fullmatch('[-: ]+', c) for c in cells):
                continue
            if not table:
                result.append('<div class="table-scroll" tabindex="0" role="region" aria-label="Tableau, défilement horizontal possible"><table>')
                table, tag = True, 'th'
            else:
                tag = 'td'
            result.append('<tr>' + ''.join(f'<{tag}>{inline(c)}</{tag}>' for c in cells) + '</tr>')
            continue
        if table:
            result.append('</table></div>')
            table = False
        if l.startswith('#'):
            result.append('<h4>' + inline(l.lstrip('# ')) + '</h4>')
        elif l.startswith('- '):
            result.append('<p class="bullet">' + inline(l[2:]) + '</p>')
        else:
            result.append('<p>' + inline(l) + '</p>')
    if table:
        result.append('</table></div>')
    return ''.join(result)


md = (src / 'menus/MENUS-HOMME-RECOMPO.md').read_text()
sections = {c.split('\n')[0][3:]: c.split('\n', 1)[1] for c in re.split(r'(?=^## )', md, flags=re.M) if c.startswith('## ')}
prep = sections['Repas rapides : comment les préparer']
batch, _, rest = prep.partition('| Repas |')
recipes, _, volume = ('| Repas |' + rest).partition('**Pour manger moins de volume**')
steps = [{'title': 'Préparation de la semaine (environ 40 minutes)', 'html': render(batch)},
         {'title': 'Les repas express', 'html': render(recipes)},
         {'title': 'Pour manger moins de volume', 'html': render('**Pour manger moins de volume**' + volume)},
         {'title': 'Échanges possibles à protéines égales', 'html': render(sections['Échanges possibles à protéines égales'])}]
info = [{'title': t, 'html': render(sections[t])} for t in ('Repas manqué ou décalé', 'Cibles et hypothèses', 'Pesées', 'Sources et références')]
info.insert(0, {'title': 'Séance le matin ou l’après-midi', 'html': render('''
Le choix se fait pour chaque journée de séance. Les cibles de la journée restent les mêmes : seul l’ordre des prises change, pour garder les glucides autour de la séance (P / L / G en grammes).

| Séance le matin | Cible | Séance l’après-midi | Cible |
| --- | --- | --- | --- |
| Petit déjeuner avant la séance, créatine comprise | 27 / 10 / 61 | Petit déjeuner, créatine comprise | 27 / 15 / 38 |
| Boisson et shaker de la séance | 27 / 1 / 51 | Collation du matin | 27 / 15 / 22 |
| Déjeuner après la séance | 27 / 10 / 75 | Déjeuner | 27 / 15 / 30 |
| Collation de l’après-midi | 27 / 15 / 22 | Collation avant la séance | 27 / 10 / 45 |
| Dîner | 27 / 15 / 30 | Boisson et shaker de la séance | 27 / 1 / 51 |
| Avant le coucher | 27 / 15 / 22 | Dîner après la séance | 27 / 10 / 75 |
''')})
# Catalogue pour le planificateur du site (dist/planner.js) : l'utilisateur choisit ses aliments dans « Mes courses »,
# les menus sont recalculés dans le navigateur avec ces valeurs pour 100 g (ml pour le jus).
ref = json.loads((src / 'donnees/references-homme-v2.json').read_text())
labels['beurre'] = 'Beurre demi-sel (Guérande)'
labels['mangue'] = 'Mangue'
states['mangue'] = 'sans peau ni noyau · de nov. à févr.'
labels['ananas'] = 'Ananas Victoria'
states['ananas'] = 'sans peau ni cœur · toute l’année'
labels['letchi'] = 'Letchis'
states['letchi'] = 'sans peau ni noyau · de mi-nov. à janv.'
labels['papaye'] = 'Papaye'
states['papaye'] = 'sans peau ni pépins · toute l’année, petites parts'
labels['mandarine'] = 'Mandarine'
states['mandarine'] = 'sans peau · de mai à sept.'
labels['nouilles'] = 'Nouilles instantanées Wai Wai'
units['nouilles'] = (60, 'paquet', 'paquets', 'bloc sec, 1 paquet de 60 g')

states['beurre'] = 'Paysan Breton, pesé'
AUTRES = ['pomme', 'poire', 'orange', 'kiwi', 'raisin', 'fraise', 'peche', 'pasteque']  # proposés, non cochés au départ
labels.update({'pomme': 'Pomme', 'poire': 'Poire', 'orange': 'Orange', 'kiwi': 'Kiwi', 'raisin': 'Raisin', 'fraise': 'Fraises', 'peche': 'Pêche', 'pasteque': 'Pastèque'})
states.update({'pomme': 'avec la peau, sans trognon', 'poire': 'avec la peau, sans trognon', 'orange': 'sans peau', 'kiwi': 'sans peau', 'raisin': 'sans la grappe', 'fraise': 'équeutées', 'peche': 'sans peau ni noyau', 'pasteque': 'sans peau ni pépins'})
units['creatine_npl'] = (22.5, 'scoop', 'scoops', '22,5 g le scoop, dans un verre d’eau')
FR = ['mangue', 'ananas', 'letchi', 'papaye', 'mandarine']
cats = [('Protéines', ['oeuf', 'poulet', 'thon', 'sardines', 'steak', 'jambon_poulet', 'emmental', 'whey']),
        ('Glucides lents', ['riz', 'pates', 'nouilles', 'pdt', 'pain_mie', 'galette']),
        ('Glucides rapides', ['banane', 'dattes', 'pompote', 'bonbons', 'miel', 'jus', 'creatine_npl']),
        ('Fruits de La Réunion', ['mangue', 'ananas', 'letchi', 'papaye', 'mandarine']),
        ('Autres fruits', AUTRES),
        ('Légumes', ['haricots', 'tomate', 'concombre', 'legumes']),
        ('Matières grasses', ['cacahuete', 'huile', 'beurre'])]
foods = {}
for cat, keys in cats:
    for k in keys:
        r = ref[k]
        foods[k] = {'name': labels[k], 'cat': cat, 'P': r['P'], 'L': r['L'], 'G': r['G'], 'kcal': r['kcal'],
                    'state': units[k][3] if k in units else states.get(k, ''),
                    **({'unit': list(units[k][:3])} if k in units else {}), **({'nouveau': True} if k in FR else {}),
                    **({'off': True} if k in AUTRES else {})}
foods['sauce_huitre'] = {'name': labels['sauce_huitre'], 'cat': 'auto', 'P': ref['sauce_huitre']['P'], 'L': ref['sauce_huitre']['L'],
                         'G': ref['sauce_huitre']['G'], 'kcal': ref['sauce_huitre']['kcal'], 'state': states['sauce_huitre']}
engine = {'foods': foods, 'categories': [c for c, _ in cats],
          'targets': {'pd': [27, 15, 22], 'matin': [27, 15, 22], 'midi': [27, 15, 30], 'avant': [27, 10, 45],
                      'shaker': [27, 1, 67], 'post': [27, 10, 75], 'repas': [31, 11, 48], 'dodo': [31, 16, 7]}}
(out / 'data-maxime.json').write_text(json.dumps({'edition': '2026-12-01-homme-v2', 'days': days, 'shopping': shopping,
                                                  'steps': steps, 'info': info, 'engine': engine}, ensure_ascii=False))
print(len(days), 'journées,', sum(len(d['meals']) for d in days), 'repas,',
      sum(len(g['items']) for g in shopping), 'courses,', len(steps), 'étapes')
