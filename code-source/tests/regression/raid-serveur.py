# Courses longue distance, côté serveur (raid.py) : ouverture au départ, tronçons prêtés, place qui ne recule jamais, traces du jour.
import gzip, io, json, os, struct, sys, tempfile, time
D = tempfile.mkdtemp(); os.environ['SIMVELO_DONNEES'] = D
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../serveur'))
json.dump({'admins': ['patrick@essai.fr']}, open(D + '/reglages.json', 'w'))
import comptes, passenger_wsgi as W, raid
ko = 0
def ok(n, v, d=''):
    global ko; ko += not v; print(('OK     ' if v else 'ÉCHEC  ') + n, '' if v else d)
t = time.time()
for i, m in enumerate(['patrick', 'anne', 'bob', 'carl'], 1):
    comptes.db().execute('INSERT INTO comptes (id,email,credits,cree) VALUES (?,?,0,?)', (i, m + '@essai.fr', t)); comptes.db().execute('INSERT INTO jetons VALUES (?,?,?,?)', (comptes._h('J' + m), i, t, t))
def req(meth, chemin, qui=None, corps=None):
    p, _, q = chemin.partition('?'); b = corps if isinstance(corps, bytes) else json.dumps(corps).encode() if corps is not None else b''; R = {}
    env = {'REQUEST_METHOD': meth, 'PATH_INFO': '/api/raids' + p, 'QUERY_STRING': q, 'CONTENT_LENGTH': str(len(b)), 'wsgi.input': io.BytesIO(b), 'REMOTE_ADDR': '1.1.1.1'}
    if qui: env['HTTP_AUTHORIZATION'] = 'Bearer J' + qui
    r = b''.join(W.application(env, lambda c, h, *a: R.update(c=int(c[:3]))))
    try: return R['c'], json.loads(r)
    except ValueError: return R['c'], r
def trace(debut, sec, v=10.0, ht=1, d0=0.0):
    b = struct.pack('<4sId', b'BRT1', sec, debut * 1000)
    for i in range(sec): b += struct.pack('<IiiHIHHBB', i * 1000, 430000000 + i * 900, 50000000, 6000 + i, round((d0 + i * v) * 10), round(v * 100), 200 | ht << 15, 80, 140)
    return gzip.compress(b)
T = [{'n': 1, 'm0': 0, 'm': 6000, 'dplus': 100}, {'n': 2, 'm0': 5000, 'm': 6000, 'dplus': 50}, {'n': 3, 'm0': 10000, 'm': 2000}]
C = {'titre': 'Essai', 'parcours': 'Grand tour', 'depart': t + 3600, 'fin': t + 90 * 86400, 'troncons': T}
ok('création réservée à l\'organisateur', req('POST', '', 'anne', C)[0] == 403)
ok('tronçon manquant refusé', req('POST', '', 'patrick', {**C, 'troncons': [T[0], {**T[2], 'n': 2}]})[0] == 400)
ok('tronçons qui ne se suivent pas refusés', req('POST', '', 'patrick', {**C, 'troncons': [T[0], {**T[1], 'm0': 90000}]})[0] == 400)
c, j = req('POST', '', 'patrick', C); R = '/' + j['id']
ok('en préparation : invisible des autres', not req('GET', '', 'anne')[1]['raids'] and req('GET', '', 'patrick')[1]['raids'][0]['phase'] == 'preparation')
ok('pas publiée sans ses tronçons', req('POST', R + '/ouvrir', 'patrick')[1].get('manque') == [1, 2, 3])
for n in (1, 2, 3):
    req('PUT', R + '/pack/%d' % n, 'patrick', b'SIMVELO3' + bytes([n]) * 500)
    P = [[43 + n / 10, 5, 0], [43.05 + n / 10, 5, T[n - 1]['m']]]; assert req('POST', R + '/trace/%d' % n, 'patrick', {'grosse': P, 'fine': P})[0] == 200
