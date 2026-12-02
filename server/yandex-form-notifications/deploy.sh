#!/bin/bash
set -euo pipefail
stage=/root/levmich-form-notifications-release
install -d -m 0755 /opt/levmich-form-notifications
install -m 0644 "$stage/app.py" /opt/levmich-form-notifications/app.py
install -m 0600 "$stage/forms-webhook.env" /etc/levmich-form-notifications.env
install -m 0644 "$stage/levmich-form-notifications.service" /etc/systemd/system/
systemd-analyze verify /etc/systemd/system/levmich-form-notifications.service
systemctl daemon-reload
systemctl enable --now levmich-form-notifications
systemctl restart levmich-form-notifications
python3 - <<'PY'
from pathlib import Path
import re,shutil,subprocess,time
p=Path('/etc/caddy/Caddyfile')
s=p.read_text()
pattern=r'^93-123-84-71\.sslip\.io \{\n'
assert len(re.findall(pattern,s,re.M))==1
route='  handle /form-notification/* {\n    reverse_proxy 127.0.0.1:4183\n  }\n'
if route not in s:
 candidate=p.with_name('Caddyfile.notification-candidate')
 candidate.write_text(re.sub(pattern,lambda m:m[0]+'\n'+route,s,count=1,flags=re.M))
 subprocess.run(['caddy','validate','--config',str(candidate),'--adapter','caddyfile'],check=True)
 backup=p.with_name('Caddyfile.before-notifications-'+str(int(time.time())))
 shutil.copy2(p,backup)
 candidate.replace(p)
 try:subprocess.run(['systemctl','reload','caddy'],check=True)
 except subprocess.CalledProcessError:
  shutil.copy2(backup,p)
  subprocess.run(['systemctl','reload','caddy'],check=True)
  raise
PY
systemctl is-active levmich-form-notifications caddy levmich-web-brief levmich-case-likes
