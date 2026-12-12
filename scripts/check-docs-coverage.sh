#!/usr/bin/env bash
# PROPÓSITO: verificar que docs/EJECUCION_Y_ARQUITECTURA.md explica TODOS los archivos de código (guía §14.3).
#   Lista cada .ts/.tsx bajo src/ de cada servicio y del frontend (sin pruebas) y falla si alguno no aparece
#   mencionado en el documento por su ruta relativa al servicio (por ejemplo `src/main.ts`).
# CAPA: verificación de documentación (no forma parte de ningún servicio).
# SE CONECTA CON: docs/EJECUCION_Y_ARQUITECTURA.md (sección 10) y los archivos de services/*/src y frontend/src.
# REQUISITOS: bash (Git Bash o WSL en Windows) y git.
# USO: bash scripts/check-docs-coverage.sh
set -euo pipefail
cd "$(dirname "$0")/.."
DOC="docs/EJECUCION_Y_ARQUITECTURA.md"
[[ -f "$DOC" ]] || { echo "✘ No existe $DOC"; exit 1; }

missing=0; total=0
while IFS= read -r file; do
  total=$((total + 1))
  relative="${file#services/*/}"; relative="${relative#frontend/}"     # ruta desde la carpeta del servicio
  service="$(echo "$file" | cut -d/ -f1-2)"; [[ "$file" == frontend/* ]] && service="frontend"
  # La tabla de cada servicio vive bajo su encabezado "### <servicio>": se busca la ruta en esa sección.
  section="$(awk -v s="### $service" '$0==s{on=1;next} /^### /{on=0} on' "$DOC")"
  if ! grep -qF "\`$relative\`" <<<"$section"; then
    echo "  ✘ falta en el documento: $file"; missing=$((missing + 1))
  fi
done < <(git ls-files 'services/*/src/**' 'frontend/src/**' | grep -E '\.(ts|tsx)$' | grep -vE '\.(spec|test)\.tsx?$' | sort)

if (( missing > 0 )); then echo "✘ $missing de $total archivos no están documentados en $DOC"; exit 1; fi
echo "✔ Los $total archivos .ts/.tsx están documentados en $DOC"
