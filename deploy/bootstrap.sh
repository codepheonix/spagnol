#!/usr/bin/env bash
# Prepares a fresh Ubuntu 24.04 server for iGerald. Safe to run again: it never replaces an existing secret.
#   bootstrap.sh <domain> <database pooler host> <database project ref>
# It opens 22, 80 and 443 only, creates the folders, the random secrets (here, never shown) and the timers.
# It prints one line starting with VERIFIER: the database can check the new password with it, but nobody can log in with it.
set -euo pipefail
umask 077
DOMAIN="${1:?domain}"; POOLER="${2:?pooler host}"; REF="${3:?project ref}"; DBROLE="${4:-sm_vps}"
[[ "$DOMAIN" =~ ^[a-z0-9.-]+$ && "$POOLER" =~ ^[a-z0-9.-]+$ && "$REF" =~ ^[a-z0-9]+$ && "$DBROLE" =~ ^[a-z_]+$ ]] || { echo "unexpected characters"; exit 2; }
[ "$(id -u)" = 0 ] || { echo "run as root"; exit 1; }
. /etc/os-release; [ "$VERSION_ID" = 24.04 ] || { echo "this is written for Ubuntu 24.04, not $VERSION_ID"; exit 1; }
HERE="$(dirname "$(readlink -f "$0")")"; export DEBIAN_FRONTEND=noninteractive NEEDRESTART_MODE=a
step() { echo "== $*"; }

step "updates and packages"
apt-get update -q; apt-get -yq -o Dpkg::Options::=--force-confold upgrade >/var/log/igerald-bootstrap.log 2>&1
apt-get install -yq ca-certificates curl gnupg jq zstd age ufw fail2ban unattended-upgrades chrony openssl logrotate python3 openssh-server >>/var/log/igerald-bootstrap.log 2>&1
timedatectl set-timezone Etc/UTC; systemctl enable --now chrony >/dev/null 2>&1

step "docker"
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings; curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc; chmod a+r /etc/apt/keyrings/docker.asc
  gpg --show-keys --with-colons /etc/apt/keyrings/docker.asc | grep -q 9DC858229FC7DD38854AE2D88D81803C0EBFCD88 || { echo "Docker's key is not the published one"; exit 1; }
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable" > /etc/apt/sources.list.d/docker.list
  chmod 644 /etc/apt/sources.list.d/docker.list; apt-get update -q
  apt-get install -yq docker-ce docker-ce-cli containerd.io docker-compose-plugin >>/var/log/igerald-bootstrap.log 2>&1
fi
# Docker writes its own firewall rules, so ufw does not stop a published port. The protection is that only caddy publishes
# ports (80 and 443) in compose.production.yml; nothing else may.
echo '{"log-driver":"json-file","log-opts":{"max-size":"10m","max-file":"5"},"live-restore":true,"features":{"containerd-snapshotter":false},"no-new-privileges":true}' > /etc/docker/daemon.json
systemctl enable docker >/dev/null 2>&1; systemctl restart docker

step "memory reserve (swap)"
if [ ! -e /swapfile ]; then fallocate -l 4G /swapfile; chmod 600 /swapfile; mkswap /swapfile >/dev/null; swapon /swapfile; echo '/swapfile none swap sw 0 0' >> /etc/fstab; fi
printf 'vm.swappiness=10\nnet.ipv4.conf.all.rp_filter=1\nnet.ipv4.conf.all.accept_redirects=0\nnet.ipv6.conf.all.accept_redirects=0\nnet.ipv4.conf.all.send_redirects=0\nnet.ipv4.tcp_syncookies=1\nkernel.kptr_restrict=2\nkernel.dmesg_restrict=1\n' > /etc/sysctl.d/60-igerald.conf; sysctl -q --system

step "administrator account and SSH"
id igerald-admin >/dev/null 2>&1 || adduser --disabled-password --gecos "" igerald-admin >/dev/null
usermod -aG sudo igerald-admin
# Password sign-in over SSH stays on, limited, until a key works for igerald-admin: closing it earlier could lock the owner out.
# The HostBrr console works in every case.
printf 'MaxAuthTries 3\nLoginGraceTime 30\nX11Forwarding no\nAllowAgentForwarding no\nPermitEmptyPasswords no\nClientAliveInterval 300\n' > /etc/ssh/sshd_config.d/10-igerald.conf
chmod 644 /etc/ssh/sshd_config.d/10-igerald.conf; mkdir -p /run/sshd; sshd -t; systemctl reload ssh 2>/dev/null || systemctl restart ssh
printf '[sshd]\nenabled = true\nbackend = systemd\nmaxretry = 4\nfindtime = 10m\nbantime = 1h\nbantime.increment = true\nbantime.maxtime = 1w\n' > /etc/fail2ban/jail.d/igerald.local
systemctl enable fail2ban >/dev/null 2>&1; systemctl restart fail2ban

