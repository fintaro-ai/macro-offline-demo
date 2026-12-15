# Running the workspace gateway next to a self-hosted instance

For operators who run Macro themselves and want the workspace shell
(`VITE_WORKSPACE_SHELL`) on it. The gateway is a small Bun service with a
SQLite file; Macro itself stays unchanged.

```
browser ──https──▶ reverse proxy (Caddy, or the Kubernetes Ingress)
                    /app, /auth, /dss, …   → Macro, as today
                    /workspace/*           → workspace-gateway:8080 (prefix kept)
workspace-gateway ──https──▶ MACRO_API_URL/auth, /dss   (with the caller's session)
```

Three things make it work:

1. **Same origin.** The web app calls `<origin>/workspace/…` with the
   signed-in user's cookie. The gateway answers no CORS preflights, so it must
   be served on the app's own origin, behind the same proxy.
2. **Prefix kept.** The gateway's routes start with `/workspace`; the proxy
   forwards the path unchanged (Caddy `handle`, not `handle_path`; no
   rewrite in the Ingress).
3. **A web bundle with the shell on.** The published web image has the shell
   off; you build one with it on (step 4).

## 1. Build the image

From the repository root, with Docker BuildKit (the default; it picks up
`docker/workspace-gateway.Dockerfile.dockerignore`):

```sh
docker build -f docker/workspace-gateway.Dockerfile \
  --build-arg GITHUB_PACKAGES_TOKEN= \
  -t registry.example.com/workspace-gateway:2026-12-15 .
docker push registry.example.com/workspace-gateway:2026-12-15
```

The image holds the whole checkout (the gateway imports pure modules of the
web app by relative path) and runs `bun src/server.ts` on port 8080.
`GITHUB_PACKAGES_TOKEN` only configures the private `@macro-inc` registry
scope; the current lockfile installs every `@macro-inc` package from the
workspace, so it can stay empty. If you ever set it, note that the Dockerfile
writes it into an image layer: do not push such an image anywhere public.

Tag with a date or commit, not `latest`, so a restart never changes the code.

## 2. Configuration

Read once at startup (`src/config.ts`); an invalid value stops the process
with the variable's name.

| Variable | Required | Value for a self-hosted instance |
| --- | --- | --- |
| `ENVIRONMENT` | yes | `prod`. `local` allows http URLs and a local-only tool (advancing an IT order by hand); never use it on a real instance. `dev` behaves like `prod`. |
| `PORT` | no | Listen port, default `8080`. |
| `MACRO_API_URL` | yes | Your instance's public origin, e.g. `https://macro.example.com`. The gateway calls `/auth/user/legacy_user_permissions`, `/auth/team`, `/dss/channels/get_or_create_dm` and `/dss/messages/channel/<id>` there. Must be https outside `local`. |
| `DATABASE_PATH` | yes | The SQLite file on a durable volume, e.g. `/data/workspace.sqlite`. |
| `OTEL_DEPLOYMENT_ENVIRONMENT` | yes outside `local` | Any name for traces, e.g. `self-hosted`. |
| `OTEL_EXPORTER_OTLP_TRACES_ENDPOINT` | no | An OTLP/HTTP traces endpoint; without it nothing is exported. |
| `BRAIN_API_URL` + `BRAIN_API_TOKEN` | no | Leave unset (see "Not connected"). |
| `SYNCLOGIN_API_URL` + `SYNCLOGIN_API_TOKEN` | no | Leave unset. |
| `PAPERCLIP_API_URL` + `PAPERCLIP_API_TOKEN` | no | Leave unset. |
| `SANDBOX_API_URL` + `SANDBOX_API_TOKEN` | no | Leave unset. |

Each `*_API_URL` needs its `*_API_TOKEN`; startup fails otherwise. Put tokens
in a secret store (compose `.env` with tight permissions, a Kubernetes
Secret), never in the image or a ConfigMap.

`MACRO_API_URL` must be reachable **from the gateway's container** under that
name with a certificate the container trusts. The compose self-host stack
gives Caddy a network alias for `MACRO_DOMAIN`, so this works inside the
compose network. With a private CA (`tls internal`, step-ca), mount the CA
certificate and set `NODE_EXTRA_CA_CERTS=/path/to/ca.crt`.

## 3a. Docker compose (next to `self-host/`)

`macroctl` only reads `docker-compose.yml`, so the gateway lives in a file of
its own in `self-host/`, `workspace-gateway.compose.yml`:

