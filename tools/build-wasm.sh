#!/bin/sh
# Builds the code component against the SDK in .sdk/ into dist/plugin.wasm.
set -eu
root="$(cd "$(dirname "$0")/.." && pwd)"
cd "$root"
[ -d .sdk ] || sh tools/fetch-sdk.sh
rustup target add wasm32-wasip2 >/dev/null 2>&1 || true
cargo build --quiet --release --target wasm32-wasip2
mkdir -p dist
cp target/wasm32-wasip2/release/code_scroll.wasm dist/plugin.wasm
echo "dist/plugin.wasm built ($(wc -c < dist/plugin.wasm | tr -d ' ') bytes)"
