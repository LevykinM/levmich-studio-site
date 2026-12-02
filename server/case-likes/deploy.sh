#!/bin/bash
set -euo pipefail
source_dir=$(cd -- "$(dirname -- "$0")" && pwd)
install -d -m 0755 /opt/levmich-case-likes
install -m 0644 "$source_dir/app.py" "$source_dir/initial-counts.json" /opt/levmich-case-likes/
install -m 0644 "$source_dir/levmich-case-likes.service" /etc/systemd/system/
systemd-analyze verify /etc/systemd/system/levmich-case-likes.service
systemctl daemon-reload
systemctl enable --now levmich-case-likes
systemctl restart levmich-case-likes
for attempt in {1..10}; do
  if curl --fail --silent -H 'Origin: https://levmich.studio' http://127.0.0.1:4182/case-likes >/dev/null; then break; fi
  sleep 1
done
curl --fail --silent -H 'Origin: https://levmich.studio' http://127.0.0.1:4182/case-likes
python3 - <<'PY'
from pathlib import Path
import subprocess
import shutil
import time
import re
p=Path('/etc/caddy/Caddyfile')
s=p.read_text()
marker=r'^93-123-84-71\.sslip\.io \{\n'
assert len(re.findall(marker,s,re.M))==1
route='  handle /case-likes {\n    reverse_proxy 127.0.0.1:4182\n  }\n'
if route not in s:
 candidate=p.with_name('Caddyfile.likes-candidate')
 candidate.write_text(re.sub(marker,lambda m:m[0]+'\n'+route,s,count=1,flags=re.M))
 subprocess.run(['caddy','validate','--config',str(candidate),'--adapter','caddyfile'],check=True)
 backup=p.with_name('Caddyfile.before-likes-'+str(int(time.time())))
 shutil.copy2(p,backup)
 candidate.replace(p)
 try:
  subprocess.run(['systemctl','reload','caddy'],check=True)
 except subprocess.CalledProcessError:
  shutil.copy2(backup,p)
  subprocess.run(['systemctl','reload','caddy'],check=True)
  raise
PY
systemctl is-active caddy levmich-case-likes levmich-web-brief
