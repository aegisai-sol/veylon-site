#!/bin/bash
# Veylon free public seed node for an ARM64 Ubuntu server.
# Run as root: sudo bash veylon-seed-install.sh      Safe to run again: it keeps the chain data.
# The seed holds no wallet and does not mine. It opens one port that speaks only the peer protocol;
# the node's API stays on 127.0.0.1.
set -euo pipefail

VER=2.8.1
PKG=veylon-server-$VER-linux-aarch64
URL=${VEYLON_URL:-https://aegisai-sol.github.io/veylon-site/downloads/$PKG.tar.gz}
SHA=764933b939dcd7553b52e78c648eacc6d92b10bd1ed9dda4c52881dc4a2d0941
HOME_DIR=/var/lib/veylon
DATA=$HOME_DIR/node
PORT=9546

die() { echo "ERROR: $*" >&2; exit 1; }
[ "$(id -u)" = 0 ] || die "run with sudo"
[ "$(uname -m)" = aarch64 ] || die "this script is for ARM64 (aarch64) servers"
command -v systemctl >/dev/null || die "systemd is required"

export DEBIAN_FRONTEND=noninteractive
command -v curl >/dev/null && command -v iptables >/dev/null || { apt-get update -qq && apt-get install -y -qq curl ca-certificates iptables; }

PUBLIC_IP=${PUBLIC_IP:-$(curl -4 -fsS -m 20 https://api.ipify.org || curl -4 -fsS -m 20 https://ifconfig.me)}
[[ $PUBLIC_IP =~ ^[0-9]{1,3}(\.[0-9]{1,3}){3}$ ]] || die "could not find the public IP; run with PUBLIC_IP=x.x.x.x"

tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
curl -fsSL -m 600 -o "$tmp/pkg.tar.gz" "$URL"
echo "$SHA  $tmp/pkg.tar.gz" | sha256sum -c --quiet - || die "download does not match the expected SHA-256"
tar -xzf "$tmp/pkg.tar.gz" -C "$tmp"
install -d /opt/veylon/$VER
install -m 755 "$tmp/$PKG/veylon-node" "$tmp/$PKG/veylon-miner" /opt/veylon/$VER/
ln -sfn /opt/veylon/$VER /opt/veylon/current

id veylon >/dev/null 2>&1 || useradd --system --home-dir $HOME_DIR --shell /usr/sbin/nologin veylon
install -d -o veylon -g veylon -m 750 $HOME_DIR

if [ ! -f $DATA/node.toml ]; then
  had_key=0; [ -e "$DATA/wallet.key" ] && had_key=1
  runuser -u veylon -- env HOME=$HOME_DIR /opt/veylon/current/veylon-node init --network mainnet --dir $DATA --rpc 127.0.0.1:9545 --yes >/dev/null
  # a seed needs no wallet: remove only the key that 'init' has just made, never one that was already there
  [ "$had_key" = 1 ] || rm -f $DATA/wallet.key
fi

cat > /usr/local/sbin/veylon-firewall <<EOF
#!/bin/sh
# Some server images reject new ports by default: open the peer port, at most 8 connections per address.
iptables -C INPUT -p tcp --dport $PORT -j ACCEPT 2>/dev/null || iptables -I INPUT -p tcp --dport $PORT -j ACCEPT
iptables -C INPUT -p tcp --syn --dport $PORT -m connlimit --connlimit-above 8 -j DROP 2>/dev/null || iptables -I INPUT -p tcp --syn --dport $PORT -m connlimit --connlimit-above 8 -j DROP
EOF
chmod 755 /usr/local/sbin/veylon-firewall

cat > /etc/systemd/system/veylon-seed.service <<EOF
[Unit]
Description=Veylon public seed node
After=network-online.target
Wants=network-online.target

[Service]
User=veylon
Environment=HOME=$HOME_DIR
ExecStartPre=+/usr/local/sbin/veylon-firewall
ExecStart=/opt/veylon/current/veylon-node start --dir $DATA --p2p-listen 0.0.0.0:$PORT --public-url ws://$PUBLIC_IP:$PORT/p2p/ws
Restart=always
RestartSec=10
NoNewPrivileges=true
ProtectSystem=strict
ProtectHome=true
PrivateTmp=true
ReadWritePaths=$HOME_DIR
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
EOF

cat > /usr/local/bin/veylon-seed-status <<'EOF'
#!/bin/sh
# Health check: this seed against the public mainnet node.
h() { curl -fsS -m 30 "$1/api/status" 2>/dev/null | tr ',' '\n' | sed -n 's/^.*"height":\([0-9]*\).*$/\1/p' | head -1; }
l=$(h http://127.0.0.1:9545); p=$(h https://qv-main-seed-production.up.railway.app)
echo "service: $(systemctl is-active veylon-seed)   this seed: block ${l:-none}   public node: block ${p:-unreachable}"
[ -n "$l" ]
EOF
chmod 755 /usr/local/bin/veylon-seed-status

# restart a node that is running but no longer answers
cat > /etc/systemd/system/veylon-health.service <<'EOF'
[Unit]
Description=Veylon seed health check
[Service]
Type=oneshot
ExecStart=/bin/sh -c 'curl -fsS -m 60 -o /dev/null http://127.0.0.1:9545/api/status || { sleep 120; curl -fsS -m 60 -o /dev/null http://127.0.0.1:9545/api/status || systemctl restart veylon-seed; }'
EOF
cat > /etc/systemd/system/veylon-health.timer <<'EOF'
[Unit]
Description=Check the Veylon seed every 10 minutes
[Timer]
OnBootSec=15min
OnUnitActiveSec=10min
[Install]
WantedBy=timers.target
EOF

install -d /etc/systemd/journald.conf.d
printf '[Journal]\nSystemMaxUse=200M\n' > /etc/systemd/journald.conf.d/veylon.conf
systemctl restart systemd-journald

systemctl daemon-reload
systemctl enable --quiet veylon-seed veylon-health.timer
systemctl restart veylon-seed veylon-health.timer

echo
echo "Veylon seed installed and started."
echo "Peer address: ws://$PUBLIC_IP:$PORT/p2p/ws   (open TCP $PORT in the cloud firewall too)"
echo "Check:        veylon-seed-status     Logs: journalctl -u veylon-seed -f"
echo "Stop/remove:  sudo systemctl disable --now veylon-seed veylon-health.timer"
