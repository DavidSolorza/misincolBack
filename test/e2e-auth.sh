#!/usr/bin/env bash
# Pruebas E2E del backend Misincol (auth de 2 clases + permisos + seguridad).
# No crea equipos ni usuarios (evita enviar correos reales).
B=${B:-https://misincol-api.servidor.blog/api}
COORD_USER=hudisapastos@misincol.org; COORD_PASS=admin2026
TEAM=team-1794669236596; LEADER_PIN=Pastos2026
pass=0; fail=0
ok(){ if [ "$2" = "$3" ]; then echo "  ✅ $1 ($3)"; pass=$((pass+1)); else echo "  ❌ $1 (esperado $2, obtuvo $3)"; fail=$((fail+1)); fi; }
login(){ curl -s -XPOST $B/auth/login -H 'Content-Type: application/json' -d "{\"identifier\":\"$1\",\"pin\":\"$2\"}"; }
field(){ python3 -c "import sys,json;d=json.load(sys.stdin);print(eval('d'+sys.argv[1]))" "$1" 2>/dev/null; }
code(){ curl -s -o /dev/null -w %{http_code} "$@"; }

echo "== 1. Login: dos clases, dos vistas"
R=$(login $COORD_USER $COORD_PASS); CT=$(echo "$R"|field "['token']")
ok "Coordinador -> accessType" COORDINADOR "$(echo "$R"|field "['accessType']")"
ok "Coordinador -> view" ADMIN_DASHBOARD "$(echo "$R"|field "['view']")"
ok "Coordinador -> isCoordinator" True "$(echo "$R"|field "['user']['isCoordinator']")"
R=$(login $COORD_USER $LEADER_PIN); LT=$(echo "$R"|field "['token']")
ok "Líder (PIN) -> accessType" LIDER "$(echo "$R"|field "['accessType']")"
ok "Líder (PIN) -> view" TEAM_VIEW "$(echo "$R"|field "['view']")"
ok "Líder (PIN) -> teamId" $TEAM "$(echo "$R"|field "['user']['teamId']")"
ok "Líder (PIN) -> isCoordinator" False "$(echo "$R"|field "['user']['isCoordinator']")"
ok "Líder PIN en minúsculas -> LIDER" LIDER "$(login $COORD_USER pastos2026|field "['accessType']")"
ok "ID de equipo + PIN -> LIDER" LIDER "$(login $TEAM $LEADER_PIN|field "['accessType']")"
ok "ID de equipo + clave coordinador -> rechazado" 401 "$(code -XPOST $B/auth/login -H 'Content-Type: application/json' -d "{\"identifier\":\"$TEAM\",\"pin\":\"$COORD_PASS\"}")"
ok "Contraseña incorrecta -> 401" 401 "$(code -XPOST $B/auth/login -H 'Content-Type: application/json' -d "{\"identifier\":\"$COORD_USER\",\"pin\":\"xxx\"}")"
ok "Usuario inexistente -> 401" 401 "$(code -XPOST $B/auth/login -H 'Content-Type: application/json' -d '{"identifier":"nadie@x.org","pin":"x"}')"
ok "Login vacío -> 400" 400 "$(code -XPOST $B/auth/login -H 'Content-Type: application/json' -d '{}')"

echo "== 2. Sin token / token falso"
for p in teams users objectives activities security/matrix notifications audit/logs; do ok "Sin token GET /$p" 401 "$(code $B/$p)"; done
FAKE=$(python3 -c "import hmac,hashlib,base64,json;e=lambda b:base64.urlsafe_b64encode(b).rstrip(b'=').decode();h=e(json.dumps({'alg':'HS256','typ':'JWT'}).encode());p=e(json.dumps({'sub':'x','role':'ROLE_NACIONAL'}).encode());s=e(hmac.new(b'misincol_jwt_super_secret_key_2026',(h+'.'+p).encode(),hashlib.sha256).digest());print(h+'.'+p+'.'+s)")
ok "Token firmado con el secreto viejo -> 401" 401 "$(code -H "Authorization: Bearer $FAKE" $B/teams)"
ok "Health público" 200 "$(code $B/health)"

echo "== 3. Coordinador (dashboard administrativo)"
for p in teams users objectives activities security/matrix notifications notifications/mail-status teams/summary/kpis audit/logs teams/$TEAM; do ok "Coord GET /$p" 200 "$(code -H "Authorization: Bearer $CT" $B/$p)"; done

echo "== 4. Líder (vista del equipo)"
for p in teams objectives activities notifications teams/$TEAM teams/$TEAM/budget-summary users; do ok "Líder GET /$p" 200 "$(code -H "Authorization: Bearer $LT" $B/$p)"; done
N=$(curl -s -H "Authorization: Bearer $LT" $B/teams | python3 -c "import sys,json;d=json.load(sys.stdin);print(all(t['id']=='$TEAM' for t in d) and len(d))")
ok "Líder solo ve su equipo en /teams" 1 "$N"
ok "Líder GET /teams/otro-equipo -> 403" 403 "$(code -H "Authorization: Bearer $LT" $B/teams/team-otro)"
ok "Líder GET /users?teamId=otro -> solo su equipo" True "$(curl -s -H "Authorization: Bearer $LT" "$B/users?teamId=team-otro" | python3 -c "import sys,json;print(all(u.get('teamId')=='$TEAM' for u in json.load(sys.stdin)))")"

echo "== 5. Líder NO puede hacer acciones de coordinador"
J='-H Content-Type:application/json'
ok "Líder POST /teams -> 403" 403 "$(code -XPOST $J -H "Authorization: Bearer $LT" $B/teams -d '{}')"
ok "Líder DELETE /teams/$TEAM -> 403" 403 "$(code -XDELETE -H "Authorization: Bearer $LT" $B/teams/$TEAM)"
ok "Líder POST /users -> 403" 403 "$(code -XPOST $J -H "Authorization: Bearer $LT" $B/users -d '{}')"
ok "Líder POST /teams/reset-database -> 403" 403 "$(code -XPOST -H "Authorization: Bearer $LT" $B/teams/reset-database)"
ok "Líder PUT /security/matrix -> 403" 403 "$(code -XPUT $J -H "Authorization: Bearer $LT" $B/security/matrix -d '{}')"
ok "Líder POST /security/users/sync -> 403" 403 "$(code -XPOST $J -H "Authorization: Bearer $LT" $B/security/users/sync -d '{}')"
ok "Líder POST /notifications/test-mail -> 403" 403 "$(code -XPOST $J -H "Authorization: Bearer $LT" $B/notifications/test-mail -d '{}')"
ok "Líder POST /notifications/team-created -> 403" 403 "$(code -XPOST $J -H "Authorization: Bearer $LT" $B/notifications/team-created -d '{}')"
ok "Líder GET /audit/logs -> 403" 403 "$(code -H "Authorization: Bearer $LT" $B/audit/logs)"

echo "== 6. Validación (sin crear nada)"
ok "Coord POST /teams con campos extra -> 400" 400 "$(code -XPOST $J -H "Authorization: Bearer $CT" $B/teams -d '{"id":"x","slug":"y"}')"

echo; echo "RESULTADO: $pass OK, $fail fallidas"