```yaml
services:
  workspace-gateway:
    image: registry.example.com/workspace-gateway:2026-12-15
    restart: unless-stopped
    environment:
      ENVIRONMENT: prod
      MACRO_API_URL: https://${MACRO_DOMAIN}
      DATABASE_PATH: /data/workspace.sqlite
      OTEL_DEPLOYMENT_ENVIRONMENT: self-hosted
    volumes:
      - workspace_gateway_data:/data
    networks:
      - services
    healthcheck:
      test: ["CMD", "bun", "-e", "process.exit((await fetch('http://localhost:8080/health')).ok ? 0 : 1)"]
      interval: 30s
      timeout: 10s
      retries: 3

volumes:
  workspace_gateway_data:
```

Route `/workspace` to it in `self-host/Caddyfile`, inside the
`{$MACRO_DOMAIN} { … }` site, next to the other routes:

```caddyfile
	handle /workspace/* {
		reverse_proxy workspace-gateway:8080
	}
```

Start it, then restart Caddy (its admin API is off, so it has no reload):

```sh
cd self-host
docker compose --env-file .env -f docker-compose.yml -f workspace-gateway.compose.yml up -d workspace-gateway
docker compose --env-file .env -f docker-compose.yml restart caddy
```

The Caddyfile is generated in the repository; keep your added block when you
update your checkout. Stop the gateway with the same two-file command before
`./macroctl down` or `destroy`, which only know `docker-compose.yml`.

## 3b. Kubernetes

Deploy into the instance's namespace (its NetworkPolicy admits pods of the
same namespace and the ingress namespace). One replica with `Recreate`: SQLite
allows one writer, and a `ReadWriteOnce` volume one pod.

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: workspace-gateway-data
spec:
  accessModes: [ReadWriteOnce]
  resources:
    requests:
      storage: 1Gi
---
apiVersion: apps/v1
kind: Deployment
metadata:
  name: workspace-gateway
spec:
  replicas: 1
  strategy:
    type: Recreate
  selector:
    matchLabels:
      app.kubernetes.io/name: workspace-gateway
  template:
    metadata:
      labels:
        app.kubernetes.io/name: workspace-gateway
    spec:
      containers:
        - name: workspace-gateway
          image: registry.example.com/workspace-gateway:2026-12-15
          ports:
            - containerPort: 8080
          env:
            - name: ENVIRONMENT
              value: prod
            - name: MACRO_API_URL
              value: https://macro.example.com
            - name: DATABASE_PATH
              value: /data/workspace.sqlite
            - name: OTEL_DEPLOYMENT_ENVIRONMENT
              value: self-hosted
          volumeMounts:
            - name: data
              mountPath: /data
          readinessProbe:
            httpGet:
              path: /health
              port: 8080
          livenessProbe:
            httpGet:
              path: /health
              port: 8080
            periodSeconds: 30
      volumes:
        - name: data
          persistentVolumeClaim:
            claimName: workspace-gateway-data
---
apiVersion: v1
kind: Service
metadata:
  name: workspace-gateway
spec:
  selector:
    app.kubernetes.io/name: workspace-gateway
  ports:
    - port: 8080
      targetPort: 8080
---
# A second Ingress on Macro's host: `/workspace` is a longer prefix than
# Macro's `/` rule, so the controller sends it here and everything else to
# Macro's edge. Use the same class and TLS secret as Macro's Ingress.
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: workspace-gateway
spec:
  ingressClassName: traefik
  tls:
    - hosts: [macro.example.com]
      secretName: macro-tls
  rules:
    - host: macro.example.com
      http:
        paths:
          - path: /workspace
            pathType: Prefix
            backend:
              service:
                name: workspace-gateway
                port:
                  number: 8080
