#!/usr/bin/env bash
# Feel&Note 사용자 웹 호스트(Oracle Ubuntu 24.04, arm64·x86_64) 프로비저닝. 실행: PUB_IP=<공인IP> bash provision-web-vm.sh (VM 안에서)
# 웹은 DB VM(Ampere A1)에 함께 올라간다. 비밀 파일(web.env, origin.key)과 인증서, 슬롯은
# 이 스크립트가 아니라 로컬 경유 scp / rsync 로 따로 넣는다. 여러 번 실행해도 안전하다.
# 웹 요청은 Cloudflare Tunnel로만 들어오므로 공인 80·443 방화벽은 OPEN_PUBLIC_WEB=1일 때만 연다.
# Docker가 있는 호스트에서 netfilter-persistent를 다시 읽으면 컨테이너 규칙이 지워진다.
set -euo pipefail
SCRIPT_DIR=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)
# Copy this script together with the runtime helpers, units and retention configs below.
test -f "$SCRIPT_DIR/web-runtime-metrics.cjs"
test -f "$SCRIPT_DIR/server-action-forwarding.cjs"
test -f "$SCRIPT_DIR/prune-render-cache.py"
test -f "$SCRIPT_DIR/disk-alert.py"
test -f "$SCRIPT_DIR/feelandnote-disk-alert.service"
test -f "$SCRIPT_DIR/feelandnote-disk-alert.timer"
for config in feelandnote-journald.conf feelandnote-tmp.conf feelandnote-diagnostics.conf feelandnote-rsyslog.logrotate feelandnote-logrotate-timer.conf feelandnote-apt-cache.conf; do
  test -f "$SCRIPT_DIR/$config"
done

NODE_VER=v24.19.0
HEAP_MB=${HEAP_MB:-1280}
MEM_HIGH=${MEM_HIGH:-1700M}
MEM_MAX=${MEM_MAX:-2000M}

log() { printf '\n== %s\n' "$*"; }

log "1. 패키지"
sudo apt-get update -qq
sudo DEBIAN_FRONTEND=noninteractive apt-get install -y -qq ca-certificates curl xz-utils rsync caddy netfilter-persistent iptables-persistent
# UFW 는 쓰지 않는다. 옛 VM 조사에서 Oracle 이미지의 rules.v4 가 먼저 판정해 UFW 체인은 패킷 0건이었다.
if systemctl is-enabled ufw >/dev/null 2>&1; then sudo ufw --force disable || true; sudo systemctl disable --now ufw || true; fi

log "2. Node ${NODE_VER} tarball"
NODE_DIST=node-${NODE_VER}-linux-$(uname -m | sed 's/^aarch64$/arm64/; s/^x86_64$/x64/')
if [ ! -x /opt/${NODE_DIST}/bin/node ]; then
  curl -fsSL https://nodejs.org/dist/${NODE_VER}/${NODE_DIST}.tar.xz | sudo tar -xJ -C /opt --no-same-owner
fi
for b in node npm npx corepack; do sudo ln -sfn /opt/${NODE_DIST}/bin/$b /usr/local/bin/$b; done
/usr/local/bin/node --version

log "3. 스왑 2G + sysctl"
if [ ! -f /swapfile ]; then
  sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile
fi
grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
sudo swapon /swapfile 2>/dev/null || true
printf 'vm.swappiness=10\nvm.vfs_cache_pressure=50\n' | sudo tee /etc/sysctl.d/99-feelandnote-memory.conf >/dev/null
sudo sysctl --system >/dev/null

log "4. 디렉터리 골격"
sudo install -d -o root -g ubuntu -m 0750 /etc/feelandnote
sudo install -d -o root -g caddy -m 0750 /etc/caddy/certs
sudo mkdir -p /opt/feelandnote/web
sudo install -d -o ubuntu -g ubuntu -m 0750 /opt/feelandnote/web/slots
sudo install -d -m 0755 /opt/feelandnote/observability
sudo install -o root -g root -m 0644 "$SCRIPT_DIR/web-runtime-metrics.cjs" /opt/feelandnote/observability/web-runtime-metrics.cjs
sudo install -o root -g root -m 0644 "$SCRIPT_DIR/server-action-forwarding.cjs" /opt/feelandnote/observability/server-action-forwarding.cjs
sudo install -o root -g root -m 0755 "$SCRIPT_DIR/prune-render-cache.py" /usr/local/sbin/feelandnote-prune-render-cache.py
sudo install -o root -g root -m 0755 "$SCRIPT_DIR/disk-alert.py" /usr/local/sbin/feelandnote-disk-alert.py
sudo install -o root -g root -m 0644 "$SCRIPT_DIR/feelandnote-disk-alert.service" /etc/systemd/system/feelandnote-disk-alert.service
sudo install -o root -g root -m 0644 "$SCRIPT_DIR/feelandnote-disk-alert.timer" /etc/systemd/system/feelandnote-disk-alert.timer
sudo install -d -o caddy -g caddy -m 0750 /var/log/caddy

