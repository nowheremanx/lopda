#!/bin/sh
# Builds ../core.wasm. Needs Rust (https://rustup.rs) and, once: rustup target add wasm32-unknown-unknown
set -e
cd "$(dirname "$0")"
cargo build --release --locked --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/map_core.wasm ../core.wasm
ls -l ../core.wasm