step "firewall (IPv4 and IPv6)"
sed -i 's/^IPV6=.*/IPV6=yes/' /etc/default/ufw
ufw default deny incoming >/dev/null; ufw default allow outgoing >/dev/null
ufw limit 22/tcp >/dev/null; ufw allow 80/tcp >/dev/null; ufw allow 443 >/dev/null; ufw --force enable >/dev/null

step "automatic security updates"
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\nAPT::Periodic::AutocleanInterval "7";\n' > /etc/apt/apt.conf.d/20auto-upgrades
printf 'Unattended-Upgrade::Automatic-Reboot "true";\nUnattended-Upgrade::Automatic-Reboot-Time "04:10";\nUnattended-Upgrade::Remove-Unused-Dependencies "true";\n' > /etc/apt/apt.conf.d/52igerald
chmod 644 /etc/apt/apt.conf.d/20auto-upgrades /etc/apt/apt.conf.d/52igerald; systemctl enable --now unattended-upgrades >/dev/null 2>&1

step "folders"
B=/opt/igerald-social; install -d -m 755 "$B"; install -d -m 700 "$B"/{releases,shared,backups,logs,deployment}; install -d -m 755 "$B/shared/status" "$B/storage"; install -d -m 700 -o 1000 -g 1000 "$B/storage/media"; install -d -m 700 "$B/shared/caddy"
printf 'SITE_DOMAIN=%s\n' "$DOMAIN" > "$B/shared/site.env"
printf '/opt/igerald-social/logs/*.log {\n  weekly\n  rotate 8\n  compress\n  missingok\n  notifempty\n  copytruncate\n  su root root\n}\n' > /etc/logrotate.d/igerald; chmod 644 /etc/logrotate.d/igerald

step "secrets (created here, not shown)"
if [ ! -s "$B/shared/app.env" ]; then
  dbpw="$(openssl rand -hex 32)"
  sed -e "s|^PUBLIC_APP_URL=.*|PUBLIC_APP_URL=https://$DOMAIN|" \
      -e "s|^DATABASE_URL=.*|DATABASE_URL=postgresql://$DBROLE.$REF:$dbpw@$POOLER:6543/postgres?pgbouncer=true\&connection_limit=5\&sslmode=require|" \
      -e "s|^DIRECT_URL=.*|DIRECT_URL=postgresql://$DBROLE.$REF:$dbpw@$POOLER:5432/postgres?sslmode=require|" \
      -e "s|^AUTH_SECRET=.*|AUTH_SECRET=$(openssl rand -base64 48 | tr -d '\n')|" \
      -e "s|^CRON_SECRET=.*|CRON_SECRET=$(openssl rand -hex 32)|" \
      -e "s|^TOKEN_ENCRYPTION_KEY_V2=.*|TOKEN_ENCRYPTION_KEY_V2=$(openssl rand -base64 32)|" \
      -e '/^TOKEN_ENCRYPTION_KEY=$/d' "$HERE/app.env.example" > "$B/shared/app.env"
fi
if [ ! -s "$B/shared/backup.key" ]; then age-keygen -o "$B/shared/backup.key" 2>/dev/null; age-keygen -y "$B/shared/backup.key" > "$B/shared/backup.recipient"; fi

step "commands and timers"
ln -sfn "$B/current/scripts/igerald" /usr/local/sbin/igerald
install -m 644 "$HERE"/systemd/igerald-*.service "$HERE"/systemd/igerald-*.timer /etc/systemd/system/; systemctl daemon-reload

step "ready"
docker --version; docker compose version; ufw status | grep -v '^$'; nproc; free -h | head -3; df -h / | tail -1
python3 -I - <<'PY'
import re,hashlib,hmac,base64,os
u=re.search(r'^DIRECT_URL=postgresql://[^:]+:([^@]+)@',open('/opt/igerald-social/shared/app.env').read(),re.M).group(1).encode()
s=os.urandom(16); n=4096; k=hashlib.pbkdf2_hmac('sha256',u,s,n); h=lambda m:hmac.new(k,m,hashlib.sha256).digest(); b=lambda x:base64.b64encode(x).decode()
print('VERIFIER SCRAM-SHA-256$%d:%s$%s:%s'%(n,b(s),b(hashlib.sha256(h(b'Client Key')).digest()),b(h(b'Server Key'))))
PY
