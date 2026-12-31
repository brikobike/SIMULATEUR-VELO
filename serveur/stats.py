# Mesure de fréquentation anonyme : combien de cyclistes roulent en ce moment, et par jour.
#   POST /api/presence   corps JSON {"id": identifiant aléatoire de l'appli, "s": identifiant de la sortie,
#                                    "p": "android"|"ios"|"pc"|"tv"|"autre", "v": version, "fin": 1 si la sortie s'arrête}
#   POST /api/ouverture  corps JSON {"id": même identifiant, "p": "android"|"ios"|"pc"|"mac"|"tv"|"autre", "n": 1 la première fois sur cet appareil}
#   GET  /stats?cle=…    page réservée à Patrick (la clé est dans ~/simvelo-serveur/lien-statistiques.txt)
# Rien d'autre n'est gardé : ni adresse IP, ni position, ni nom. Les identifiants sont brouillés (empreinte)
# et effacés au bout de 35 jours ; seuls les totaux par jour restent.
import fcntl, hashlib, html, json, os, re, secrets, time
from datetime import datetime, timedelta
import commun as C

DOSSIER = os.path.join(C.DONNEES, 'stats')
EN_LIGNE = 150                 # secondes sans signal avant de compter quelqu'un comme parti
GARDER_IDS_JOURS = 35
ID_RE = re.compile(r'^[0-9a-z]{6,32}$')
PLATEFORMES = ('android', 'ios', 'pc', 'tv', 'autre')
PLATEFORMES_OUV = PLATEFORMES + ('mac',)      # sorties : un Mac reste compté en « pc »
NOMS = {'android': 'Android', 'ios': 'iPhone / iPad', 'pc': 'PC', 'mac': 'Mac', 'tv': 'TV', 'autre': 'autre'}

try:
    from zoneinfo import ZoneInfo
    TZ = ZoneInfo('Europe/Paris')
except Exception:
    TZ = None


def _maintenant():
    return datetime.now(TZ) if TZ else datetime.now()


def _empreinte(x):
    return hashlib.sha256(('simvelo-stats|' + x).encode()).hexdigest()[:16]


def cle():
    """Clé de la page de statistiques, créée au premier usage."""
    os.makedirs(DOSSIER, exist_ok=True)
    p = os.path.join(DOSSIER, 'cle.txt')
    try:
        k = open(p, encoding='utf-8').read().strip()
        if k:
            return k
    except OSError:
        pass
    k = secrets.token_urlsafe(18)
    with open(p, 'w', encoding='utf-8') as f:
        f.write(k)
    adr = C.reglages().get('adresse_serveur') or 'https://convertir.briko-bike.com'
    with open(os.path.join(C.DONNEES, 'lien-statistiques.txt'), 'w', encoding='utf-8') as f:
        f.write(f'{adr.rstrip("/")}/stats?cle={k}\n')
    return k


def _lire(f):
    f.seek(0)
    try:
        return json.loads(f.read() or '{}')
    except ValueError:
        return {}


def _ecrire(f, obj):
    f.seek(0)
    f.truncate()
    f.write(json.dumps(obj, separators=(',', ':')))


def presence(corps):
    ident = str(corps.get('id') or '')
    sortie = str(corps.get('s') or '')
    if not ID_RE.match(ident) or not ID_RE.match(sortie):
        return '400 Bad Request', {'erreur': 'identifiant invalide'}
    plat = corps.get('p') if corps.get('p') in PLATEFORMES else 'autre'
    os.makedirs(DOSSIER, exist_ok=True)
    cle()
    t = time.time()
    nouvelle = False
    hid, hs = _empreinte(ident), _empreinte(sortie)
    jour = _maintenant().strftime('%Y-%m-%d')
    with open(os.path.join(DOSSIER, 'verrou'), 'a') as v:
        fcntl.flock(v, fcntl.LOCK_EX)
        with open(os.path.join(DOSSIER, 'en-ligne.json'), 'a+', encoding='utf-8') as f:
            el = {k: x for k, x in _lire(f).items() if t - x['t'] < EN_LIGNE}
            if corps.get('fin'):
                el.pop(hid, None)
            else:
                ancien = el.get(hid)
                el[hid] = {'t': t, 'p': plat, 'm': (ancien or {}).get('m', t) if (ancien or {}).get('s') == hs else t, 's': hs}
            _ecrire(f, el)
        n = len(el)
        if not corps.get('fin'):
            with open(os.path.join(DOSSIER, f'jour-{jour}.json'), 'a+', encoding='utf-8') as f:
                j = _lire(f)
                j.setdefault('ids', {})[hid] = plat
                ss = j.setdefault('sorties', [])
                nouvelle = hs not in ss
                if nouvelle:
                    ss.append(hs)
                j['minutes'] = j.get('minutes', 0) + 1
                if n > j.get('pic', 0):
                    j['pic'], j['pic_heure'] = n, _maintenant().strftime('%H:%M')
                _ecrire(f, j)
        a_envoyer = _alerte_a_envoyer(t, n, plat if nouvelle else None)
    if a_envoyer:
        _envoyer_alerte(*a_envoyer)
    return '200 OK', {'ok': True}


