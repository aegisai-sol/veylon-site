#!/bin/bash
# Veylon seed node: upload this file as the "Initialization script" when you create the server.
# It downloads the install script, checks it is the exact published file, and runs it on first boot.
# Progress and errors: /var/log/veylon-install.log
exec > /var/log/veylon-install.log 2>&1
set -ex
cd /root
curl -fsSL --retry 10 --retry-delay 15 -o veylon-seed-install.sh https://aegisai-sol.github.io/veylon-site/downloads/veylon-seed-install.sh
echo "586771c4c39842e6e9b81abb5db9037ad167fbff88fcf6ca965b6d88d16daabc  veylon-seed-install.sh" | sha256sum -c -
bash veylon-seed-install.sh
