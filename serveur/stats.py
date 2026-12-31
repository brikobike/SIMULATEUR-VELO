# Mesure de fréquentation anonyme : combien de cyclistes roulent en ce moment, et par jour.
#   POST /api/presence   corps JSON {"id": identifiant aléatoire de l'appli, "s": identifiant de la sortie,
#                                    "p": "android"|"ios"|"pc"|"tv"|"autre", "v": version, "fin": 1 si la sortie s'arrête}
#   POST /api/ouverture  corps JSON {"id": même identifiant, "p": "android"|"ios"|"pc"|"mac"|"tv"|"autre", "n": 1 la première fois sur cet appareil}
#   GET  /stats?cle=…    page réservée à Patrick (la clé est dans ~/simvelo-serveur/lien-statistiques.txt)
# Rien d'autre n'est gardé : ni adresse IP, ni position, ni nom. Les identifiants sont brouillés (empreinte)
# et effacés au bout de 35 jours ; seuls les totaux par jour restent.
# 1.23.0 : pays de connexion, trouvé sur ce serveur au passage du signal (pays.py), sans garder l'adresse. Rien à voir avec
# le drapeau de nationalité que chacun choisit dans l'appli. Page refaite (demande de Patrick).
import fcntl, hashlib, html, json, os, re, secrets, time
from datetime import datetime, timedelta
import commun as C
import habillage as H
import pays as P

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


def presence(corps, ip=''):
    ident = str(corps.get('id') or '')
    sortie = str(corps.get('s') or '')
    if not ID_RE.match(ident) or not ID_RE.match(sortie):
        return '400 Bad Request', {'erreur': 'identifiant invalide'}
    plat = corps.get('p') if corps.get('p') in PLATEFORMES else 'autre'
    os.makedirs(DOSSIER, exist_ok=True)
    cle()
    t = time.time()
    nouvelle, cc = False, P.de_ip(ip)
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
                el[hid] = {'t': t, 'p': plat, 'm': (ancien or {}).get('m', t) if (ancien or {}).get('s') == hs else t, 's': hs,
                           'c': cc if cc != P.INCONNU else (ancien or {}).get('c', cc)}
            _ecrire(f, el)
        n = len(el)
        if not corps.get('fin'):
            with open(os.path.join(DOSSIER, f'jour-{jour}.json'), 'a+', encoding='utf-8') as f:
                j = _lire(f)
                j.setdefault('ids', {})[hid] = plat
                _noter_pays(j, hid, cc)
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


def ouverture(corps, ip=''):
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
            _noter_pays(j, hid, P.de_ip(ip))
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


def _noter_pays(j, hid, cc):
    p = j.setdefault('pays', {})
    if cc != P.INCONNU or hid not in p:
        p[hid] = cc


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
    titre = (f'{total} nouvelle sortie' if total == 1 else f'{total} nouvelles sorties') + ' sur BRIKO-RIDE ULTRA'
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
            if 'pays' in j:
                j['pays_total'] = _compte_par(j.pop('pays'))
            j.pop('ids', None); j.pop('sorties', None)
            with open(p, 'w', encoding='utf-8') as f:
                json.dump(j, f)
        except (OSError, ValueError):
            pass


