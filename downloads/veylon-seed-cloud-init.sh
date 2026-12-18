#!/bin/bash
# Veylon seed node: upload this file as the "Initialization script" when you create the server.
# It downloads the install script, checks it is the exact published file, and runs it on first boot.
# Progress and errors: /var/log/veylon-install.log
exec > /var/log/veylon-install.log 2>&1
set -ex
cd /root
curl -fsSL --retry 10 --retry-delay 15 -o veylon-seed-install.sh https://aegisai-sol.github.io/veylon-site/downloads/veylon-seed-install.sh
echo "7b09e2c55e71af87ad00758d03e61f0b3234b5be3fdb5be04d6a3af69762a76d  veylon-seed-install.sh" | sha256sum -c -
bash veylon-seed-install.sh
