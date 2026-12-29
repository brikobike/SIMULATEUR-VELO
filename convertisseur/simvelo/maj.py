# Mise à jour automatique du convertisseur : cherche la dernière version publiée sur GitHub,
# télécharge l'installeur et le lance en mode silencieux (il ferme le programme puis le relance).
# Sur Mac : ouvre seulement le téléchargement du .dmg.
import json, os, re, subprocess, sys, tempfile
import requests

REPO = 'brikobike/SIMULATEUR-VELO'
API = f'https://api.github.com/repos/{REPO}/releases?per_page=20'
ASSET = 'Installer-ConvertisseurGPX.exe'

# Mac : Release à part, au lien fixe ; la version est dans le titre, « Convertisseur GPX 1.16.0 (Mac) »
TAG_MAC = 'convertisseur-mac'
ASSET_MAC = 'Convertisseur-GPX-Mac.dmg'


def _v(s):
    return tuple(int(x) for x in re.findall(r'\d+', s)[:3])


def derniere(version_actuelle):
    """Rend (version, url de l'installeur) si une version plus récente existe, sinon None."""
    if sys.platform == 'darwin':
        return _derniere_mac(version_actuelle)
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


def _derniere_mac(version_actuelle):
    r = requests.get(f'https://api.github.com/repos/{REPO}/releases/tags/{TAG_MAC}',
                     headers={'Accept': 'application/vnd.github+json', 'User-Agent': 'BRIKO-RIDE-Convertisseur'}, timeout=(10, 20))
    if r.status_code == 404:
        return None
    r.raise_for_status()
    rel = r.json()
    m = re.search(r'\d+\.\d+\.\d+', rel.get('name') or '')
    url = next((a['browser_download_url'] for a in rel.get('assets', []) if a.get('name') == ASSET_MAC), None)
    return (m.group(0), url) if m and url and _v(m.group(0)) > _v(version_actuelle) else None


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
