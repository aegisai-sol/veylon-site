#!/bin/bash
# Veylon seed node: upload this file as the "Initialization script" when you create the server.
# It downloads the install script, checks it is the exact published file, and runs it on first boot.
# Progress and errors: /var/log/veylon-install.log
exec > /var/log/veylon-install.log 2>&1
set -ex
cd /root
curl -fsSL --retry 10 --retry-delay 15 -o veylon-seed-install.sh https://aegisai-sol.github.io/veylon-site/downloads/veylon-seed-install.sh
echo "dee13446e6cf005da3915751bb360caf9a0063074051035181a6f3562f324bb4  veylon-seed-install.sh" | sha256sum -c -
bash veylon-seed-install.sh
