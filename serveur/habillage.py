# Présentation commune des pages de Patrick (/stats, /testeurs, /circuits-admin, /courses-mails, /cafe-admin) : couleurs, en-tête, onglets. Clair ou sombre selon l'appareil.
import html

LOGO = ('<svg viewBox="0 0 512 512" aria-hidden="true"><g transform="translate(-6,-8)"><path d="M-60 440 160 212 262 300 375 160 600 440z" fill="#3f6d4c"/>'
        '<path d="m375 160 35 46-18-6-16 14-16-16-16 6zM160 212l26 24-14-4-12 12-12-12-14 4z" fill="#e9efe9"/>'
        '<g fill="none" stroke="#f6d04d" stroke-width="18" stroke-linecap="round" stroke-linejoin="round"><circle cx="150" cy="330" r="64"/><circle cx="362" cy="330" r="64"/>'
        '<path d="M150 330 252 334 228 236zM232 250l104-6-84 90M336 244l26 86M330 226l8 24M330 226l26-4q18 0 16 18-2 12-14 12M208 226h40"/></g></g></svg>')

STYLE = '''
:root{color-scheme:light;--fond:#f3f5f6;--carte:#fff;--texte:#17212a;--doux:#5a6670;--trait:#dfe4e8;--creux:#eef1f3;--bleu:#257de0;--orange:#e8590c;--bleu2:#dbe9fb;--orange2:#fde5d8;
--vert:#17713a;--vert2:#e2f4e8;--rouge:#b3261e;--rouge2:#fbe6e4;--ocre:#855600;--ocre2:#fdf0d3;--lien:#1c62b5;--ombre:0 1px 2px #0c14180f,0 4px 16px #0c14180d}
@media(prefers-color-scheme:dark){:root{color-scheme:dark;--fond:#10161b;--carte:#191f26;--texte:#eef2f4;--doux:#a3afb8;--trait:#2e3740;--creux:#232b33;--bleu:#338ced;--orange:#e76624;--bleu2:#1d3550;--orange2:#4a2a1a;
--vert:#7fdb9c;--vert2:#1b3a27;--rouge:#ff9d95;--rouge2:#46211f;--ocre:#f5c665;--ocre2:#40321a;--lien:#8bbcf7;--ombre:none}}
*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;background:var(--fond);color:var(--texte);font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;-webkit-text-size-adjust:100%}
a{color:var(--lien)}h1,h2,h3,p{margin:0}h2{font-size:19px;line-height:1.3}h3{font-size:16px}
:focus-visible{outline:3px solid var(--bleu);outline-offset:2px}
.tete{background:#0c1418;color:#fff}.tete>div,main{max-width:1160px;margin:0 auto;padding:0 20px}
.tete .marque{display:flex;align-items:center;gap:12px;padding-top:16px}.marque svg{width:46px;height:46px;flex:none}.marque h1{font-size:23px;line-height:1.2}.marque span{color:#f6d04d;font-size:14px;font-weight:600}
.onglets{display:flex;gap:4px;overflow-x:auto;padding-top:12px;scrollbar-width:none}.onglets a{color:#c3ced5;text-decoration:none;white-space:nowrap;padding:10px 12px;border-bottom:3px solid transparent;font-size:15px}
.onglets a:hover{color:#fff}.onglets a[aria-current]{color:#fff;font-weight:600;border-color:#ff6a1a}.onglets a:focus-visible{outline-offset:-3px}
main{padding-top:20px;padding-bottom:48px;display:grid;gap:20px}main>*,.vivant>*{min-width:0}
.c{background:var(--carte);border:1px solid var(--trait);border-radius:14px;padding:18px 20px;box-shadow:var(--ombre);min-width:0}
.n{color:var(--doux);font-size:14px}
.tuiles{display:grid;gap:12px;grid-template-columns:repeat(4,1fr)}.t{background:var(--carte);border:1px solid var(--trait);border-radius:14px;padding:14px 16px;box-shadow:var(--ombre);min-width:0}
.t small{display:block;color:var(--doux);font-size:14px;line-height:1.35}.t b{display:block;font-size:32px;line-height:1.2;font-weight:650}.t b+small{margin-top:2px}
button,.bt{font:inherit;font-size:15px;font-weight:550;min-height:42px;padding:8px 14px;border-radius:9px;border:1px solid var(--trait);background:var(--creux);color:var(--texte);cursor:pointer;text-decoration:none;display:inline-flex;align-items:center;justify-content:center}
button:hover,.bt:hover{border-color:var(--doux)}button.vert{background:#17713a;border-color:#17713a;color:#fff}button.rouge{color:var(--rouge);background:none}
input[type=text],input[type=email],input[type=number],input[type=search],input:not([type]){font:inherit;width:100%;padding:9px 11px;border:1px solid var(--doux);border-radius:9px;background:var(--carte);color:var(--texte);min-height:42px}
.f{display:grid;gap:14px;align-items:end;grid-template-columns:repeat(auto-fit,minmax(190px,1fr))}.f label{font-size:14px;font-weight:550}.f input{margin-top:4px}
.info{background:var(--bleu2);border-radius:12px;padding:12px 16px}
.oui,.non,.att{font-size:13px;font-weight:600;padding:3px 10px;border-radius:99px;white-space:nowrap;flex:none}.oui{color:var(--vert);background:var(--vert2)}.non{color:var(--rouge);background:var(--rouge2)}.att{color:var(--ocre);background:var(--ocre2)}
.cols{display:grid;gap:20px;grid-template-columns:minmax(0,1.9fr) minmax(290px,1fr);align-items:start}.cols>div{display:grid;gap:20px;min-width:0}
.on{background:var(--vert2)}.off{background:var(--ocre2)}.c>p{margin:8px 0 12px}
.h{display:flex;justify-content:space-between;align-items:flex-start;gap:10px}.h>b{font-size:17px;overflow-wrap:anywhere}.b{display:flex;flex-wrap:wrap;gap:8px}.b form{display:flex;flex-direction:column;gap:6px}form p[role=alert]{font-size:14px;color:var(--rouge);max-width:260px}
.outils{display:flex;flex-wrap:wrap;gap:10px;align-items:center;margin:12px 0 14px}.outils input{flex:1 1 180px;width:auto}.filtres{display:flex;flex-wrap:wrap;gap:6px}.filtres button{border-radius:99px;font-size:14px;min-height:38px;padding:6px 13px}.filtres button[aria-pressed=true]{background:var(--texte);color:var(--carte);border-color:var(--texte)}
@media(max-width:900px){.cols{grid-template-columns:minmax(0,1fr)}.cols>div{display:contents}}
.liste{display:grid;gap:14px;grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr))}
@media(max-width:760px){.tete>div,main{padding-left:14px;padding-right:14px}main{gap:16px}.tuiles{grid-template-columns:1fr 1fr;gap:10px}.t{padding:12px 14px}.t b{font-size:27px}.c{padding:16px 14px}}
'''

ONGLETS = (('stats', 'Statistiques'), ('testeurs', 'Codes testeurs'), ('circuits-admin', 'Circuits Premium'), ('courses-mails', 'E-mails des courses'), ('cafe-admin', 'Briko-ride café'))


def page(cle, ici, titre, corps, style=''):
    k = html.escape(cle)
    nav = ''.join(f'<a href="{p}?cle={k}"{" aria-current=page" if p == ici else ""}>{n}</a>' for p, n in ONGLETS)
    return (f'<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
            f'<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>{titre} – BRIKO-RIDE ULTRA</title><style>{STYLE}{style}</style>'
            f'<header class=tete><div class=marque>{LOGO}<div><span>BRIKO-RIDE ULTRA</span><h1>{titre}</h1></div></div>'
            f'<div><nav class=onglets aria-label="Pages de gestion">{nav}</nav></div></header><main>{corps}</main>'
            # téléphone : l'onglet ouvert reste visible dans la rangée qui défile
            '<script>{const n=document.querySelector(".onglets"),a=n.querySelector("[aria-current]");if(a)n.scrollLeft=a.offsetLeft-n.offsetLeft-(n.clientWidth-a.offsetWidth)/2}</script></html>')
