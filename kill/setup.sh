#!/bin/bash
# Installs what the tests need on a fresh Ubuntu 24.04 machine, with Node.js, Python 3.13, Ruby, Java, Go, Rust and Docker already there (as on GitHub).
set -eux
sudo apt-get update -qq
sudo apt-get install -y -qq postgresql mysql-server redis-server sqlite3 zip unzip zstd xz-utils bzip2 rsync ffmpeg ninja-build cmake php-cli php-mbstring composer wget pipx
sudo systemctl stop postgresql mysql redis-server || true
sudo apparmor_parser -R /etc/apparmor.d/usr.sbin.mysqld || true   # lets the tests start their own MySQL
mkdir -p "$HOME/t" && cd "$HOME/t" && npm init -y >/dev/null && npm pkg set allowScripts.bun=true --json && npm install --no-audit --no-fund npm@latest pnpm@latest yarn@1 bun@latest
python3 -m venv v && v/bin/pip install -q uv poetry
sudo mkdir -p /tmp/halfway-shared/bin && sudo chmod 755 /tmp/halfway-shared
for t in npm npx pnpm yarn bun; do sudo ln -sf "$HOME/t/node_modules/.bin/$t" /tmp/halfway-shared/bin/; done
for t in uv poetry; do sudo ln -sf "$HOME/t/v/bin/$t" /tmp/halfway-shared/bin/; done
sudo env HOME=/root "PATH=$PATH" rustup default stable
