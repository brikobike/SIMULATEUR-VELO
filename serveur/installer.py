# Plan B si « Exécuter Pip Install » échoue dans Setup Python App :
# dans « Exécuter un script python », taper  installer.py  puis « Exécuter le script ».
# Installe les modules (versions déjà compilées seulement) et écrit le détail dans installation.txt.
import os, subprocess, sys

ICI = os.path.dirname(os.path.abspath(__file__))
JOURNAL = os.path.join(ICI, 'installation.txt')


def lancer(args, f):
    f.write('\n$ ' + ' '.join(args) + '\n'); f.flush()
    r = subprocess.run(args, stdout=f, stderr=subprocess.STDOUT, cwd=ICI)
    f.write(f'-> code {r.returncode}\n'); f.flush()
    return r.returncode


with open(JOURNAL, 'w', encoding='utf-8') as f:
    f.write(f'Python {sys.version}\n{sys.executable}\n')
    py = [sys.executable, '-m', 'pip']
    lancer(py + ['install', '--upgrade', 'pip'], f)
    ok = lancer(py + ['install', '--prefer-binary', '--no-cache-dir', '-r', 'requirements.txt'], f) == 0
    if ok:
        ok = lancer([sys.executable, '-c', 'import numpy, PIL, requests, cryptography; print("MODULES OK")'], f) == 0
    f.write('\nRESULTAT : ' + ('OK' if ok else 'ECHEC') + '\n')
print('Installation', 'réussie' if ok else 'en échec', '- détail dans installation.txt')
