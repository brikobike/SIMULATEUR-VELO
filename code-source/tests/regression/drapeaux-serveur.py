# Drapeau rempli d'après le pays de connexion (serveur 1.24.0) : jamais par-dessus un choix, adresse IP jamais écrite. Sans réseau.
import io, json, os, sqlite3, sys, tempfile, time
D = tempfile.mkdtemp(); os.environ['SIMVELO_DONNEES'] = D
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../serveur'))
import cafe, comptes, passenger_wsgi as W
ko = 0
def ok(n, v, d=''):
    global ko; ko += not v; print(('OK     ' if v else 'ÉCHEC  ') + n, '' if v else d)
FR, BE, ES, INC = '90.84.1.1', '193.190.1.1', '80.58.0.1', '127.0.0.1'
MOI = {}
W._compte = lambda environ: MOI.get('c')
def req(meth, chemin, corps=None, ip=FR, qui=1):
    MOI['c'] = {'id': qui, 'email': 'x%d@essai.fr' % qui, 'credits': 0} if qui else None
    p, _, q = chemin.partition('?'); b = json.dumps(corps).encode() if corps is not None else b''; R = {}
    r = b''.join(W.application({'REQUEST_METHOD': meth, 'PATH_INFO': p, 'QUERY_STRING': q, 'CONTENT_LENGTH': str(len(b)), 'wsgi.input': io.BytesIO(b), 'REMOTE_ADDR': ip}, lambda c, h, *a: R.update(c=int(c[:3]))))
    return R['c'], json.loads(r or b'{}')
ok('/api/pays sans compte', [req('GET', '/api/pays', ip=i, qui=0) for i in (FR, BE, INC)] == [(200, {'pays': 'fr'}), (200, {'pays': 'be'}), (200, {'pays': ''})])
direct = lambda q=1, ip=FR: req('GET', '/api/cafe/direct', ip=ip, qui=q)[1]
vu = lambda d: (d.get('pays'), d.get('pays_auto'), d.get('drapeaux', {}).get(d['pseudo']))
ok('pseudo créé sans choix (ancienne appli) : pays de connexion', req('POST', '/api/cafe/pseudo', {'pseudo': 'Alice'})[0] == 200 and vu(direct()) == (None, 'fr', 'fr'), direct())
ok('voyage : le premier pays reste', vu(direct(ip=ES)) == (None, 'fr', 'fr'))
req('POST', '/api/cafe/pays', {'pays': 'be'}); ok('pays choisi : passe devant', vu(direct()) == ('be', 'fr', 'be'), direct())
req('POST', '/api/cafe/pays', {'pays': ''}); ok('« aucun » choisi : rien', vu(direct())[0] == '' and vu(direct())[2] == '', direct())
req('POST', '/api/cafe/pays', {'pays': 'auto'}, ip=BE); ok('retour à « Automatique » : pays cherché de nouveau', vu(direct()) == (None, 'be', 'be'), direct())
req('POST', '/api/cafe/pseudo', {'pseudo': 'Bob', 'pays': 'auto'}, ip=INC, qui=2); ok('connexion inconnue : pas de drapeau', vu(direct(2, INC)) == (None, None, ''), direct(2, INC))
req('POST', '/api/cafe/statut', {'appareil': 'a', 'plateforme': 'pc', 'parcours': 'x', 'km': 1, 'pays': 'es'}, qui=2); ok('choix envoyé pendant la sortie : gardé', vu(direct(2)) == ('es', None, 'es'), direct(2))
req('POST', '/api/cafe/pseudo', {'pseudo': 'Chloe', 'pays': ''}, qui=3); ok('« aucun » à la création : respecté', vu(direct(3)) == ('', None, ''), direct(3))
ok('pseudo changé : le drapeau reste', req('POST', '/api/cafe/pseudo', {'pseudo': 'Alice 2'})[0] == 200 and vu(direct()) == (None, 'be', 'be'), direct())
ok('appareil qui regarde seulement (léger) : accepté', req('GET', '/api/cafe/direct?leger=1')[0] == 200)
lu = b''.join(open(os.path.join(r, f), 'rb').read() for r, _, F in os.walk(D) for f in F)
ok('aucune adresse IP écrite', not [i for i in (FR, BE, ES) if i.encode() in lu])
ok('confidentialité', 'Drapeau à côté du nom' in b''.join(W.application({'REQUEST_METHOD': 'GET', 'PATH_INFO': '/confidentialite', 'QUERY_STRING': ''}, lambda *a: None)).decode())
print('TOUT EST BON' if not ko else '%d ÉCHEC(S)' % ko); sys.exit(bool(ko))