```

Do not add a rewrite or strip-prefix middleware: the gateway expects
`/workspace/…`. If your cluster routes through an edge proxy of its own rather
than the Ingress, add the `/workspace` route there instead. The pod must
reach `MACRO_API_URL` under its public name (most clusters do; otherwise
resolve that name to the ingress controller inside the cluster).

## 4. Build the web app with the shell on

The flag is build-time. Build the bundle the way your instance builds it
today and add the two shell variables. For the compose self-host stack
(mirrors `.github/workflows/self-host-images.yml`):

```sh
bun install
cd apps/web
MODE=development NODE_ENV=production VITE_LOCAL_SERVERS=ALL VITE_LOCAL_BACKEND_ORIGIN=same-origin VITE_AI_EDITING_WORKER_URL=/ai-editing VITE_WORKSPACE_SHELL=true VITE_WORKSPACE_SHELL_NAME="Workplace" bun run --bun build
cd ../..
mkdir -p self-host/build/dist && cp -a apps/web/dist/. self-host/build/dist/
docker build -f self-host/images/Dockerfile.web --build-arg DIST_DIR=build/dist -t registry.example.com/macro-web:<MACRO_VERSION> self-host
docker push registry.example.com/macro-web:<MACRO_VERSION>
```

Then set `MACRO_IMAGE_WEB=registry.example.com/macro-web` in `self-host/.env`
and run `./macroctl up` (it pulls, so the image must be in a registry, tagged
with your `MACRO_VERSION`).

No gateway URL is configured: the web app's service table
(`SERVER_HOSTS['workspace-gateway']` in
`apps/web/src/lib/core/constant/servers.ts`) resolves to `<origin>/workspace`
in a `same-origin` bundle, which is why the proxy route above is all it needs.
`VITE_WORKSPACE_SHELL_NAME` is the wordmark in the sidebar. Without
`VITE_WORKSPACE_SHELL=true` the app is plain Macro and never calls the
gateway. On Kubernetes, the edge serves the bundle it was built with; build it
with the same variables.

## 5. Seed the person directory

Until SyncLogin is connected, the gateway only knows the people you load. A
signed-in Macro user without an entry gets 403 `Kein Arbeitsplatz-Profil`, and
the shell stays on Macro Home for them.

`people.json`:

```json
{
  "people": [
    {
      "macroUserId": "macro|someone@example.com",
      "tenant": "example",
      "personId": "p-0001",
      "name": "Muster",
      "vorname": "Alex",
      "titel": "IT",
      "abteilung": "IT",
      "rolle": "it-admin",
      "gruppen": ["it", "alle"],
      "rechtegruppen": ["mitarbeitende"],
      "farbe": "#2f6db3"
    }
  ],
  "dataAreas": { "example": [{ "id": "it", "label": "IT", "art": "abteilung" }] }
}
```

| Field | Meaning |
| --- | --- |
| `macroUserId` | The Macro user id: `userId` from `GET /auth/user/legacy_user_permissions` as that user (usually `macro|<email>`). |
| `tenant` | One name for the whole company; every person of it shares it. |
| `personId` | Opaque and stable; no `@` or `|` (store keys and traces use it). |
| `name`, `vorname` | Full name and first name, or `null`. For the signed-in person Macro's own name wins; colleagues in the team bar show `name`. |
| `titel`, `abteilung` | Job title and department, as shown. |
| `rolle` | `it-admin`, `mitarbeiter`, `hr` or `ausscheidend`. `it-admin` gets the IT level. |
| `gruppen` | Data areas the person sees (department ids, project ids, `alle`). |
| `rechtegruppen` | Rights groups until IT saves a rights state in the shell. |
| `farbe` | Avatar colour, `#rrggbb`. |
| `dataAreas` | Per tenant, the areas: `id`, `label`, `art` (`abteilung` or `projekt`). Optional. |

Enter people only, **never an agent teammate**. Macro's agent teammates are
ordinary `macro|…` users, and Macro's team list (`/auth/team`) does not say
which members are agents; the team bar keeps them out only because they are
not in the directory. An agent entered here shows as a colleague. (It still
cannot use the shell itself: the gateway refuses agent sessions.)

Load it into the running gateway (inserts or replaces by `macroUserId`, never
deletes; run it again after every change):

```sh
# compose, from self-host/
docker compose --env-file .env -f docker-compose.yml -f workspace-gateway.compose.yml cp people.json workspace-gateway:/data/people.json
docker compose --env-file .env -f docker-compose.yml -f workspace-gateway.compose.yml exec workspace-gateway bun run seed-people /data/people.json

# Kubernetes
kubectl cp people.json <pod>:/data/people.json
kubectl exec deploy/workspace-gateway -- bun run seed-people /data/people.json
```

It prints `Seeded N people and M data areas.` The file holds email addresses:
delete it from the volume afterwards.

## 6. Smoke test

```sh
curl https://macro.example.com/workspace/me
# 401 {"error":"Nicht angemeldet"}: routed to the gateway, no session

curl -H "Cookie: macro-access-token=<value>" https://macro.example.com/workspace/me
# 200 {"persona":{…},"startPage":…}  for a seeded user
# 403 {"error":"Kein Arbeitsplatz-Profil"}  signed in, not seeded
# 502 {"error":"Macro gerade nicht erreichbar"}  MACRO_API_URL unreachable from the gateway

curl -H "Cookie: macro-access-token=<value>" https://macro.example.com/workspace/team
# 200 {"mitglieder":[…],"agenten":[],"firmaEingerichtet":false,…}
```

