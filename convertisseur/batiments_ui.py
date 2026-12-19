# Fenêtre « Bâtiments redessinés par Claude » du convertisseur (FACULTATIF).
# Sans clé Anthropic enregistrée, le bouton « Faire redessiner par Claude » reste grisé : rien n'est appelé, rien n'est payé.
import os, queue, subprocess, sys, threading, traceback, webbrowser

from simvelo import plans as P
from simvelo.net import Net

KEY_URL = 'https://console.anthropic.com/settings/keys'


def open_path(p):
    try:
        if sys.platform == 'win32':
            os.startfile(p)
        elif sys.platform == 'darwin':
            subprocess.Popen(['open', p])
        else:
            subprocess.Popen(['xdg-open', p])
    except Exception:
        pass


def open_window(root, load_config, save_config, cache_dir=None):
    import tkinter as tk
    from tkinter import ttk, filedialog, messagebox, simpledialog
    from PIL import Image, ImageDraw, ImageTk

    w = tk.Toplevel(root); w.title('Bâtiments redessinés par Claude (facultatif)'); w.geometry('820x620'); w.minsize(700, 520)
    cfg = load_config()
    lib = P.load_lib()
    q = queue.Queue()
    st = dict(worker=None)
    net = Net(cache_dir=cache_dir, log=lambda m: q.put(('log', m)))

    top = ttk.Frame(w, padding=10); top.pack(fill='both', expand=True)
    ttk.Label(top, wraplength=780, justify='left', text=(
        'Ajoute des photos d\'un bâtiment et indique où il est : Claude les regarde avec la vue aérienne et le contour cadastral, '
        'écrit un plan du bâtiment, vérifie son rendu et le corrige. Les bâtiments prêts sont ajoutés tout seuls, sans frais, '
        'à chaque parcours que tu convertis et qui passe à moins de 700 m.')).pack(fill='x')
    keyrow = ttk.Frame(top); keyrow.pack(fill='x', pady=(8, 2))
    ttk.Label(keyrow, text='Clé Claude (Anthropic) :').pack(side='left')
    keyvar = tk.StringVar(value=cfg.get('claude_key', ''))
    ttk.Entry(keyrow, textvariable=keyvar, width=40, show='•').pack(side='left', padx=6, fill='x', expand=True)
    def save_key():
        c = load_config(); k = keyvar.get().strip()
        if k: c['claude_key'] = k
        else: c.pop('claude_key', None)
        save_config(c); refresh()
    ttk.Button(keyrow, text='Enregistrer', command=save_key).pack(side='left')
    ttk.Button(keyrow, text='Créer une clé…', command=lambda: webbrowser.open(KEY_URL)).pack(side='left', padx=(6, 0))
    keyinfo = ttk.Label(top, foreground='#555', wraplength=780); keyinfo.pack(fill='x')

    cols = ('nom', 'photos', 'position', 'etat', 'cout')
    tv = ttk.Treeview(top, columns=cols, show='headings', height=9, selectmode='browse')
    for c, t, wd in zip(cols, ('Bâtiment', 'Photos', 'Position', 'État', 'Coût'), (220, 60, 170, 200, 70)):
        tv.heading(c, text=t); tv.column(c, width=wd, anchor='w')
    tv.pack(fill='both', expand=True, pady=8)
    b1 = ttk.Frame(top); b1.pack(fill='x')
    addbtn = ttk.Button(b1, text='➕ Ajouter un bâtiment (photos)…'); addbtn.pack(side='left')
    mapbtn = ttk.Button(b1, text='📍 Placer sur la carte…'); mapbtn.pack(side='left', padx=6)
    gobtn = ttk.Button(b1, text='✏️ Faire redessiner par Claude'); gobtn.pack(side='left')
    viewbtn = ttk.Button(b1, text='🖼️ Voir les rendus'); viewbtn.pack(side='left', padx=6)
    delbtn = ttk.Button(b1, text='Supprimer'); delbtn.pack(side='right')
    pbar = ttk.Progressbar(top, mode='indeterminate'); pbar.pack(fill='x', pady=(8, 2)); pbar.stop()
    status = ttk.Label(top, wraplength=780); status.pack(fill='x')
    logbox = tk.Text(top, height=7, font=('Consolas', 9), fg='#444', bg='#fafafa', relief='flat'); logbox.pack(fill='both', expand=True, pady=4)

    def sel():
        s = tv.selection()
        return next((e for e in lib if e['id'] == s[0]), None) if s else None

    def refresh(rebuild=True):
        cur = tv.selection()
        if rebuild:
            fill(cur)
        buttons()

    def fill(cur):
        tv.delete(*tv.get_children())
        for e in lib:
            pos = f"{e['lat']:.5f}, {e['lon']:.5f}" if e.get('lat') is not None else ('GPS de la photo' if e.get('cam') else 'à placer')
            etat = 'plan prêt ✓' if e.get('plan') else 'à faire'
            tv.insert('', 'end', iid=e['id'], values=(e.get('name') or '(sans nom)', len(e['photos']), pos, etat,
                                                       f"{e.get('cost', 0):.2f} $" if e.get('cost') else '—'))
        if cur and tv.exists(cur[0]):
            tv.selection_set(cur[0])   # (déclenche <<TreeviewSelect>> → buttons(), sans reconstruire la liste)

    def buttons():
        e = sel(); busy = st['worker'] is not None
        has_key = bool(load_config().get('claude_key'))
        keyinfo.config(text=('Clé enregistrée. Claude n\'est appelé que quand tu cliques sur « Faire redessiner par Claude ».' if has_key else
                             'Pas de clé : Claude est éteint, rien n\'est appelé ni payé. Compte sur console.anthropic.com avec des crédits prépayés (pas d\'abonnement).'))
        gobtn.config(state='normal' if (has_key and e and not busy and (e.get('lat') is not None or e.get('cam'))) else 'disabled')
        mapbtn.config(state='normal' if e and not busy else 'disabled')
        delbtn.config(state='normal' if e and not busy else 'disabled')
        viewbtn.config(state='normal' if e and e.get('dossier') and os.path.isdir(e['dossier']) else 'disabled')
        addbtn.config(state='disabled' if busy else 'normal')

    def log(m):
        logbox.insert('end', m + '\n'); logbox.see('end')

    def add():
        fs = filedialog.askopenfilenames(parent=w, title='Photos du bâtiment (1 à 6)', filetypes=[('Photos', '*.jpg *.jpeg *.png *.webp *.JPG *.JPEG *.PNG'), ('Tous', '*.*')])
        if not fs:
            return
        name = simpledialog.askstring('Nom', 'Nom du bâtiment (facultatif, ex. Chalet Reynard) :', parent=w) or ''
        e = P.new_entry(list(fs)[:P.MAX_PHOTOS], name=name.strip())
        for f in e['photos']:
            g = P.exif_info(f)
            if g:
                e['cam'] = [g['lat'], g['lon'], g.get('dir')]; break
        lib.append(e); P.save_lib(lib); refresh(); tv.selection_set(e['id'])
        if e.get('cam'):
            log(f"Position GPS trouvée dans la photo ({e['cam'][0]:.5f}, {e['cam'][1]:.5f}). Vérifie sur la carte quel bâtiment c'est.")
        else:
            log('Pas de position GPS dans les photos : place le bâtiment sur la carte.')
        pick(e)

    def pick(e):
        """Carte : vue aérienne autour du point ; un clic choisit le bâtiment (contour cadastral) ou le point exact."""
        lat, lon = (e['lat'], e['lon']) if e.get('lat') is not None else (e['cam'][0], e['cam'][1]) if e.get('cam') else (None, None)
        if lat is None:
            s = simpledialog.askstring('Position', 'Coordonnées du bâtiment (copiées depuis Google Maps ou Géoportail, ex. 44.15245, 5.31903) :', parent=w)
            if not s:
                return
            try:
                lat, lon = [float(v) for v in s.replace(';', ',').split(',')[:2]]
            except ValueError:
                messagebox.showerror('Position', 'Coordonnées illisibles.', parent=w); return
        half, px = 80.0, 640
        status.config(text='Chargement de la vue aérienne…'); w.update()
        try:
            img, credit = P.ortho(net, lat, lon, half=half, px=px)
            feet = P.footprints_near(net, lat, lon, r=half * 1.4)
        except Exception as ex:
            messagebox.showerror('Carte', f'Vue aérienne impossible : {ex}', parent=w); status.config(text=''); return
        status.config(text='')
        d = tk.Toplevel(w); d.title('Clique sur le bâtiment'); d.resizable(False, False)
        kx = P.KX(lat)
        to_px = lambda lo, la: (px / 2 + (lo - lon) * kx / (2 * half) * px, px / 2 - (la - lat) * P.KZ / (2 * half) * px)
        to_ll = lambda x, y: (lat - (y - px / 2) / px * 2 * half / P.KZ, lon + (x - px / 2) / px * 2 * half / kx)
        choice = dict(ring=e.get('ring'), pt=(e['lat'], e['lon']) if e.get('lat') is not None else None)

        def draw():
            im = img.copy(); g = ImageDraw.Draw(im)
            for f in feet:
                g.line([to_px(*p) for p in f['ring']], fill=(255, 30, 30) if f['ring'] == choice['ring'] else (255, 220, 0), width=3 if f['ring'] == choice['ring'] else 1)
            if e.get('cam'):
                x, y = to_px(e['cam'][1], e['cam'][0]); g.ellipse([x - 6, y - 6, x + 6, y + 6], outline=(255, 0, 255), width=3)
            if choice['pt']:
                x, y = to_px(choice['pt'][1], choice['pt'][0]); g.line([x - 8, y, x + 8, y], fill=(0, 200, 255), width=3); g.line([x, y - 8, x, y + 8], fill=(0, 200, 255), width=3)
            ph = ImageTk.PhotoImage(im); cv.config(image=ph); cv.image = ph

        cv = tk.Label(d, cursor='crosshair'); cv.pack()
        ttk.Label(d, text=f'Rond violet = endroit de la photo. Clique dans un contour jaune pour choisir le bâtiment. ({credit})', wraplength=px).pack(fill='x', padx=6)

        def click(ev):
            la, lo = to_ll(ev.x, ev.y)
            choice['pt'] = (la, lo); choice['ring'] = None
            for f in feet:
                pts = P.local_xy(f['ring'], la, lo)
                if P.point_in(pts, 0, 0):
                    choice['ring'] = f['ring']; e['h_cad'] = f['h']; e['usage'] = f['usage']
                    cx = sum(p[0] for p in f['ring'][:-1]) / max(1, len(f['ring']) - 1); cy = sum(p[1] for p in f['ring'][:-1]) / max(1, len(f['ring']) - 1)
                    choice['pt'] = (cy, cx); break
            draw()
        cv.bind('<Button-1>', click)

        def ok():
            if not choice['pt']:
                d.destroy(); return
            e['lat'], e['lon'] = choice['pt']; e['ring'] = choice['ring']
            if e.get('plan'):
                e['plan'] = None; log('Position changée : le plan sera à refaire.')
            P.save_lib(lib); refresh(); d.destroy()
        bb = ttk.Frame(d); bb.pack(fill='x', pady=6)
        ttk.Button(bb, text='Valider', command=ok).pack(side='right', padx=6)
        ttk.Button(bb, text='Annuler', command=d.destroy).pack(side='right')
        draw(); d.transient(w); d.grab_set()

    def go():
        e = sel()
        if not e:
            return
        if not messagebox.askokcancel('Claude', f"Claude va regarder {len(e['photos'])} photo(s) et dessiner « {e.get('name') or 'ce bâtiment'} ».\n\n"
                                      'Coût prévu : environ 0,10 à 0,30 $ (pris sur tes crédits Anthropic). Continuer ?', parent=w):
            return
        key = load_config().get('claude_key', '')
        pbar.start(12)

        def work():
            try:
                D = P.Designer(key, net, log=lambda m: q.put(('log', m)))
                plan = D.run(e, progress=lambda s: q.put(('status', s + '…')))
                q.put(('done', f"Plan prêt : {len(plan['parts'])} pièces, {D.cost:.2f} $. Rendus dans {e['dossier']}"))
            except Exception as ex:
                q.put(('log', traceback.format_exc(limit=2)))
                q.put(('done', f'Échec : {ex}'))
        st['worker'] = threading.Thread(target=work, daemon=True); st['worker'].start(); refresh()

    def poll():
        try:
            while True:
                k, v = q.get_nowait()
                if k == 'log': log(v)
                elif k == 'status': status.config(text=v)
                elif k == 'done':
                    st['worker'] = None; pbar.stop(); status.config(text=v); P.save_lib(lib); refresh()
                    e = sel()
                    if e and e.get('dossier'):
                        f = os.path.join(e['dossier'], 'rendu-final.png')
                        if os.path.exists(f): open_path(f)
        except queue.Empty:
            pass
        if w.winfo_exists():
            w.after(150, poll)

    def delete():
        e = sel()
        if e and messagebox.askyesno('Supprimer', f"Retirer « {e.get('name') or 'ce bâtiment'} » de la liste ?", parent=w):
            lib.remove(e); P.save_lib(lib); refresh()

    addbtn.config(command=add); mapbtn.config(command=lambda: sel() and pick(sel())); gobtn.config(command=go)
    viewbtn.config(command=lambda: sel() and open_path(sel()['dossier'])); delbtn.config(command=delete)
    tv.bind('<<TreeviewSelect>>', lambda ev: buttons())
    refresh(); poll()
    return w