log "5. Caddyfile (공인 IP 는 메타데이터에서)"
PUB_IP=${PUB_IP:-$(curl -s -H "Authorization: Bearer Oracle" http://169.254.169.254/opc/v2/vnics/ | grep -o "\"publicIp\" *: *\"[0-9.]*\"" | head -1 | grep -o "[0-9.]*$" || true)}; [ -n "$PUB_IP" ] || { echo "PUB_IP missing"; exit 1; }
echo "public ip: ${PUB_IP}"
sudo tee /etc/caddy/Caddyfile >/dev/null <<EOF
(feelandnote_app) {
	encode zstd gzip
	reverse_proxy 127.0.0.1:3000 {
		header_up X-Forwarded-For {http.request.header.Cf-Connecting-Ip}
		header_up X-Real-IP {http.request.header.Cf-Connecting-Ip}
		header_down Location "^https?://(?:localhost|127[.]0[.]0[.]1|0[.]0[.]0[.]0):3000(.*)\$" "https://feelandnote.com\$1"
	}
}
feelandnote.com {
	tls /etc/caddy/certs/feelandnote-origin.crt /etc/caddy/certs/feelandnote-origin.key {
		client_auth {
			mode require_and_verify
			trusted_ca_cert_file /etc/caddy/certs/feelandnote-aop-rootca.crt
		}
	}
	import feelandnote_app
}
www.feelandnote.com {
	tls /etc/caddy/certs/feelandnote-origin.crt /etc/caddy/certs/feelandnote-origin.key {
		client_auth {
			mode require_and_verify
			trusted_ca_cert_file /etc/caddy/certs/feelandnote-aop-rootca.crt
		}
	}
	redir https://feelandnote.com{uri} permanent
}
http://${PUB_IP} {
	redir https://feelandnote.com{uri} permanent
}
# Cloudflare Tunnel only; never expose this listener on a public interface.
http://:8080 {
	log {
		output file /var/log/caddy/web-access.jsonl {
			roll_size 20mb
			roll_keep 3
			roll_keep_for 48h
		}
		format filter {
			wrap json
			fields {
				request>headers delete
				request>remote_ip delete
				request>remote_port delete
				request>client_ip delete
				request>tls delete
				resp_headers delete
				request>uri regexp "[?].*\$" ""
			}
		}
	}
	bind 127.0.0.1
	@www host www.feelandnote.com
	redir @www https://feelandnote.com{uri} permanent
	import feelandnote_app
}
EOF

