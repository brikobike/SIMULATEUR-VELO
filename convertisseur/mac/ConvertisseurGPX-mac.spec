# Appli Mac du convertisseur (PyInstaller), universelle Intel + Apple Silicon. Voir .github/workflows/convertisseur-mac.yml
import os, sys
from PyInstaller.utils.hooks import collect_all
ICI = SPECPATH
RACINE = os.path.dirname(ICI)
sys.path.insert(0, RACINE)
from simvelo import VERSION
IDENTITE = os.environ.get('SIGN_ID') or None
DROITS = os.path.join(ICI, 'entitlements.plist') if IDENTITE else None

datas, binaries, hidden = collect_all('tkinterdnd2')
a = Analysis([os.path.join(RACINE, 'ConvertisseurGPX.py')], pathex=[RACINE], binaries=binaries,
             datas=datas, hiddenimports=hidden)
pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, exclude_binaries=True, name='ConvertisseurGPX', console=False, target_arch='universal2',
          codesign_identity=IDENTITE, entitlements_file=DROITS)
coll = COLLECT(exe, a.binaries, a.datas, name='ConvertisseurGPX')
DOSSIERS = 'Le convertisseur lit votre fichier GPX et enregistre le parcours converti à côté.'
app = BUNDLE(coll, name='Convertisseur GPX.app', icon=os.path.join(ICI, 'icone.icns'),
             bundle_identifier='com.brikobike.convertisseurgpx', version=VERSION,
             info_plist={
                 'CFBundleDisplayName': 'Convertisseur GPX',
                 'CFBundleVersion': VERSION,
                 'NSHumanReadableCopyright': '© 2026 BRIKO-RIDE ULTRA. Tous droits réservés.',
                 'CFBundleDevelopmentRegion': 'fr',
                 'CFBundleLocalizations': ['fr', 'en', 'de', 'it', 'es'],
                 'LSMinimumSystemVersion': '11.0',
                 'LSApplicationCategoryType': 'public.app-category.sports',
                 'NSHighResolutionCapable': True,
                 'NSRequiresAquaSystemAppearance': True,     # fenêtre toujours claire (couleurs fixes)
                 'LSAppNapIsDisabled': True,                 # pas de ralentissement fenêtre cachée
                 'NSDownloadsFolderUsageDescription': DOSSIERS,
                 'NSDesktopFolderUsageDescription': DOSSIERS,
                 'NSDocumentsFolderUsageDescription': DOSSIERS,
                 'CFBundleDocumentTypes': [{
                     'CFBundleTypeName': 'Parcours GPS', 'CFBundleTypeRole': 'Viewer', 'LSHandlerRank': 'Alternate',
                     'CFBundleTypeExtensions': ['gpx', 'tcx'],
                 }],
             })
