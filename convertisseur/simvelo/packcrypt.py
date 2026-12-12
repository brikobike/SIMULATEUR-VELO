# Packs chiffrés « SIMVELO2 » : AES-256-GCM sur le fichier SIMVELO1 complet (voir FORMAT-PACK.md).
# Seul le simulateur sait les ouvrir, et un pack modifié est refusé (GCM vérifie l'intégrité).
# Ce n'est pas un secret absolu : la clé est aussi dans le simulateur (code public).
import os

_K = bytes.fromhex('d1021140ef2fad021e9889edd9c41c936b3f2c984a563acef9022f3b75018add')


def _key():
    return bytes(a ^ ((i * 73 + 41) & 255) for i, a in enumerate(_K))


def encrypt_pack(v1):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    assert v1[:8] == b'SIMVELO1'
    nonce = os.urandom(12)
    return b'SIMVELO2' + nonce + AESGCM(_key()).encrypt(nonce, v1, None)


def decrypt_pack(v2):
    from cryptography.hazmat.primitives.ciphers.aead import AESGCM
    assert v2[:8] == b'SIMVELO2'
    return AESGCM(_key()).decrypt(v2[8:20], v2[20:], None)