log "6. 방화벽 — iptables 한 곳. 80·443 은 Cloudflare 대역만 (OPEN_PUBLIC_WEB=1)"
if [ "${OPEN_PUBLIC_WEB:-0}" = 1 ]; then
CF4=$(curl -fsSL https://www.cloudflare.com/ips-v4); CF6=$(curl -fsSL https://www.cloudflare.com/ips-v6)
write_rules() { # $1=family(4|6) $2=cidrs
  local f=/etc/iptables/rules.v$1 tmp; tmp=$(mktemp)
  # Oracle 이미지 기본 규칙에서 Feel&Note 줄을 제거한 뒤, REJECT 직전에 다시 넣는다
  sudo grep -v 'Feel&Note' "$f" > "$tmp"
  local ins=""
  while read -r c; do [ -n "$c" ] || continue
    ins+="-A INPUT -s $c -p tcp -m state --state NEW -m multiport --dports 80,443 -m comment --comment \"Feel&Note web via Cloudflare\" -j ACCEPT\n"
  done <<< "$2"
  awk -v ins="$ins" '/^-A INPUT( .*)? -j REJECT/ && !done { printf "%s", ins; done=1 } { print }' "$tmp" | sudo tee "$f" >/dev/null
  rm -f "$tmp"
}
write_rules 4 "$CF4"; write_rules 6 "$CF6"
sudo netfilter-persistent reload >/dev/null
(sudo iptables -S INPUT | grep -c 'Feel&Note' || true) | sed 's/^/ipv4 Feel\&Note rules: /'
else
  echo 'skipped: tunnel-only origin'
fi

log "7. systemd 유닛"
sudo tee /etc/systemd/system/feelandnote-web.service >/dev/null <<EOF
[Unit]
Description=Feel&Note web
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=ubuntu
Group=ubuntu
WorkingDirectory=/opt/feelandnote/web/current/sw/web
EnvironmentFile=/etc/feelandnote/web.env
Environment=NODE_ENV=production
Environment=PORT=3000
Environment=NODE_OPTIONS=--max-old-space-size=${HEAP_MB}
ExecStart=/usr/local/bin/node --require /opt/feelandnote/observability/web-runtime-metrics.cjs --require /opt/feelandnote/observability/server-action-forwarding.cjs server.js
Restart=always
RestartSec=5
TimeoutStopSec=15
MemoryHigh=${MEM_HIGH}
MemoryMax=${MEM_MAX}
NoNewPrivileges=true
PrivateTmp=true

[Install]
WantedBy=multi-user.target
EOF
sudo tee /etc/systemd/system/feelandnote-today-figure.service >/dev/null <<'EOF'
[Unit]
Description=Refresh Feel&Note today figure
After=network-online.target
Wants=network-online.target

[Service]
Type=oneshot
User=ubuntu
Group=ubuntu
EnvironmentFile=/etc/feelandnote/web.env
ExecStart=/usr/local/sbin/feelandnote-today-figure

[Install]
WantedBy=multi-user.target
EOF
sudo tee /etc/systemd/system/feelandnote-today-figure.timer >/dev/null <<'EOF'
[Unit]
Description=Refresh Feel&Note today figure every day

[Timer]
OnCalendar=*-*-* 15:05:00 UTC
Persistent=true
AccuracySec=1min
Unit=feelandnote-today-figure.service

[Install]
WantedBy=timers.target
EOF
sudo tee /usr/local/sbin/feelandnote-today-figure >/dev/null <<'EOF'
#!/bin/sh
set -eu
[ -n "${CRON_SECRET:-}" ] || { echo "CRON_SECRET missing" >&2; exit 1; }
curl --fail --silent --show-error --max-time 600 --retry 2 \
  -H "Authorization: Bearer $CRON_SECRET" \
  https://feelandnote.com/api/cron/today-figure -o /dev/null
EOF
sudo chmod 0755 /usr/local/sbin/feelandnote-today-figure
sudo tee /etc/systemd/system/feelandnote-rendercache-clean.service >/dev/null <<'EOF'
[Unit]
Description=Prune Feel&Note web render cache
StartLimitIntervalSec=5min
StartLimitBurst=3

[Service]
Type=oneshot
User=ubuntu
Group=ubuntu
Nice=19
CPUQuota=10%
IOSchedulingClass=idle
MemoryMax=256M
TimeoutStartSec=300
Restart=on-failure
RestartSec=30s
ExecStart=/usr/local/sbin/feelandnote-rendercache-clean
EOF
sudo tee /etc/systemd/system/feelandnote-rendercache-clean.timer >/dev/null <<'EOF'
[Unit]
Description=Prune Feel&Note web render cache in bounded batches

[Timer]
OnBootSec=5min
OnUnitActiveSec=5min
AccuracySec=1min
Unit=feelandnote-rendercache-clean.service

[Install]
WantedBy=timers.target
EOF
sudo tee /usr/local/sbin/feelandnote-rendercache-clean >/dev/null <<'EOF'
#!/bin/sh
set -eu
# A canary means deployment is in progress; do not compete with its warmup.
if systemctl list-units 'feelandnote-web-canary-*' --state=active --no-legend | grep -q .; then
  echo 'Skipped cache eviction during deployment'
  exit 0
fi
exec /usr/bin/python3 /usr/local/sbin/feelandnote-prune-render-cache.py --execute
EOF
sudo chmod 0755 /usr/local/sbin/feelandnote-rendercache-clean
# 저널 상한 — 기본값은 디스크의 ~10%라 방치하면 수GB까지 부푼다
sudo mkdir -p /etc/systemd/journald.conf.d
sudo install -o root -g root -m 0644 "$SCRIPT_DIR/feelandnote-journald.conf" /etc/systemd/journald.conf.d/99-feelandnote.conf
sudo install -d -m 0755 /etc/tmpfiles.d /etc/systemd/system/logrotate.timer.d
sudo install -o root -g root -m 0644 "$SCRIPT_DIR/feelandnote-tmp.conf" /etc/tmpfiles.d/tmp.conf
sudo install -o root -g root -m 0644 "$SCRIPT_DIR/feelandnote-diagnostics.conf" /etc/tmpfiles.d/feelandnote-diagnostics.conf
sudo install -o root -g root -m 0644 "$SCRIPT_DIR/feelandnote-rsyslog.logrotate" /etc/logrotate.d/rsyslog
sudo install -o root -g root -m 0644 "$SCRIPT_DIR/feelandnote-logrotate-timer.conf" /etc/systemd/system/logrotate.timer.d/feelandnote.conf
sudo install -o root -g root -m 0644 "$SCRIPT_DIR/feelandnote-apt-cache.conf" /etc/apt/apt.conf.d/99feelandnote-cache
sudo logrotate --debug /etc/logrotate.conf >/dev/null
sudo systemctl daemon-reload
sudo systemctl restart systemd-journald.service logrotate.timer
sudo systemctl enable feelandnote-web.service >/dev/null 2>&1 || true
# 로컬 파일만 지우는 청소 타이머는 이중 실행 위험이 없어 바로 켠다
sudo systemctl enable --now feelandnote-rendercache-clean.timer >/dev/null 2>&1 || true
if sudo test -s /etc/feelandnote/disk-alert.json; then
  sudo systemctl enable --now feelandnote-disk-alert.timer
fi
# 타이머는 DNS 전환 뒤에 켠다(옛 VM 과 이중 실행 방지)

log "done. 다음: 비밀·인증서 scp → caddy validate/enable → 슬롯 rsync → 서비스 start"
