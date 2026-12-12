#!/usr/bin/env bash
# PROPÓSITO: verificar los comentarios guía obligatorios (guía §13.4): cada .ts/.tsx bajo src/ (sin pruebas),
#   cada Dockerfile y docker-compose.yml deben tener la palabra PROPÓSITO: en sus primeras 30 líneas.
# CAPA: verificación de documentación (no forma parte de ningún servicio).
# SE CONECTA CON: services/*/src, frontend/src, los Dockerfile y docker-compose.yml.
# REQUISITOS: bash (Git Bash o WSL en Windows) y git.
# USO: bash scripts/check-guide-comments.sh            # todo el repositorio
#      bash scripts/check-guide-comments.sh services/payments-service frontend   # solo esas carpetas
set -euo pipefail
cd "$(dirname "$0")/.."
paths=("$@"); (( ${#paths[@]} )) || paths=(services frontend docker-compose.yml)

missing=0; total=0
while IFS= read -r file; do
  total=$((total + 1))
  head -n 30 "$file" | grep -q "PROPÓSITO:" || { echo "  ✘ sin PROPÓSITO: $file"; missing=$((missing + 1)); }
done < <(git ls-files -- "${paths[@]}" | grep -E '(/src/.*\.(ts|tsx)$|(^|/)Dockerfile$|^docker-compose\.yml$)' | grep -vE '\.(spec|test)\.tsx?$|/test/' | sort)

if (( missing > 0 )); then echo "✘ $missing de $total archivos no tienen el comentario guía PROPÓSITO:"; exit 1; fi
echo "✔ Los $total archivos tienen el comentario guía PROPÓSITO:"
