# Pages /stats et /testeurs, et pays de connexion : comptés sans jamais garder l'adresse. Sans réseau. SORTIE=dossier : écrit les deux pages (données inventées).
import io, json, os, random, re, sys, tempfile, time
D = tempfile.mkdtemp(); os.environ['SIMVELO_DONNEES'] = D
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../serveur'))
json.dump({'admins': ['patrick@essai.fr']}, open(D + '/reglages.json', 'w'))
import comptes, droits, passenger_wsgi as W, pays, stats
from datetime import timedelta
ko = 0
def ok(n, v, d=''):
    global ko; ko += not v; print(('OK     ' if v else 'ÉCHEC  ') + n, '' if v else d)
def req(meth, chemin, corps=None, ip='90.84.1.1', brut=None):
    p, _, q = chemin.partition('?'); b = brut.encode() if brut is not None else json.dumps(corps).encode() if corps is not None else b''; R = {}
    r = b''.join(W.application({'REQUEST_METHOD': meth, 'PATH_INFO': p, 'QUERY_STRING': q, 'CONTENT_LENGTH': str(len(b)), 'wsgi.input': io.BytesIO(b), 'REMOTE_ADDR': ip}, lambda c, h, *a: R.update(c=int(c[:3]), h=dict(h))))
    return R['c'], r.decode(), R['h']