`/health` (`{"ok":true}`) is not routed through the proxy; check it inside
the container (`docker compose … exec workspace-gateway bun -e
"console.log(await (await fetch('http://localhost:8080/health')).text())"`,
or the Kubernetes probes). Copy `macro-access-token` from the browser's
developer tools (Application → Cookies) while signed in. If the proxy route
is missing, `/workspace/me` answers what the proxy does for unknown paths:
`200 macro` (plain text) from the compose stack's Caddy, or a 404 or an HTML
page elsewhere. Only a JSON body comes from the gateway.

Then open the app: the sidebar shows the wordmark and the person's start
page, the team bar the seeded colleagues on the person's Macro team, and the
island rests with "Noch nicht eingerichtet".

## Not connected yet

The gateway serves the spec's group A itself: profile and start page
(`/me`), the workplace layout, tasks to colleagues (`/team/aufgabe`, posted
as a Macro direct message), dashboards with rule-based building, the
assistant room's history, delivery notes by hand, and the IT order and
price calculation.

Without Paperclip the frame's two reads still answer, so the shell looks
complete at rest:

- `GET /team`: the colleagues from the person's Macro team (only people the
  directory knows in the same tenant; the person left out, own department
  first, everyone shown as available), `agenten: []`,
  `firmaEingerichtet: false`. Members missing from `people.json` do not
  appear.
- `GET /insel`: an island at rest: no company, no agents, nothing running,
  nothing waiting (no knowledge approvals, no IT requests).

The same holds while `PAPERCLIP_API_URL` is set but its adapter does not
answer these reads yet (501). The request span records which case applied
(`workspace.paperclip`: `connected`, `not_connected`, `not_implemented`).

Everything else in groups B–E needs a system that has no adapter yet and
answers `503 {"error":"<System> ist nicht angebunden"}` after its access
check, the island's and team bar's actions included:

| Group | System | Routes that answer 503 |
| --- | --- | --- |
| B | Brain | knowledge search and net, proposals, assistant answers, dashboard tools (`/brain/*`, `/wissen*`, `/freigaben/wissen`, `POST /chat`, `/werkzeuge/*`) |
| C | SyncLogin | rights page and rights state (`/it/page/rights`, `/it/rechte`) |
| D | Paperclip | island actions (delegate, approve, close a request) and delegation to agents, chat rooms page, cockpit, workshop orders, the IT pages overview, CEO agent, team, approvals and setup (`POST /insel`, `/team/delegieren`, `/chat/*`, `/lage`, `POST /manufaktur`, `/it/page/{overview,ceo,team,approvals,setup}`, `/it/ceo`, `/it/agent`, `/it/freigaben`, `/it/einrichten`) |
| E | Sandbox control | the sandbox wall (`/sandbox`) |

So the frame (team bar with faces, island at rest), Macro's own areas,
tasks to colleagues, dashboards and delivery notes work; the agent pages
show their error, and an action on the island answers "nicht angebunden".
The demo-only routes (persona switch, demo fill and reset) answer 404.
Nothing is pushed: the shell polls. The README's "Not done yet" lists the
open questions per system.

## Security

- **HTTPS only.** Serve the app and `/workspace` over HTTPS on one origin;
  `ENVIRONMENT=prod` refuses http URLs for Macro and the systems.
- **No session of its own.** Every request is checked against Macro with the
  caller's cookie or bearer token; agents and unknown sessions get 401.
  Do not publish port 8080; only the proxy should reach it.
- **Tokens.** A system URL without its token stops startup. Keep tokens in
  secrets, rotate them with the system's owner.
- **Durable volume.** The SQLite file holds the directory, rights states,
  dashboards, tasks and orders. Put it on a persistent volume; an ephemeral
  container loses it. `macroctl backup` does not include it: back it up
  yourself: stop the gateway and copy `workspace.sqlite` with its `-wal` and
  `-shm` files off the volume, or run `sqlite3 workspace.sqlite ".backup
  copy.sqlite"` on a host that has `sqlite3` (the image does not).
- **Personal data.** The directory holds names and Macro user ids (emails).
  Traces carry only the opaque `personId`.