STYLE = '''
.haut{display:grid;gap:12px;grid-template-columns:minmax(280px,1fr) 2.4fr}.direct{background:#0c1418;color:#fff;border-color:#0c1418;display:flex;flex-direction:column;justify-content:center}
.direct .gros{font-size:68px;line-height:1.05;font-weight:700;color:#ff8a47}.direct p{color:#c3ced5;font-size:15px}.direct h2{font-size:16px;font-weight:600;display:flex;align-items:center;gap:8px}
.direct h2::before{content:"";width:10px;height:10px;border-radius:50%;background:#7b8a94}.direct.actif h2::before{background:#3ddc74;box-shadow:0 0 0 4px #3ddc7433}
.haut .tuiles{grid-template-columns:repeat(3,1fr)}.t small.q{display:flex;align-items:center;gap:7px}.q::before{content:"";width:10px;height:10px;border-radius:3px;background:var(--k);flex:none}.kb{--k:var(--bleu);--k2:var(--bleu2)}.ko{--k:var(--orange);--k2:var(--orange2)}
.deux{display:grid;gap:20px;grid-template-columns:1fr 1fr}.vivant{display:grid;gap:20px}.ti{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}
.fl{display:inline-block;width:27px;height:18px;border-radius:3px;background:var(--creux) center/cover;box-shadow:0 0 0 1px #0000002b;flex:none;vertical-align:-3px}
.puces{display:flex;flex-wrap:wrap;gap:6px 14px;margin-top:10px;font-size:15px}.puces span{display:inline-flex;gap:7px;align-items:center}
.choix{display:flex;background:var(--creux);border-radius:10px;padding:3px}.choix button{border:0;background:none;min-height:38px;padding:6px 12px;color:var(--doux);font-size:14px}.choix button[aria-pressed=true]{background:var(--carte);color:var(--texte);box-shadow:0 1px 3px #0003}
.rg{display:grid;grid-template-columns:27px minmax(90px,1.1fr) 2fr 3.2em;gap:4px 12px;align-items:center;padding:8px 0;border-top:1px solid var(--trait)}.rg:first-child{border:0}.rg.s{grid-template-columns:minmax(100px,1.1fr) 2fr 3.2em}
.rg>span:not(.ba){overflow-wrap:anywhere;line-height:1.3}.rg small{display:block;color:var(--doux);font-size:13px}.rg b{text-align:right;font-variant-numeric:tabular-nums;font-size:17px}
.ba{height:12px;background:var(--k2);border-radius:4px;overflow:hidden}.ba i{display:block;height:100%;background:var(--k);border-radius:0 4px 4px 0;min-width:3px}
.gr{position:relative;height:150px;margin:14px 0 0 30px;border-bottom:1px solid var(--doux);display:flex;align-items:flex-end}.gr>u{position:absolute;left:0;right:0;border-top:1px solid var(--trait);text-decoration:none}.gr>u::before{content:attr(data-v);position:absolute;right:calc(100% + 6px);top:-.75em;font-size:12px;color:var(--doux)}
.jo{position:relative;flex:1;height:100%;display:flex;align-items:flex-end;justify-content:center;padding:0 1px;min-width:0}.jo i{display:block;width:100%;max-width:24px;background:var(--k);border-radius:4px 4px 0 0}.jo:hover,.jo:focus{background:var(--creux);outline-offset:-2px}
.ax{display:flex;margin-left:30px;font-size:12px;color:var(--doux);height:20px}.ax span{flex:1;min-width:0;white-space:nowrap;display:flex;justify-content:center}.ax span:last-child{justify-content:flex-end}
#bulle{position:fixed;z-index:9;background:#0c1418;color:#fff;border:1px solid #3a4751;border-radius:8px;padding:7px 11px;font-size:14px;pointer-events:none;white-space:pre-line;max-width:230px}
.tab{overflow-x:auto;margin:0 -4px}table{border-collapse:collapse;width:100%;font-size:14.5px}td,th{padding:9px 10px;text-align:right;border-bottom:1px solid var(--trait);white-space:nowrap;font-variant-numeric:tabular-nums}th{color:var(--doux);font-weight:600;font-size:13px}
td:first-child,th:first-child,.g{text-align:left!important}tbody tr:hover{background:var(--creux)}tr.vide td{color:var(--doux)}td .fl{width:21px;height:14px;margin-right:4px;vertical-align:-2px}
td.g:last-child{white-space:normal;min-width:170px}.lg{max-height:480px;overflow:auto}.lg th{position:sticky;top:0;background:var(--carte)}
details>summary{cursor:pointer;font-weight:600;padding:10px 0;color:var(--lien)}form.al{display:grid;gap:14px;max-width:620px;margin-top:14px}.al label.k{display:flex;gap:10px;align-items:flex-start}.al input[type=checkbox]{width:20px;height:20px;margin:2px 0;flex:none;accent-color:var(--orange)}
.p1,.p7,.p30{display:none}#stats[data-p="1"] .p1,#stats[data-p="7"] .p7,#stats[data-p="30"] .p30{display:block}
@media(max-width:900px){.haut,.deux{grid-template-columns:minmax(0,1fr)}}
@media(max-width:560px){.haut .tuiles{gap:8px}.haut .t{padding:10px}.haut .t b{font-size:25px}.haut .t small{font-size:13px}.rg{grid-template-columns:27px minmax(0,1fr) 3.2em}.rg.s{grid-template-columns:minmax(0,1fr) 3.2em}.rg .ba{grid-column:1/-1;grid-row:2}}
'''

