# Mise à jour automatique du convertisseur : cherche la dernière version publiée sur GitHub,
# télécharge l'installeur et le lance en mode silencieux (il ferme le programme puis le relance).
import json, os, re, subprocess, sys, tempfile
import requests

REPO = 'brikobike/SIMULATEUR-VELO'
API = f'https://api.github.com/repos/{REPO}/releases?per_page=20'
ASSET = 'Installer-ConvertisseurGPX.exe'


def _v(s):
    return tuple(int(x) for x in re.findall(r'\d+', s)[:3])


def derniere(version_actuelle):
    """Rend (version, url de l'installeur) si une version plus récente existe, sinon None."""
    r = requests.get(API, headers={'Accept': 'application/vnd.github+json', 'User-Agent': 'BRIKO-RIDE-Convertisseur'}, timeout=(10, 20))
    r.raise_for_status()
    best = None
    for rel in r.json():
        tag = rel.get('tag_name') or ''
        if not tag.startswith('convertisseur-v') or rel.get('draft') or rel.get('prerelease'):
            continue
        url = next((a['browser_download_url'] for a in rel.get('assets', []) if a.get('name') == ASSET), None)
        if url and (best is None or _v(tag) > _v(best[0])):
            best = (tag[len('convertisseur-v'):], url)
    if best and _v(best[0]) > _v(version_actuelle):
        return best
    return None


def installer(url, progress=None):
    """Télécharge l'installeur et le lance en silencieux. Le programme doit se fermer juste après."""
    d = tempfile.mkdtemp(prefix='briko-maj-')
    p = os.path.join(d, ASSET)
    with requests.get(url, stream=True, timeout=(15, 120), headers={'User-Agent': 'BRIKO-RIDE-Convertisseur'}) as r:
        r.raise_for_status()
        tot = int(r.headers.get('content-length') or 0); n = 0
        with open(p, 'wb') as f:
            for b in r.iter_content(1 << 20):
                f.write(b); n += len(b)
                if progress and tot: progress(n / tot)
    if sys.platform != 'win32':
        return p
    subprocess.Popen([p, '/SILENT', '/SP-', '/SUPPRESSMSGBOXES', '/NORESTART'], close_fds=True)
    return p
