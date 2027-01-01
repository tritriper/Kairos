---
title: Deploying
description: Run Kairos on a Kubernetes cluster for the first time.
sidebar:
  order: 5
---

One container, one volume, one secret, one address in HTTPS. The real manifests live in the infra repository; this is the
shape they need. Replace `kairos.example.org`, the version, and what depends on the cluster (ingress class, certificate
issuer, storage class).

## The secret

Created once, by hand, never in Git:

```sh
kubectl create namespace kairos
kubectl -n kairos create secret generic kairos \
  --from-literal=KAIROS_SECRET_KEY="$(openssl rand -base64 32)" \
  --from-literal=KAIROS_MAINTAINER_CODE='your own code, 12 characters or more'
```

`KAIROS_SECRET_KEY` encrypts the tokens. If it is lost, they must be pasted again and everyone types their code
again. Changing the code closes the maintainer's sessions only. The other people get their codes on the *Personnes* page.
Restart the pod after a change: `kubectl -n kairos rollout restart deployment kairos`.

## The manifest

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata: { name: kairos, namespace: kairos }
spec:
  accessModes: [ReadWriteOnce]
  resources: { requests: { storage: 5Gi } }
---
apiVersion: apps/v1
kind: Deployment
metadata: { name: kairos, namespace: kairos }
spec:
  # SQLite has a single writer: never two pods, even during an update.
  replicas: 1
  strategy: { type: Recreate }
  selector: { matchLabels: { app: kairos } }
  template:
    metadata: { labels: { app: kairos } }
    spec:
      automountServiceAccountToken: false
      securityContext: { runAsNonRoot: true, runAsUser: 1000, runAsGroup: 1000, fsGroup: 1000 }
      containers:
        - name: kairos
          image: ghcr.io/tritriper/kairos:X.Y.Z
          ports: [{ containerPort: 3000 }]
          envFrom: [{ secretRef: { name: kairos } }]
          volumeMounts: [{ name: data, mountPath: /data }]
          readinessProbe: { httpGet: { path: /healthz, port: 3000 } }
          livenessProbe: { httpGet: { path: /healthz, port: 3000 }, periodSeconds: 30, failureThreshold: 5 }
          resources: { requests: { cpu: 50m, memory: 128Mi }, limits: { memory: 1Gi } }
          securityContext:
            allowPrivilegeEscalation: false
            readOnlyRootFilesystem: true
            capabilities: { drop: [ALL] }
      volumes:
        - name: data
          persistentVolumeClaim: { claimName: kairos }
---
apiVersion: v1
kind: Service
metadata: { name: kairos, namespace: kairos }
spec:
  selector: { app: kairos }
  ports: [{ port: 80, targetPort: 3000 }]
---
apiVersion: networking.k8s.io/v1
kind: Ingress
metadata:
  name: kairos
  namespace: kairos
  annotations:
    cert-manager.io/cluster-issuer: letsencrypt
    # ingress-nginx refuses files over 1 MB by default: imports need more.
    nginx.ingress.kubernetes.io/proxy-body-size: 1g
    nginx.ingress.kubernetes.io/proxy-request-buffering: 'off'
spec:
  ingressClassName: nginx
  tls: [{ hosts: [kairos.example.org], secretName: kairos-tls }]
  rules:
    - host: kairos.example.org
      http:
        paths: [{ path: /, pathType: Prefix, backend: { service: { name: kairos, port: { number: 80 } } } }]
```

The volume may be on a network (NFS): see [ADR 0019](../../adr/0019-network-volume-and-backups/). Then the backup below matters
even more.

HTTPS is required: the session cookie is not sent without it. The pod needs outbound HTTPS to reach the sources.

## The image

GHCR creates a new package as private. Either make it public once (package page → *Package settings* → *Change
visibility*; it holds no data and no secret), or give the cluster an `imagePullSecret`.

## Check

```sh
kubectl -n kairos rollout status deployment kairos
curl https://kairos.example.org/healthz    # ok
```

Then open the site, enter the code, and touch « Tester » on a source.

## Back up

Everything is in the volume, in `kairos.db`. Fetched data comes back by itself; tokens, imported files, people, and what
they keep (favourites, notes, radar) do not. The streets of the map are beside it, in `streets/`: about 320 MB, twice that while
they are renewed. No need to save them, one button fetches them again.

Once a day, after 14:00 UTC, the server writes a checked copy in `backups/`, on the same volume: `kairos-1.db` on Monday to
`kairos-7.db` on Sunday, each replaced a week later. The log says `backup: kairos-1.db written`, or `backup: failed` and why.

In production, an init container also writes `avant-X.Y.Z.db` there before a new version opens the database, and keeps the last
three. To restore one, follow the steps below with that file.

These copies do not survive the volume: send them elsewhere every day, for example with a `CronJob` that mounts the volume
read-only on the same machine. Take only `kairos-[1-7].db`, never `kairos.db` itself while the server runs. A copy holds
personal notes and encrypted tokens: keep it private, and keep `KAIROS_SECRET_KEY` somewhere else.

## Restore

1. Stop the server and wait until its pod is gone.
2. In the volume, move `kairos.db` aside, with `kairos.db-journal` and `kairos.db-wal` if they exist: SQLite would apply
   them to the restored copy.
3. Copy the chosen `kairos-N.db` to `kairos.db`, owned by user 1000.
4. Start the server. With the same `KAIROS_SECRET_KEY`, the tokens still work.
5. Open *Personnes*: the codes are those of the day of the copy. **A code taken back or replaced since then works again**:
   take it back once more. Someone added since then is gone, and what they kept on their phone does not come back.

For everyone else, the phone sends back what it kept since that copy the next time it opens the site.