SCRIPT = '''<div id=bulle role=status hidden></div><script>(()=>{
const R=document.getElementById('stats'),V=document.getElementById('vivant'),B=document.getElementById('bulle');
const per=p=>{R.dataset.p=p;V.querySelectorAll('[data-per]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.per===p))};
V.addEventListener('click',e=>{const b=e.target.closest('[data-per]');if(b){per(b.dataset.per);try{sessionStorage.setItem('stats-p',b.dataset.per)}catch(x){}}});
try{per(sessionStorage.getItem('stats-p')||'30')}catch(x){per('30')}
const cache=()=>{B.hidden=true},montre=e=>{const j=e.target.closest&&e.target.closest('[data-b]');if(!j)return cache();B.textContent=j.dataset.b;B.hidden=false;
const r=j.getBoundingClientRect(),w=B.offsetWidth;B.style.left=Math.max(6,Math.min(innerWidth-w-6,r.left+r.width/2-w/2))+'px';B.style.top=Math.max(6,r.top-B.offsetHeight-6)+'px'};
V.addEventListener('pointermove',montre);V.addEventListener('focusin',montre);V.addEventListener('pointerleave',cache);V.addEventListener('focusout',cache);addEventListener('scroll',cache,true);
const q=document.getElementById('cherche');if(q)q.oninput=()=>{const m=q.value.trim().toLowerCase();document.querySelectorAll('#comptes tbody tr').forEach(l=>l.hidden=!l.cells[0].textContent.toLowerCase().includes(m))};
// chiffres rafraîchis sur place : la page ne saute pas et le formulaire en cours de saisie n'est pas perdu
setInterval(async()=>{if(document.hidden||!B.hidden||V.contains(document.activeElement))return;try{const r=await fetch(location.href,{cache:'no-store'});if(!r.ok)return;
const n=new DOMParser().parseFromString(await r.text(),'text/html').getElementById('vivant');if(!n)return;const o=[...V.querySelectorAll('details')].map(d=>d.open);
V.innerHTML=n.innerHTML;V.querySelectorAll('details').forEach((d,i)=>d.open=!!o[i]);per(R.dataset.p)}catch(x){}},30000)})()</script>'''

MOIS = ('janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.')
SEMAINE = ('lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.', 'dim.')


def _date(k, semaine=False):
    d = datetime.strptime(k, '%Y-%m-%d')
    return (SEMAINE[d.weekday()] + ' ' if semaine else '') + f'{d.day}{"er" if d.day == 1 else ""} {MOIS[d.month - 1]}'


def _s(n, un, plusieurs=None):
    return f'{n} {un if n < 2 else plusieurs or un + "s"}'


def _graphique(titre, classe, serie, unite):
    """30 colonnes, du plus ancien à aujourd'hui. serie : [(jour, nombre ou None)]. Mêmes chiffres dans le tableau « Jour par jour »."""
    maxi = max([n or 0 for _, n in serie] + [1])
    haut = next(x for e in range(9) for x in (2 * 10 ** e, 4 * 10 ** e, 6 * 10 ** e, 8 * 10 ** e, 10 ** (e + 1)) if x >= maxi)
    cols, axe = [], []
    for i, (k, n) in enumerate(serie):
        dit = f'{_date(k, True)}\n' + ('pas encore compté' if n is None else _s(n, *unite))
        cols.append(f'<div class=jo tabindex=0 role=img aria-label="{dit}" data-b="{dit}">' + (f'<i style="height:{n / haut * 100:.1f}%"></i>' if n else '') + '</div>')
        axe.append('<span>' + (_date(k) if (len(serie) - 1 - i) % 7 == 0 and i > 0 else '') + '</span>')
    return (f'<section class="c {classe}"><h2>{titre}</h2><p class=n>Par jour, sur 30 jours</p><div class=gr><u style="top:0" data-v="{haut}"></u><u style="top:50%" data-v="{haut // 2}"></u>'
            f'{"".join(cols)}</div><div class=ax aria-hidden=true>{"".join(axe)}</div></section>')