def ouverture(corps):
    """1.13.7 : un appareil a ouvert l'appli, sans forcément rouler. Même fichier du jour que les sorties (« ouv »).
    Total depuis le début dans ouvertures.json : l'appli dit si c'est la première fois (« n »), aucun identifiant n'est gardé plus longtemps."""
    ident = str(corps.get('id') or '')
    if not ID_RE.match(ident):
        return '400 Bad Request', {'erreur': 'identifiant invalide'}
    plat = corps.get('p') if corps.get('p') in PLATEFORMES_OUV else 'autre'
    os.makedirs(DOSSIER, exist_ok=True)
    cle()
    hid = _empreinte(ident)
    jour = _maintenant().strftime('%Y-%m-%d')
    with open(os.path.join(DOSSIER, 'verrou'), 'a') as v:
        fcntl.flock(v, fcntl.LOCK_EX)
        with open(os.path.join(DOSSIER, f'jour-{jour}.json'), 'a+', encoding='utf-8') as f:
            j = _lire(f)
            j.setdefault('ids', {}); j.setdefault('sorties', [])
            ouv = j.setdefault('ouv', {})
            deja = hid in ouv
            ouv[hid] = plat
            nouveau = bool(corps.get('n')) and not deja
            if nouveau:
                j['nouveaux'] = j.get('nouveaux', 0) + 1
            _ecrire(f, j)
        with open(os.path.join(DOSSIER, 'ouvertures.json'), 'a+', encoding='utf-8') as f:
            o = _lire(f)
            if nouveau or not o:
                o.setdefault('depuis', jour)
                tot = o.setdefault('total', {})
                if nouveau:
                    tot[plat] = tot.get(plat, 0) + 1
                _ecrire(f, o)
    return '200 OK', {'ok': True}


def _compte_par(d):
    n = {}
    for x in d.values():
        n[x] = n.get(x, 0) + 1
    return n


# ------------------------------------------------------------------ alertes « quelqu'un roule »
ALERTE_DEFAUT = {'actif': False, 'email': '', 'ntfy': '', 'minutes': 30, 'connexions': True}


def reglages_alerte():
    r = dict(ALERTE_DEFAUT)
    try:
        r.update(json.load(open(os.path.join(DOSSIER, 'alerte-reglages.json'), encoding='utf-8')))
    except (OSError, ValueError):
        pass
    return r


def _alerte_a_envoyer(t, n, plat_nouvelle):
    """Appelé sous verrou. Regroupe les nouvelles sorties : au plus une alerte toutes les « minutes »."""
    R = reglages_alerte()
    if not R['actif'] or not (R['email'] or R['ntfy']):
        return None
    p = os.path.join(DOSSIER, 'alerte-etat.json')
    try:
        e = json.load(open(p, encoding='utf-8'))
    except (OSError, ValueError):
        e = {}
    att = e.setdefault('attente', {})
    if plat_nouvelle:
        att[plat_nouvelle] = att.get(plat_nouvelle, 0) + 1
    res = None
    if att and t - e.get('dernier', 0) >= max(1, float(R['minutes'])) * 60:
        res = (R, dict(att), n, e.get('dernier', 0))
        e['attente'], e['dernier'] = {}, t
    with open(p, 'w', encoding='utf-8') as f:
        json.dump(e, f)
    return res


