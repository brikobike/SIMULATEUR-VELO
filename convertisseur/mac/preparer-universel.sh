#!/bin/bash
# Installe les bibliothèques en version universelle (Intel + Apple Silicon) dans le Python courant (python.org, universel).
# numpy, pillow et cffi n'existent qu'en deux moitiés séparées : on les fusionne avec delocate.
set -euo pipefail
cd "$(dirname "$0")"
T=$(mktemp -d); mkdir "$T/x" "$T/a" "$T/u"
python3 -m pip install --quiet delocate
REQ=$(grep -E '^(numpy|pillow|cffi)==' requirements-mac.txt)
python3 -m pip download --quiet --no-deps --only-binary=:all: --python-version 3.12 \
  --platform macosx_10_15_x86_64 --platform macosx_10_13_x86_64 -d "$T/x" $REQ
python3 -m pip download --quiet --no-deps --only-binary=:all: --python-version 3.12 \
  --platform macosx_11_0_arm64 -d "$T/a" $REQ
for w in "$T"/x/*.whl; do
  n=$(basename "$w" | cut -d- -f1)
  delocate-merge "$w" "$T"/a/"$n"-*.whl -w "$T/u"
done
ls "$T/u"
python3 -m pip install --force-reinstall --no-deps "$T"/u/*.whl
python3 -m pip install -r requirements-mac.txt pyinstaller
# tkdnd (glisser-déposer) : un fichier par processeur, chacun dans son dossier. PyInstaller exige que chaque fichier
# contienne les deux : on ajoute l'autre moitié, qui n'est jamais chargée.
D=$(python3 -c "import tkinterdnd2,os;print(os.path.join(os.path.dirname(tkinterdnd2.__file__),'tkdnd'))")
find "$D" -mindepth 1 -maxdepth 1 ! -name osx-arm64 ! -name osx-x64 -exec rm -rf {} +
A=$(ls "$D"/osx-arm64/*.dylib); X=$(ls "$D"/osx-x64/*.dylib)
lipo "$A" -thin arm64 -output "$T/a.dylib" 2>/dev/null || cp "$A" "$T/a.dylib"
lipo "$X" -thin x86_64 -output "$T/x.dylib" 2>/dev/null || cp "$X" "$T/x.dylib"
lipo -create "$T/a.dylib" "$T/x.dylib" -output "$A"
cp "$A" "$X"
lipo -archs "$A" "$X" 2>/dev/null || lipo -archs "$X"
