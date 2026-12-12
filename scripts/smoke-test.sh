#!/usr/bin/env bash
# PROPÓSITO: prueba de humo de la Entrega 2 (guía §14.5). Contra el sistema levantado (docker compose up,
#   o los servicios en local) recorre el flujo completo a través del api-gateway y se detiene con un
#   mensaje claro en el primer paso que no cumpla:
#   login → dominio no institucional → catálogo → /internal oculto → carrito → checkout (baja el stock)
#   → pago rechazado (402) → pago aprobado (201, pedido PAID) → doble pago (409 ORDER_ALREADY_PAID).
# CAPA: verificación de integración (no forma parte de ningún servicio).
# SE CONECTA CON: api-gateway (http://localhost:8080/api por defecto) y, por medio de él, con
#   users-service, catalog-service, orders-service y payments-service.
# REQUISITOS: bash (Git Bash o WSL en Windows), curl y node. Para leer JSON se usa node en lugar de jq
#   porque node ya es requisito del proyecto y jq no viene instalado en Windows.
# USO:
#   bash scripts/smoke-test.sh
#   API_URL=http://localhost:8080/api SMOKE_EMAIL=... SMOKE_PASSWORD=... bash scripts/smoke-test.sh
# Las credenciales por defecto son las del usuario de ejemplo (seed) de desarrollo; NO son reales.
set -euo pipefail

API_URL="${API_URL:-http://localhost:8080/api}"
SMOKE_EMAIL="${SMOKE_EMAIL:-ana.gomez@correounivalle.edu.co}"
SMOKE_PASSWORD="${SMOKE_PASSWORD:-Univalle2026*}"
BODY_FILE="$(mktemp)"
trap 'rm -f "$BODY_FILE"' EXIT
STEP=0

ok()   { echo "  ✔ $1"; }
fail() { echo "  ✘ PASO $STEP FALLÓ: $1" >&2; echo "    Respuesta: $(head -c 400 "$BODY_FILE")" >&2; exit 1; }
step() { STEP=$((STEP + 1)); echo "[$STEP] $1"; }

# request MÉTODO RUTA [JSON] → imprime el código HTTP y deja el cuerpo en $BODY_FILE
request() {
  local args=(-s -o "$BODY_FILE" -w '%{http_code}' -X "$1" "$API_URL$2" -H 'Content-Type: application/json')
  [[ -n "${TOKEN:-}" ]] && args+=(-H "Authorization: Bearer $TOKEN")
  [[ $# -ge 3 ]] && args+=(--data "$3")
  curl "${args[@]}" || echo 000
}

# json EXPRESIÓN → evalúa una expresión JS sobre el cuerpo (variable b). Ej.: json 'b.items[0].id'
json() { node -e "const b=JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'));const v=($1);process.stdout.write(v===undefined||v===null?'':String(v))" "$BODY_FILE"; }

expect() { [[ "$1" == "$2" ]] || fail "se esperaba HTTP $2 y llegó $1"; }

echo "Smoke test contra $API_URL"

step "Login con un usuario institucional (STUDENT)"
code=$(request POST /auth/login "{\"email\":\"$SMOKE_EMAIL\",\"password\":\"$SMOKE_PASSWORD\"}")
expect "$code" 200
TOKEN=$(json 'b.accessToken'); [[ -n "$TOKEN" ]] || fail "la respuesta no trae accessToken"
ok "token recibido"

step "Login con un correo @gmail.com → 400"
saved="$TOKEN"; TOKEN=""
code=$(request POST /auth/login '{"email":"ana@gmail.com","password":"Univalle2026*"}')
TOKEN="$saved"
expect "$code" 400; ok "rechazado ($(json 'b.code'))"

step "GET /catalog/products → 200 y al menos 1 producto con stock"
code=$(request GET '/catalog/products?limit=50')
expect "$code" 200
PRODUCT_ID=$(json 'b.items.find(p=>p.stock>0)?.id')
[[ -n "$PRODUCT_ID" ]] || fail "no hay productos con stock en el catálogo"
ok "$(json 'b.total') productos; se usa $PRODUCT_ID"

step "GET /internal/products → 404 (las rutas internas no se exponen)"
code=$(request GET /internal/products)
expect "$code" 404; ok "no expuesto"

step "Vaciar el carrito y agregar 1 unidad → 200"
request DELETE /orders/cart >/dev/null
code=$(request POST /orders/cart/items "{\"productId\":\"$PRODUCT_ID\",\"quantity\":1}")
expect "$code" 200; ok "carrito con $(json 'b.itemCount') unidad(es)"

step "Checkout → 201 y el stock baja en 1"
request GET "/catalog/products/$PRODUCT_ID" >/dev/null; STOCK_BEFORE=$(json 'b.stock')
code=$(request POST /orders/checkout '{"deliveryMethod":"PICKUP_ON_CAMPUS"}')
expect "$code" 201
ORDER_ID=$(json 'b.id'); ORDER_NUMBER=$(json 'b.orderNumber')
request GET "/catalog/products/$PRODUCT_ID" >/dev/null; STOCK_AFTER=$(json 'b.stock')
[[ "$STOCK_AFTER" -eq $((STOCK_BEFORE - 1)) ]] || fail "el stock pasó de $STOCK_BEFORE a $STOCK_AFTER (se esperaba -1)"
ok "pedido $ORDER_NUMBER; stock $STOCK_BEFORE → $STOCK_AFTER"

card() { echo "{\"orderId\":\"$ORDER_ID\",\"method\":\"CARD\",\"card\":{\"holderName\":\"PRUEBA SMOKE\",\"number\":\"$1\",\"expMonth\":12,\"expYear\":2030,\"cvv\":\"123\"}}"; }

step "Pagar con 4000 0000 0000 0002 → 402 y el pedido sigue PENDING_PAYMENT"
code=$(request POST /payments "$(card 4000000000000002)")
expect "$code" 402
request GET "/orders/$ORDER_ID" >/dev/null
[[ "$(json 'b.status')" == "PENDING_PAYMENT" ]] || fail "el pedido quedó en $(json 'b.status')"
ok "rechazado; pedido pendiente"

step "Pagar con 4242 4242 4242 4242 → 201 APPROVED y el pedido queda PAID"
code=$(request POST /payments "$(card 4242424242424242)")
expect "$code" 201
[[ "$(json 'b.status')" == "APPROVED" ]] || fail "estado del pago: $(json 'b.status')"
REFERENCE=$(json 'b.reference')
request GET "/orders/$ORDER_ID" >/dev/null
[[ "$(json 'b.status')" == "PAID" ]] || fail "el pedido quedó en $(json 'b.status')"
ok "pago $REFERENCE aprobado; pedido PAID"

step "Pagar otra vez el mismo pedido → 409 ORDER_ALREADY_PAID"
code=$(request POST /payments "$(card 4242424242424242)")
expect "$code" 409
[[ "$(json 'b.code')" == "ORDER_ALREADY_PAID" ]] || fail "código: $(json 'b.code')"
ok "doble cobro bloqueado"

echo "Smoke test OK: $STEP pasos verificados."
