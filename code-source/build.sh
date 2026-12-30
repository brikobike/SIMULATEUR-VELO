set -e
cd "$(dirname "$0")"
npx esbuild src/entree.js --bundle --minify --loader:.webp=dataurl --loader:.bin=binary --format=iife --target=es2020 --platform=browser --outfile=dist/app.js --log-level=warning
npx esbuild src/cafe.js --bundle --minify --loader:.webp=dataurl --format=iife --target=es2020 --platform=browser --outfile=dist/cafe.js --log-level=warning
npx esbuild src/piste.js --bundle --minify --loader:.webp=dataurl --loader:.bin=binary --format=iife --target=es2020 --platform=browser --outfile=dist/piste.js --log-level=warning
cp src/alertes-sw.js src/piste.html src/cafe.html src/index.html src/manifest.webmanifest src/icon-192.png src/icon-512.png dist/
# roches des calanques de Piana (tools/calanques/build.py), chargées seulement par les parcours qui y passent ; à publier à côté de app.js
cp src/assets/calanques.bin dist/
# décor réel pré-calculé (python3 tools/prep/build.py src/defaultRoute.js data/terrain.bin)
python3 -c "import base64;open('dist/data.js','w').write('window.TERRAIN_B64=\"'+base64.b64encode(open('data/terrain.bin','rb').read()).decode()+'\";\n')"
python3 -c "import base64;open('dist/data-ortho.js','w').write('window.ORTHO_B64=\"'+base64.b64encode(open('data/ortho.bin','rb').read()).decode()+'\";\n')"
ls -la dist