FR, MA, BE, FR6 = '90.84.1.1', '81.192.0.1', '193.190.1.1', '2a01:e0a::1'
ok('adresse -> pays', [pays.de_ip(x) for x in (FR, MA, BE, FR6, '127.0.0.1', '10.0.0.1', 'n\'importe quoi')] == ['FR', 'MA', 'BE', 'FR', '??', '??', '??'])
K = stats.cle(); page = lambda: req('GET', '/stats?cle=' + K)[1]
ok('page vide', 'Personne sur la route' in page() and 'Aucun pays connu' in page()); ok('mauvaise clé refusée', req('GET', '/stats?cle=é')[0] == 403 and req('GET', '/testeurs?cle=x')[0] == 403)
jour = lambda i=0: os.path.join(stats.DOSSIER, 'jour-%s.json' % (stats._maintenant().date() - timedelta(days=i)).isoformat())
json.dump({'ids': {'ancien': 'pc'}, 'sorties': ['z'], 'ouv': {'ancien': 'pc'}, 'minutes': 3, 'pic': 1, 'pic_heure': '10:00'}, open(jour(), 'w'))
for i, ip in enumerate((FR, FR6, MA)): req('POST', '/api/ouverture', {'id': 'appareil%d' % i, 'p': 'android', 'n': 1}, ip)
req('POST', '/api/presence', {'id': 'appareil0', 's': 'sortie0', 'p': 'pc'}, FR); req('POST', '/api/presence', {'id': 'appareil9', 's': 'sortie9', 'p': 'ios'}, BE)
j = json.load(open(jour())); ok('un pays par appareil', sorted(j['pays'].values()) == ['BE', 'FR', 'FR', 'MA'], j)
req('POST', '/api/presence', {'id': 'appareil9', 's': 'sortie9', 'p': 'ios'}, '127.0.0.1'); ok('pays connu gardé si l\'adresse suivante est inconnue', sorted(json.load(open(jour()))['pays'].values()) == ['BE', 'FR', 'FR', 'MA'])
ok('aucune adresse IP écrite', not [f for r, _, F in os.walk(stats.DOSSIER) for f in F for ip in (FR, MA, BE, FR6) if ip in open(os.path.join(r, f)).read()])
h = page(); trente = h.split('class=p30>')[1].split('class=p1>')[0]
ok('pays affichés, France 2 appareils dont 1 cycliste', re.search(r'France<small>1 cycliste</small></span>.{0,80}<b>2</b>', trente) and '3 pays, 4 appareils' in trente, trente[:600]); ok('appareil d\'avant signalé', '1 appareil venu avant le début' in trente)
ok('drapeaux en images', '.fl-MA{background-image' in h and '.fl-JP{' not in h); ok('Belgique en direct', 'Belgique 1</span>' in h)
os.rename(jour(), jour(40)); stats.nettoyer(); j = json.load(open(jour(40))); ok('après 35 jours : totaux seulement', j.get('pays_total') == {'FR': 2, 'MA': 1, 'BE': 1} and not {'pays', 'ids', 'ouv'} & set(j), j)
r = req('POST', '/stats?cle=' + K, brut='actif=1&email=a%40b.fr&minutes=20'); ok('alertes enregistrées', r[0] == 303 and stats.reglages_alerte()['minutes'] == 20 and 'enregistrés' in req('GET', '/' + r[2]['Location'])[1])
# codes testeurs
T = lambda b: req('POST', '/testeurs?cle=' + K, brut=b)[0]; tp = lambda: req('GET', '/testeurs?cle=' + K)[1]
ok('aucun code', 'Aucun code pour le moment' in tp())
T('action=creer&nom=Jean+%3Cb%3E&imports=20&jours=90'); T('action=creer&nom=Zoe&imports=0&jours=0&personnes=3'); h = tp()
ok('codes créés, nom échappé, sans limite', 'Jean &lt;b&gt;' in h and '<b>Jean <b>' not in h and '0 sur 20' in h and '0, sans limite' in h and 'Sans limite de durée' in h and 'Encore 89 jours' in h and '0 personne sur 3' in h)
c = droits.db(); k = {r['nom']: r['code'] for r in c.execute('SELECT * FROM codes_testeur')}
c.execute("INSERT INTO comptes (id,email,credits,cree) VALUES (7,'zoe@essai.fr',0,?)", (time.time(),)); droits.activer_code({'id': 7, 'credits': 0, 'email': 'zoe@essai.fr'}, k['Zoe'])
T('action=annuler&code=' + k['Jean <b>']); h = tp(); ok('activé, annulé, rétablir', '>activé<' in h and '>annulé<' in h and 'value=retablir' in h and 'zoe@essai.fr' in h)
T('action=retablir&code=' + k['Jean <b>']); ok('rétabli', '>annulé<' not in tp())
if os.environ.get('SORTIE'):
    random.seed(4); t = time.time(); G = [('FR', 60), ('BE', 14), ('CH', 9), ('MA', 7), ('ES', 5), ('IT', 5), ('DE', 4), ('CA', 3), ('US', 3), ('GB', 2), ('LU', 1), ('??', 1)]
    os.path.exists(jour(40)) and os.remove(jour(40)); gens = [('a%d' % i, random.choices([g for g, _ in G], [n for _, n in G])[0], random.choice(['android', 'android', 'pc', 'pc', 'ios', 'mac', 'tv'])) for i in range(150)]
    for i in range(30):
        v = random.sample(gens, max(3, int((34 - i) * random.uniform(.6, 1.25)))); r = random.sample(v, len(v) * 2 // 5)
        json.dump({'ids': {a: 'pc' if p == 'mac' else p for a, _, p in r}, 'sorties': list(range(len(r) + i % 3)), 'minutes': len(r) * 47, 'pic': max(1, len(r) // 3), 'pic_heure': '18:%02d' % (10 + i), 'ouv': {a: p for a, _, p in v}, 'nouveaux': len(v) // 5, **({'pays': {a: g for a, g, _ in v}} if i < 26 else {})}, open(jour(i), 'w'))
    json.dump({'depuis': jour(29)[-15:-5], 'total': {'android': 61, 'pc': 48, 'ios': 22, 'mac': 12, 'tv': 7}}, open(stats.DOSSIER + '/ouvertures.json', 'w'))
    json.dump({'x%d' % i: {'t': t, 'm': t - 700 * i, 'p': p, 's': 's', 'c': g} for i, (g, p) in enumerate([('FR', 'pc'), ('FR', 'android'), ('BE', 'ios'), ('MA', 'android')])}, open(stats.DOSSIER + '/en-ligne.json', 'w'))
    for i in range(60): c.execute('INSERT INTO comptes (email,credits,cree,vu) VALUES (?,?,?,?)', ('cycliste%02d@exemple.fr' % i, i % 4, t - i * 86400, t - i * 40000))
    c.execute('DELETE FROM codes_testeur'); c.execute('DELETE FROM testeurs')
    for i, (n, m, im, jr, pe, ac, ut) in enumerate([('Camille Durand', 'camille@exemple.fr', 20, 74, 1, 1, 7), ('Club Vélo Exemple', None, 100, 60, 10, 1, 38), ('Sacha Martin', 'sacha@exemple.fr', 20, 90, 1, 1, 0), ('Noa Petit', None, 0, None, 1, 1, 12), ('Alex Bernard', 'alex@exemple.fr', 20, 41, 1, 1, 20), ('Lou Moreau', None, 20, -4, 1, 1, 3), ('Charlie Roux', 'charlie@exemple.fr', 20, 30, 1, 0, 0)]):
        co = (chr(65 + i) * 2 + 'K7PQ4MXW9T'); c.execute('INSERT INTO codes_testeur (code,nom,email,cree,expire,imports,personnes,actif) VALUES (?,?,?,?,?,?,?,?)', (co, n, m, t - i, t + jr * 86400 + 99 if jr else None, im, pe, ac))
        if ut: c.execute('INSERT INTO testeurs VALUES (?,?,?)', (10 + i, co, t)); c.execute('INSERT INTO autorisations VALUES (?,?,?,?,?,?,?,?,?)', ('z%d' % i, 10 + i, 'c', 'x', 50, ut, 'testeur', co, t))
    droits.etat = lambda: {'actif': True, 'depuis': '2026-12-22T11:07:00'}; T('action=demo-creer')
    for n, h in (('stats', page()), ('testeurs', tp())): open(os.path.join(os.environ['SORTIE'], n + '.html'), 'w', encoding='utf-8').write(h)
print('TOUT EST BON' if not ko else '%d ÉCHEC(S)' % ko); sys.exit(bool(ko))
