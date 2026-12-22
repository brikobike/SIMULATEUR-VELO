# Packs « signés » par le serveur (format SIMVELO3) : la seule preuve, pour l'appli, qu'une conversion était autorisée.
# Seul ce serveur possède la clé privée (~/simvelo-serveur/cle-signature.pem) ; la clé publique est écrite dans l'appli.
# Format : 8 octets « SIMVELO3 » | 64 octets signature ECDSA P-256 / SHA-256 (r||s) |
#          uint32 LE longueur L | L octets JSON (licence) | pack SIMVELO2 (chiffré)
# Licence : {"v":1, "h": SHA-256 du pack qui suit, "km": longueur autorisée, "c": compte, "d": date}
# La signature couvre la longueur et la licence ; la licence contient l'empreinte du pack. Le convertisseur Windows
# peut donc faire signer un parcours sans l'envoyer (droits.py), et un pack modifié est refusé.
import hashlib, json, os, struct, time
import commun as C


def _cle():
    from cryptography.hazmat.primitives import serialization
    with open(C.CLE_SIGNATURE, 'rb') as f:
        return serialization.load_pem_private_key(f.read(), password=None)


def cle_publique_hex():
    from cryptography.hazmat.primitives import serialization as s
    return _cle().public_key().public_bytes(s.Encoding.DER, s.PublicFormat.SubjectPublicKeyInfo).hex()


def licence(h, km, compte_id=None) -> bytes:
    """Octets à placer devant le pack SIMVELO2 dont l'empreinte est h."""
    from cryptography.hazmat.primitives import hashes
    from cryptography.hazmat.primitives.asymmetric import ec
    from cryptography.hazmat.primitives.asymmetric.utils import decode_dss_signature
    lic = json.dumps({'v': 1, 'h': h, 'km': round(float(km), 2), 'c': compte_id, 'd': int(time.time())}, separators=(',', ':')).encode('utf-8')
    corps = struct.pack('<I', len(lic)) + lic
    r, s = decode_dss_signature(_cle().sign(corps, ec.ECDSA(hashes.SHA256())))
    return b'SIMVELO3' + r.to_bytes(32, 'big') + s.to_bytes(32, 'big') + corps
