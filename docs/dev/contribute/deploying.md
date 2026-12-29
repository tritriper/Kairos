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

Everything is in the volume, in `kairos.db`. Fetched data comes back by itself; tokens, imported
files, people, and what they keep (favourites, notes, radar) do not.
