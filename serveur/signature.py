# Packs « signés » par le serveur (format SIMVELO3) : l'appli n'accepte plus que ceux-là pour un nouvel import.
# Seul ce serveur possède la clé privée (~/simvelo-serveur/cle-signature.pem) ; la clé publique est écrite dans l'appli.
# Format : 8 octets « SIMVELO3 » | 64 octets signature ECDSA P-256 / SHA-256 (r||s) |
#          uint32 LE longueur L | L octets JSON (licence : compte, date) | pack SIMVELO2 (chiffré) ou SIMVELO1
# La signature couvre tout ce qui suit les 72 premiers octets.
import json, struct, time
import commun as C


def _cle():
    from cryptography.hazmat.primitives import serialization
    with open(C.CLE_SIGNATURE, 'rb') as f:
        return serialization.load_pem_private_key(f.read(), password=None)


def cle_publique_hex():
    from cryptography.hazmat.primitives import serialization as s
    return _cle().public_key().public_bytes(s.Encoding.DER, s.PublicFormat.SubjectPublicKeyInfo).hex()


def signer(pack: bytes, compte_id=None) -> bytes:
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
    if pack[:8] not in (b'SIMVELO1', b'SIMVELO2'):
        raise ValueError('pack inconnu')
    lic = json.dumps({'c': compte_id, 'd': int(time.time())}, separators=(',', ':')).encode('utf-8')
    corps = struct.pack('<I', len(lic)) + lic + pack
    der = _cle().sign(corps, ec.ECDSA(hashes.SHA256()))
    r, s = decode_dss_signature(der)
    return b'SIMVELO3' + r.to_bytes(32, 'big') + s.to_bytes(32, 'big') + corps


def signer_fichier(chemin, compte_id=None):
    with open(chemin, 'rb') as f:
        data = f.read()
    if data[:8] == b'SIMVELO3':
        return
    out = signer(data, compte_id)
    tmp = chemin + '.tmp'
    with open(tmp, 'wb') as f:
        f.write(out)
    import os
    os.replace(tmp, chemin)