def page(cle_donnee, info=''):
    if not cle_donnee or not secrets.compare_digest(str(cle_donnee).encode(), cle().encode()):
        return '403 Forbidden', '<!doctype html><meta charset="utf-8"><p>Accès refusé.</p>'
    t, e = time.time(), html.escape
    try:
        el = json.load(open(os.path.join(DOSSIER, 'en-ligne.json'), encoding='utf-8'))
    except (OSError, ValueError):
        el = {}
    el = {k: x for k, x in el.items() if t - x['t'] < EN_LIGNE}
    duree = max([(t - x.get('m', t)) / 60 for x in el.values()], default=0)
    jours = _jours(30)
    try:
        ouv = json.load(open(os.path.join(DOSSIER, 'ouvertures.json'), encoding='utf-8'))
    except (OSError, ValueError):
        ouv = {}
    vus = set()                # pays affichés : seuls leurs drapeaux sont mis dans la page

    def drap(c):
        vus.add(c)
        return P.drapeau(c)

    def ensemble(nb, champ):   # appareils différents sur la période (les identifiants sont gardés 35 jours, la page en montre 30)
        d = {}
        for _, j in reversed(jours[:nb]):
            d.update(j.get(champ, {}))
        return d

    par_nombre = lambda d, nom: sorted(d.items(), key=lambda kv: (kv[0] == P.INCONNU, -kv[1], nom(kv[0])))
    nom_plat = lambda k: NOMS.get(k, k)
    lp = lambda d: ' · '.join(f'{nom_plat(k)} {v}' for k, v in par_nombre(d, nom_plat))

    # --- en direct
    pays_direct = _compte_par({k: x.get('c', P.INCONNU) for k, x in el.items()})
    direct = (f'<section class="c direct{" actif" if el else ""}"><h2>En train de rouler maintenant</h2><div class=gros>{len(el)}</div>'
              + (f'<div class=puces>{"".join(f"<span>{drap(c)}{e(P.nom(c))} {n}</span>" for c, n in par_nombre(pays_direct, P.nom))}</div>'
                 f'<p style="margin-top:8px">{e(lp(_compte_par({k: x["p"] for k, x in el.items()})))}<br>Sortie la plus longue en cours : {duree:.0f} min</p>' if el else '<p>Personne sur la route pour l\'instant.</p>') + '</section>')

    def tuile(quoi, classe, quand, n):
        return f'<div class="t {classe}"><small class=q>{quoi}</small><b>{n}</b><small>{quand}</small></div>'
    periodes = ((1, 'aujourd\'hui'), (7, 'sur 7 jours'), (30, 'sur 30 jours'))
    tuiles = ('<div class=tuiles>' + ''.join(tuile('Appli ouverte', 'kb', q, len(ensemble(n, 'ouv'))) for n, q in periodes)
              + ''.join(tuile('Cyclistes', 'ko', q, len(ensemble(n, 'ids'))) for n, q in periodes) + '</div>')

    # --- pays et appareils, pour chaque période
    def rang(debut, nom, detail, n, maxi):
        return (f'<div class="rg{"" if debut else " s"}">{debut}<span>{e(nom)}{f"<small>{detail}</small>" if detail else ""}</span>'
                f'<span class=ba><i style="width:{n / maxi * 100:.1f}%"></i></span><b>{n}</b></div>')

    def bloc_pays(nb):
        d = {}
        for _, j in reversed(jours[:nb]):
            for h, c in j.get('pays', {}).items():
                if c != P.INCONNU or h not in d:
                    d[h] = c
        roule, tous = ensemble(nb, 'ids'), set(ensemble(nb, 'ids')) | set(ensemble(nb, 'ouv'))
        n, r = _compte_par(d), _compte_par({h: c for h, c in d.items() if h in roule})
        if not n:
            return '<p class=n>Aucun pays connu sur cette période. Le pays est noté au prochain passage de chaque appareil.</p>'
        L = [rang(drap(c), P.nom(c), f'{_s(r[c], "cycliste")}' if r.get(c) else 'appli ouverte, sans rouler', v, max(n.values())) for c, v in par_nombre(n, P.nom)]
        connus, sans = len([c for c in n if c != P.INCONNU]), len(tous - set(d))
        return (f'<p class=n style="margin-bottom:6px">{_s(connus, "pays", "pays")}, {_s(len(d), "appareil")}</p>' + ''.join(L[:8])
                + (f'<details><summary>Voir les {len(L) - 8} autres</summary>{"".join(L[8:])}</details>' if len(L) > 8 else '')
                + (f'<p class=n style="margin-top:8px">{_s(sans, "appareil venu", "appareils venus")} avant le début du relevé des pays.</p>' if sans else ''))

    def bloc_appareils(nb):
        o, r = _compte_par(ensemble(nb, 'ouv')), _compte_par(ensemble(nb, 'ids'))
        f = lambda titre, cl, d: (f'<div class={cl} style="margin-top:10px"><h3>{titre}</h3>' + (''.join(rang('', nom_plat(k), '', v, max(d.values())) for k, v in par_nombre(d, nom_plat)) or '<p class=n>Aucun.</p>') + '</div>')
        return f('Appli ouverte', 'kb', o) + f('Cyclistes', 'ko', r)

    par_periode = lambda f: ''.join(f'<div class=p{n}>{f(n)}</div>' for n, _ in periodes)
    choix = ('<div class=choix role=group aria-label="Période">' + ''.join(f'<button type=button data-per={n} aria-pressed={"true" if n == 30 else "false"}>{q}</button>' for n, q in ((1, 'Aujourd\'hui'), (7, '7 jours'), (30, '30 jours'))) + '</div>')
    bloc = (f'<div class=deux><section class="c kb"><div class=ti><h2>Pays de connexion</h2>{choix}</div>{par_periode(bloc_pays)}</section>'
            f'<section class=c><div class=ti><h2>Types d\'appareils</h2>{choix}</div>{par_periode(bloc_appareils)}</section></div>')

    # --- jour par jour
    lignes, s_ouv, s_cyc = [], [], []
    for i, (k, j) in enumerate(jours):
        if 'ids' in j:
            u, plat, ns = len(j['ids']), _compte_par(j['ids']), len(j.get('sorties', []))
            po = _compte_par(j['ouv']) if 'ouv' in j else None
        else:
            u, plat, ns = j.get('uniques', 0), j.get('plateformes', {}), j.get('nb_sorties', 0)
            po = j.get('ouv_plateformes')
        no = sum(po.values()) if po is not None else 0 if ouv and k >= ouv['depuis'] else None
        s_ouv.append((k, no)); s_cyc.append((k, u))
        d = f'<td>{"Aujourd’hui" if not i else _date(k, True)}</td>'
        if not j:
            lignes.append(f'<tr class=vide>{d}<td>{"–" if no is None else 0}</td><td>{"–" if no is None else 0}</td><td>0</td><td>0</td><td>–</td><td>–</td><td class=g>–</td><td class=g>–</td></tr>')
            continue
        pj = par_nombre(_compte_par(j['pays']) if 'pays' in j else j.get('pays_total', {}), P.nom)
        dit = ', '.join(f'{P.nom(c)} {n}' for c, n in pj)
        drs = f'<span role=img aria-label="{e(dit)}" title="{e(dit)}">' + ''.join(drap(c) for c, _ in pj[:5]) + (f' +{len(pj) - 5}' if len(pj) > 5 else '') + '</span>' if pj else '–'
        h, m = divmod(j.get('minutes', 0), 60)
        lignes.append(f'<tr>{d}<td>{"–" if no is None else f"<b>{no}</b>"}</td><td>{"–" if no is None else j.get("nouveaux", 0)}</td><td><b>{u}</b></td><td>{ns}</td>'
                      f'<td>{str(j.get("pic", 0)) + " à " + e(j.get("pic_heure", "")) if j.get("pic") else "–"}</td><td>{f"{h} h {m:02d}" if h or m else "–"}</td><td class=g>{drs}</td><td class=g>{e(lp(plat)) or "–"}</td></tr>')
    entete = '<thead><tr><th>Jour<th>Appli ouverte<th>dont nouveaux<th>Cyclistes<th>Sorties<th>Pic en même temps<th>Temps roulé<th class=g>Pays<th class=g>Appareils des cyclistes</tr></thead>'
    tableau = (f'<section class=c><h2>Jour par jour</h2><div class=tab><table>{entete}<tbody>{"".join(lignes[:7])}</tbody></table></div>'
               f'<details><summary>Voir les 23 jours d\'avant</summary><div class=tab><table>{entete}<tbody>{"".join(lignes[7:])}</tbody></table></div></details></section>')
    graphes = ('<div class=deux>' + _graphique('Appareils qui ouvrent l\'appli', 'kb', s_ouv[::-1], ('appareil',)) + _graphique('Cyclistes', 'ko', s_cyc[::-1], ('cycliste',)) + '</div>')
    tot = ouv.get('total', {})
    depuis = f'<p class=n>{_s(sum(tot.values()), "appareil a", "appareils ont")} ouvert l\'appli depuis le {"/".join(reversed(ouv["depuis"].split("-")))}{" : " + e(lp(tot)) if tot else ""}.</p>' if ouv else ''
    vivant = (f'<div class=haut>{direct}{tuiles}</div>{bloc}{graphes}{tableau}<div>{depuis}<p class=n>Chiffres de {_maintenant().strftime("%H:%M")} (heure de Paris), actualisés toutes les 30 secondes.</p></div>')
    aide = ('''<details class=c><summary>Comment ces chiffres sont comptés</summary><p class=n>« Appli ouverte » : un appareil qui a ouvert l'appli, même sans rouler. « Cycliste » : un appareil qui a lancé une sortie.
Une même personne compte deux fois si elle utilise son téléphone et son PC. Vos propres appareils (compte administrateur) ne sont pas comptés.<br>
Le pays est celui de la connexion internet, trouvé sur votre serveur sans garder l'adresse IP. Ce n'est pas le drapeau de nationalité choisi dans l'appli. Il peut être faux avec un VPN ou un téléphone en itinérance.</p></details>''')
    corps = ((f'<p class=info role=status>{e(info)}</p>' if info else '') + f'<div id=stats data-p=30><div id=vivant class=vivant><style>{P.styles(vus)}</style>{vivant}</div></div>'
             + aide + _comptes() + _formulaire(cle_donnee) + SCRIPT)
    return '200 OK', H.page(cle_donnee, 'stats', 'Statistiques', corps, STYLE)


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
        return f'<section class=c><h2>Comptes inscrits</h2><p class=n>Lecture impossible ({html.escape(str(ex))}).</p></section>'
    t = time.time()
    def d(x):
        return time.strftime('%d/%m/%Y', time.localtime(x)) if x else '–'
    actifs = sum(1 for r in rows if r['vu'] and t - r['vu'] < 30 * 86400)
    lig = ''.join(f'<tr><td>{html.escape(r["email"])}</td><td>{d(r["cree"])}</td><td>{d(r["vu"])}</td><td>{r["credits"]}</td></tr>' for r in rows)
    return (f'<section class=c id=comptes><div class=ti><div><h2>Comptes inscrits : {len(rows)}</h2><p class=n>{_s(actifs, "venu", "venus")} sur 30 jours</p></div>'
            '<input type=search id=cherche placeholder="Chercher un e-mail" aria-label="Chercher un e-mail" style="max-width:280px"></div>'
            '<div class="tab lg" tabindex=0 role=region aria-label="Liste des comptes"><table><thead><tr><th>E-mail</th><th>Inscrit le</th><th>Dernière visite</th><th>Crédits</th></tr></thead><tbody>' + lig + '</tbody></table></div>'
            '<p class=n style="margin-top:10px">Liste confidentielle : ne pas s\'en servir pour envoyer de la publicité sans l\'accord des personnes.</p></section>')


