"""Protège un pack .simvelo (SIMVELO1 → SIMVELO2, AES-256-GCM) — référence pour le convertisseur.
Usage : python protect.py entree.simvelo sortie.simvelo [--unprotect]
La clé est lue dans la variable d'environnement SIMVELO_KEY1 (64 caractères hexadécimaux)."""
import os, sys
from cryptography.hazmat.primitives.ciphers.aead import AESGCM

def protect(data: bytes, key: bytes) -> bytes:
    assert data[:8] == b'SIMVELO1', 'pas un pack SIMVELO1'
    nonce = os.urandom(12)
    return b'SIMVELO2' + nonce + AESGCM(key).encrypt(nonce, data, None)

def unprotect(data: bytes, key: bytes) -> bytes:
    assert data[:8] == b'SIMVELO2', 'pas un pack SIMVELO2'
    return AESGCM(key).decrypt(data[8:20], data[20:], None)

if __name__ == '__main__':
    key = bytes.fromhex(os.environ['SIMVELO_KEY1'])
    src = open(sys.argv[1], 'rb').read()
    out = unprotect(src, key) if '--unprotect' in sys.argv else protect(src, key)
    open(sys.argv[2], 'wb').write(out)
    print(sys.argv[2], len(out), 'octets')
