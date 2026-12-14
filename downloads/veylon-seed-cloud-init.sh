#!/bin/bash
# Veylon seed node: upload this file as the "Initialization script" when you create the server.
# It downloads the install script, checks it is the exact published file, and runs it on first boot.
# Progress and errors: /var/log/veylon-install.log
exec > /var/log/veylon-install.log 2>&1
set -ex
cd /root
curl -fsSL --retry 10 --retry-delay 15 -o oracle-seed-install.sh https://aegisai-sol.github.io/veylon-site/downloads/oracle-seed-install.sh
echo "c2b558335bc9fa865a44c5aa5c5357de1ec677b9d7f58ecf32aabbb39c1cc118  oracle-seed-install.sh" | sha256sum -c -
bash oracle-seed-install.sh