ok('publiée', req('POST', R + '/ouvrir', 'patrick')[0] == 200 and req('GET', '')[1]['raids'][0]['phase'] == 'prevue')
for q in ('anne', 'bob'): req('POST', R + '/inscription', q, {'pseudo': q.title(), 'pays': 'FR'})
ok('avant le départ : parcours fermé', req('GET', R + '/pack/1', 'anne')[0] == 403 and req('POST', R + '/direct', 'anne', {'n': 1, 's': 50})[0] == 409)
raid.db().execute('UPDATE raids SET depart = ?', (t - 7200,))
ok('après le départ : tronçon 1 et 2 seulement, inscrits seulement', [req('GET', R + '/pack/%d' % n, q)[0] for n, q in ((1, 'anne'), (2, 'anne'), (3, 'anne'), (1, 'carl'))] == [200, 200, 403, 403])
ok('non connecté : pas de tronçon', req('GET', R + '/pack/1')[0] == 401)
r = req('POST', R + '/direct', 'anne', {'n': 1, 's': 900, 'v': 9})[1]; ok('la balise avance', r['m'] == 900 and r['place'] == 1 and r['sur'] == 2, r)
r = req('POST', R + '/direct', 'anne', {'n': 1, 's': 5900, 'v': 9})[1]; ok('jamais plus vite que possible', r['m'] < 1200, r)
r = req('POST', R + '/direct', 'anne', {'n': 1, 's': 10})[1]; ok('jamais en arrière', r['m'] >= 900, r)
ok('en selle sur la carte', [x['selle'] for x in req('GET', R + '/carte', 'bob')[1]['coureurs']] == [1, 0])
m0 = req('GET', R + '/moi', 'anne')[1]['fait']
c, r = req('PUT', R + '/sortie?rid=111&n=1&s=5800', 'anne', trace(t - 7000, 500)); ok('trace du jour : rattrape les kilomètres faits sans réseau', c == 200 and r['m'] == 5800, (c, r))
M = req('GET', R + '/moi', 'anne')[1]; ok('on repart exactement là', (M['n'], M['s']) == (1, 5800) and len(M['sorties']) == 1 and M['sorties'][0]['sec'] == 499, M)
ok('plus « en selle » après la sortie', [x['selle'] for x in req('GET', R + '/carte')[1]['coureurs']] == [0, 0])
ok('sortie sans home-trainer refusée', req('PUT', R + '/sortie?rid=112&n=2&s=3000', 'anne', trace(t - 6000, 500, ht=0))[0] == 400)
ok('sortie d\'avant le départ refusée', req('PUT', R + '/sortie?rid=113&n=2&s=3000', 'anne', trace(t - 90000, 500))[0] == 409)
ok('fichier abîmé refusé', req('PUT', R + '/sortie?rid=114&n=2&s=3000', 'anne', trace(t - 6000, 500)[:-900])[0] == 400)
c, r = req('PUT', R + '/sortie?rid=115&n=2&s=4900', 'anne', trace(t - 6000, 420)); ok('sortie suivante, sur le tronçon 2', c == 200 and r['m'] == 9900, r)
req('PUT', R + '/sortie?rid=115&n=2&s=100', 'anne', trace(t - 6000, 100)); ok('copie plus courte : la plus complète reste', req('GET', R + '/moi', 'anne')[1]['sorties'][1]['points'] == 420)
c, b = req('GET', R + '/sortie/115', 'anne'); ok('je relis ma trace, personne d\'autre', c == 200 and len(gzip.decompress(b)) == 16 + 420 * 24 and req('GET', R + '/sortie/115', 'bob')[0] == 404)
ok('tronçon 3 ouvert maintenant', req('GET', R + '/pack/3', 'anne')[0] == 200)
c, r = req('PUT', R + '/sortie?rid=116&n=3&s=1000000', 'anne', trace(t - 4000, 215)); ok('arrivée', c == 200 and r['arrivee'] and r['m'] == 12000, r)
c, r = req('PUT', R + '/sortie?rid=1&n=1&s=1000', 'bob', trace(t - 4000, 101)); K = req('GET', R + '/carte', 'bob')[1]; ok('classement', [x['nom'] for x in K['coureurs']] == ['Anne', 'Bob'] and K['moi'] == 2 and K['coureurs'][0]['sorties'] == 3 and len(K['tr']) == 3)
ok('carte légère : sans tracé', 'tr' not in req('GET', R + '/carte?leger=1')[1])
ok('film de la course', [x[0] for x in req('GET', R + '/journal')[1]['j']] == [1, 1, 1, 2])
ok('aucune adresse e-mail publique', 'essai.fr' not in json.dumps(req('GET', R + '/carte')[1]))
ok('pas supprimable tant qu\'elle est ouverte', req('POST', R + '/supprimer', 'patrick')[0] == 409)
raid.effacer_compte(3); ok('compte supprimé : plus rien de lui', len(req('GET', R + '/carte')[1]['coureurs']) == 1 and not [f for f in os.listdir(D + R.replace('/', '/raids/') + '/sorties') if f.startswith('3-')])
raid.db().execute('UPDATE raids SET fin = ?', (t - 8 * 86400,)); raid.entretien(); ok('après la fin : tronçons effacés, traces gardées', not os.path.exists(D + '/raids' + R + '/packs') and req('GET', R + '/sortie/115', 'anne')[0] == 200)
sys.exit(1 if ko else 0)