def _envoyer_alerte(R, att, n, dernier):
    total = sum(att.values())
    detail = ', '.join(f'{v} sur {k}' for k, v in sorted(att.items(), key=lambda kv: -kv[1]))
    titre = (f'{total} nouvelle sortie' if total == 1 else f'{total} nouvelles sorties') + ' sur le Simulateur vélo'
    texte = (f'{titre} ({detail}).\n{n} cycliste(s) roule(nt) en ce moment.\n'
             + (f'(regroupées depuis {datetime.fromtimestamp(dernier, TZ).strftime("%d/%m %H:%M")})\n' if dernier else ''))
    adr = (C.reglages().get('adresse_serveur') or '').rstrip('/')
    lien = f'{adr}/stats?cle={cle()}'
    if R.get('email'):
        try:
            import courriel
            courriel.envoyer(R['email'], titre, texte + '\nStatistiques : ' + lien + '\n\nPour couper ces alertes : même page, en bas.\n')
        except Exception:
            pass
    if R.get('ntfy'):
        try:
            import requests
            requests.post('https://ntfy.sh/' + R['ntfy'], data=texte.encode('utf-8'), timeout=8,
                          headers={'Title': titre.encode('utf-8'), 'Tags': 'bicyclist', 'Click': lien})
        except Exception:
            pass


def alerte_connexion(email, ip=''):
    """Prévient Patrick (e-mail et/ou ntfy de la page Statistiques) à chaque demande de code de connexion.
    Envoyé à part (thread) : la personne reçoit son code sans attendre."""
    R = reglages_alerte()
    if not R.get('connexions', True) or not (R.get('email') or R.get('ntfy')):
        return
    def go():
        try:
            import comptes as K
            cpt = K.db().execute('SELECT credits FROM comptes WHERE email = ?', (email,)).fetchone()
            qui = f'compte existant ({cpt["credits"]} import(s))' if cpt else 'NOUVEAU compte'
        except Exception:
            qui = ''
        heure = datetime.fromtimestamp(time.time(), TZ).strftime('%d/%m %H:%M')
        titre = 'Demande de code de connexion'
        texte = f'{email} a demandé un code de connexion le {heure}. {qui}'.strip() + '\n'
        lien = f'{(C.reglages().get("adresse_serveur") or "").rstrip("/")}/stats?cle={cle()}'
        if R.get('email'):
            try:
                import courriel
                courriel.envoyer(R['email'], f'{titre} : {email}', texte + '\nComptes : ' + lien + '\n\nPour couper ces messages : même page, case « À chaque demande de code ».\n')
            except Exception:
                pass
        if R.get('ntfy'):
            try:
                import requests
                requests.post('https://ntfy.sh/' + R['ntfy'], data=texte.encode('utf-8'), timeout=8,
                              headers={'Title': titre.encode('utf-8'), 'Tags': 'key', 'Click': lien})
            except Exception:
                pass
    import threading
    threading.Thread(target=go, daemon=True).start()


def enregistrer_alerte(form):
    R = reglages_alerte()
    R['actif'] = form.get('actif') == '1'
    R['connexions'] = form.get('connexions') == '1'
    R['email'] = (form.get('email') or '').strip()[:120]
    R['ntfy'] = re.sub(r'[^A-Za-z0-9_-]', '', form.get('ntfy') or '')[:64]
    try:
        R['minutes'] = max(1, min(1440, int(form.get('minutes') or 30)))
    except ValueError:
        pass
    os.makedirs(DOSSIER, exist_ok=True)
    with open(os.path.join(DOSSIER, 'alerte-reglages.json'), 'w', encoding='utf-8') as f:
        json.dump(R, f)
    if form.get('essai') == '1':
        _envoyer_alerte(R, {'essai': 1}, 0, 0)


def _jours(nb):
    out = []
    d = _maintenant().date()
    for i in range(nb):
        k = (d - timedelta(days=i)).isoformat()
        try:
            j = json.load(open(os.path.join(DOSSIER, f'jour-{k}.json'), encoding='utf-8'))
        except (OSError, ValueError):
            j = {}
        out.append((k, j))
    return out


def nettoyer():
    """Appelé par le travailleur (cron) : efface les identifiants brouillés de plus de 35 jours."""
    limite = (_maintenant().date() - timedelta(days=GARDER_IDS_JOURS)).isoformat()
    try:
        fichiers = os.listdir(DOSSIER)
    except OSError:
        return
    for nom in fichiers:
        m = re.match(r'^jour-(\d{4}-\d\d-\d\d)\.json$', nom)
        if not m or m.group(1) >= limite:
            continue
        p = os.path.join(DOSSIER, nom)
        try:
            j = json.load(open(p, encoding='utf-8'))
            if 'ids' not in j:
                continue
            j['uniques'] = len(j['ids'])
            plat = {}
            for x in j['ids'].values():
                plat[x] = plat.get(x, 0) + 1
            j['plateformes'] = plat
            j['nb_sorties'] = len(j.get('sorties', []))
            if 'ouv' in j:
                j['ouv_plateformes'] = _compte_par(j.pop('ouv'))
            j.pop('ids', None); j.pop('sorties', None)
            with open(p, 'w', encoding='utf-8') as f:
                json.dump(j, f)
        except (OSError, ValueError):
            pass