def _formulaire(k):
    R = reglages_alerte()
    sug = R['ntfy'] or 'simvelo-' + secrets.token_hex(5)
    e = html.escape
    return f'''<section class=c><h2>Alertes « quelqu'un roule » <span class={"oui" if R["actif"] else "att"}>{"activées" if R["actif"] else "coupées"}</span></h2>
<form method=post action="stats?cle={e(k)}" class=al>
<label class=k><input type=checkbox name=actif value=1 {"checked" if R["actif"] else ""}> Alertes activées</label>
<label class=k><input type=checkbox name=connexions value=1 {"checked" if R.get("connexions", True) else ""}> Me prévenir aussi à chaque demande de code de connexion (adresse de la personne, nouveau compte ou non)</label>
<label>E-mail<input name=email type=email value="{e(R["email"])}"></label>
<div><label>Notification sur le téléphone (appli gratuite « ntfy », s'abonner au sujet)<input name=ntfy value="{e(R["ntfy"])}" placeholder="{e(sug)}"></label>
<p class=n>Exemple de sujet à recopier dans l'appli ntfy : <b>{e(sug)}</b> (gardez-le secret : quiconque le connaît reçoit les alertes).</p></div>
<label>Pas plus d'une alerte toutes les <input name=minutes type=number min=1 max=1440 value="{int(R["minutes"])}" style="width:90px"> minutes (les sorties sont regroupées)</label>
<label class=k><input type=checkbox name=essai value=1> Envoyer une alerte d'essai maintenant</label>
<div><button class=vert>Enregistrer</button></div></form></section>'''
