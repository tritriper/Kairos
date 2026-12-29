#!/usr/bin/env bash
# Starts an image as the cluster does (read-only, not root) and waits for its health check.
set -euo pipefail
image=$1
id=$(docker run -d --read-only --user 1000:1000 --tmpfs /data:uid=1000 -p 127.0.0.1::3000 \
  -e KAIROS_SECRET_KEY="$(openssl rand -base64 32)" -e KAIROS_MAINTAINER_CODE="$(openssl rand -hex 12)" "$image")
trap 'docker rm -f "$id" >/dev/null' EXIT
url="http://$(docker port "$id" 3000 | head -1)"
for _ in $(seq 20); do
  if curl -fsS "$url/healthz" 2>/dev/null; then
    curl -fsS "$url/" | grep -q '<title>Kairos</title>' && echo " $image starts and serves the page" && exit 0
  fi
  sleep 0.5
done
docker logs "$id"
exit 1