def page(cle_donnee):
    if not cle_donnee or not secrets.compare_digest(str(cle_donnee), cle()):
        return '403 Forbidden', '<!doctype html><meta charset="utf-8"><p>Accès refusé.</p>'
    t = time.time()
    try:
        el = json.load(open(os.path.join(DOSSIER, 'en-ligne.json'), encoding='utf-8'))
    except (OSError, ValueError):
        el = {}
    el = {k: x for k, x in el.items() if t - x['t'] < EN_LIGNE}
    par_plat = {}
    for x in el.values():
        par_plat[x['p']] = par_plat.get(x['p'], 0) + 1
    duree = sorted((t - x.get('m', t)) / 60 for x in el.values())
    jours = _jours(30)

    def uniques(nb):
        s, approx = set(), 0
        for _, j in jours[:nb]:
            if 'ids' in j:
                s.update(j['ids'])
            else:
                approx += j.get('uniques', 0)
        return len(s) + approx

    def lp(d):
        return ' · '.join(f'{NOMS.get(k, k)} {v}' for k, v in sorted(d.items(), key=lambda kv: -kv[1])) or '–'

    try:
        ouv = json.load(open(os.path.join(DOSSIER, 'ouvertures.json'), encoding='utf-8'))
    except (OSError, ValueError):
        ouv = {}
    tot = ouv.get('total', {})

    def appareils(nb):         # appareils différents ayant ouvert l'appli (les identifiants sont gardés 35 jours, la page en montre 30)
        d = {}
        for _, j in jours[:nb]:
            d.update(j.get('ouv', {}))
        return _compte_par(d)

    def carte(titre, d):
        return f'<div class=c>{titre}<b>{sum(d.values())}</b>{html.escape(lp(d))}</div>'

    if ouv:
        dep = '/'.join(reversed(ouv['depuis'].split('-')))
        bloc = (f'<h2>Appareils qui ont ouvert l\'appli, même sans rouler</h2><div class=cartes>'
                + carte(f'Depuis le {dep}', tot) + carte('Aujourd\'hui', appareils(1)) + carte('Sur 7 jours', appareils(7)) + carte('Sur 30 jours', appareils(30))
                + f'''</div><p class=v>Comptage commencé le {dep} : les ouvertures d'avant ne sont pas connues. Une même personne compte deux fois si elle utilise
son téléphone et son PC, ou deux navigateurs. Vos propres appareils (connectés à votre compte administrateur) ne sont pas comptés.</p>''')
    else:
        bloc = '<h2>Appareils qui ont ouvert l\'appli, même sans rouler</h2><p class=v>Aucune ouverture reçue pour l\'instant.</p>'

    lignes = []
    for k, j in jours:
        if not j:
            lignes.append(f'<tr><td>{k}</td><td colspan=7 class=v>–</td></tr>'); continue
        if 'ids' in j:
            u = len(j['ids']); plat = {}
            for x in j['ids'].values():
                plat[x] = plat.get(x, 0) + 1
            ns = len(j.get('sorties', []))
            po = _compte_par(j['ouv']) if 'ouv' in j else None
        else:
            u, plat, ns = j.get('uniques', 0), j.get('plateformes', {}), j.get('nb_sorties', 0)
            po = j.get('ouv_plateformes')
        lignes.append(f'<tr><td>{k}</td><td>{"–" if po is None else f"<b>{sum(po.values())}</b>"}</td><td>{"–" if po is None else j.get("nouveaux", 0)}</td><td><b>{u}</b></td><td>{ns}</td><td>{j.get("pic", 0)} à {html.escape(j.get("pic_heure", ""))}</td>'
                      f'<td>{j.get("minutes", 0) / 60:.1f} h</td><td>{html.escape(lp(plat))}</td></tr>')
    corps = f'''<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="30"><meta name="robots" content="noindex"><title>Statistiques – Simulateur vélo</title>
<style>body{{font-family:system-ui,sans-serif;max-width:900px;margin:20px auto;padding:0 12px;color:#222}}
.gros{{font-size:64px;font-weight:700;color:#e8590c;line-height:1}}table{{border-collapse:collapse;width:100%;font-size:14px}}
td,th{{border-bottom:1px solid #ddd;padding:6px;text-align:left}}.v{{color:#aaa}}.cartes{{display:flex;gap:12px;flex-wrap:wrap;margin:16px 0}}
.c{{background:#f4f4f4;border-radius:10px;padding:12px 16px;min-width:150px}}.c b{{font-size:26px;display:block}}</style>
<h1>Simulateur vélo – fréquentation</h1>
<h2>Cyclistes (sorties lancées)</h2>
<div class=cartes><div class=c>En train de rouler maintenant<span class=gros style="display:block">{len(el)}</span>{html.escape(lp(par_plat))}</div>
<div class=c>Cyclistes aujourd'hui<b>{uniques(1)}</b></div><div class=c>Sur 7 jours<b>{uniques(7)}</b></div>
<div class=c>Sur 30 jours<b>{uniques(30)}</b></div></div>
<p class=v>Page actualisée toutes les 30 secondes. {"Sortie la plus longue en cours : %.0f min." % duree[-1] if duree else ""}
Un « cycliste » = un appareil qui a lancé une sortie ; heures de Paris. <a href="cafe-admin?cle={html.escape(cle_donnee)}">☕ Modération du Briko-ride café</a> · <a href="testeurs?cle={html.escape(cle_donnee)}">🔑 Codes testeurs et verrou du convertisseur</a> · <a href="courses-mails?cle={html.escape(cle_donnee)}">✉️ E-mails des courses</a></p>
{bloc}
<h2>Jour par jour</h2>
<div style="overflow-x:auto"><table><tr><th>Jour</th><th>Appli ouverte</th><th>dont nouveaux</th><th>Cyclistes</th><th>Sorties</th><th>Pic simultané</th><th>Temps roulé</th><th>Appareils des cyclistes</th></tr>
{"".join(lignes)}</table></div>{_comptes()}{_formulaire(cle_donnee)}</html>'''
    return '200 OK', corps


def _comptes():
    """Comptes inscrits (e-mail) : visible seulement sur cette page réservée à l'éditeur."""
    try:
        import comptes
        c = comptes.db()
        try:
            rows = c.execute('SELECT email, cree, vu, credits FROM comptes ORDER BY cree DESC').fetchall()
        finally:
            c.close()
    except Exception as ex:
        return f'<h2>Comptes inscrits</h2><p class=v>Lecture impossible ({html.escape(str(ex))}).</p>'
    t = time.time()
    def d(x):
        return time.strftime('%d/%m/%Y', time.localtime(x)) if x else '–'
    actifs = sum(1 for r in rows if r['vu'] and t - r['vu'] < 30 * 86400)
    lig = ''.join(f'<tr><td>{html.escape(r["email"])}</td><td>{d(r["cree"])}</td><td>{d(r["vu"])}</td><td>{r["credits"]}</td></tr>' for r in rows)
    return (f'<h2>Comptes inscrits : {len(rows)}</h2><p class=v>{actifs} venus sur 30 jours. Liste confidentielle : '
            'ne pas s\'en servir pour envoyer de la publicité sans l\'accord des personnes.</p>'
            '<table><tr><th>E-mail</th><th>Inscrit le</th><th>Dernière visite</th><th>Crédits</th></tr>' + lig + '</table>')


def _formulaire(k):
    R = reglages_alerte()
    sug = R['ntfy'] or 'simvelo-' + secrets.token_hex(5)
    e = html.escape
    return f'''<h2>Alertes « quelqu'un roule »</h2>
<form method=post action="stats?cle={e(k)}" style="display:grid;gap:8px;max-width:520px">
<label><input type=checkbox name=actif value=1 {"checked" if R["actif"] else ""}> Alertes activées</label>
<label><input type=checkbox name=connexions value=1 {"checked" if R.get("connexions", True) else ""}> Me prévenir aussi à chaque demande de code de connexion (adresse de la personne, nouveau compte ou non)</label>
<label>E-mail : <input name=email type=email value="{e(R["email"])}" style="width:100%"></label>
<label>Notification sur le téléphone (appli gratuite « ntfy », s'abonner au sujet) :
<input name=ntfy value="{e(R["ntfy"])}" placeholder="{e(sug)}" style="width:100%"></label>
<small class=v>Exemple de sujet à recopier dans l'appli ntfy : <b>{e(sug)}</b> (gardez-le secret : quiconque le connaît reçoit les alertes).</small>
<label>Pas plus d'une alerte toutes les <input name=minutes type=number min=1 max=1440 value="{int(R["minutes"])}" style="width:70px"> minutes
(les sorties sont regroupées)</label>
<label><input type=checkbox name=essai value=1> Envoyer une alerte d'essai maintenant</label>
<button>Enregistrer</button></form>'''
