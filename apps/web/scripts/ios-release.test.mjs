import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const releaseScript = readFileSync(new URL('./ios-release.sh', import.meta.url), 'utf8');

function runRelease(script) {
  const dir = mkdtempSync(join(tmpdir(), 'ios-release-'));
  try {
    mkdirSync(join(dir, 'scripts'));
    mkdirSync(join(dir, 'tauri/src-tauri/src'), { recursive: true });
    writeFileSync(join(dir, 'scripts/ios-release.sh'), script);
    writeFileSync(join(dir, 'scripts/ios-native-env.sh'), `
ios_resolve_toolchain() { ios_cargo="$(command -v cargo)"; }
ios_activate_toolchain() { :; }
ios_require_posthog_key() { :; }
ios_production_telemetry() { :; }
bun() { echo test-value; }
just() { :; }
mkdir() { :; }
cp() { :; }
chmod() { :; }
xcrun() { exit 98; }
`);
    // Stop at the Tauri boundary and record the arguments without invoking Xcode.
    writeFileSync(join(dir, 'cargo-tauri'), `#!/bin/bash
printf 'archive argument: %s\\n' "$@"
exit 99
`, { mode: 0o755 });
    writeFileSync(join(dir, 'test-key.p8'), 'fixture');
    writeFileSync(join(dir, 'tauri/src-tauri/Cargo.toml'), `
[package]
name = "app"
version = "0.1.0"
edition = "2021"

[features]
default = ["auto_apply_update"]
auto_apply_update = []

[dependencies]
tauri = { path = "tauri" }
`);
    writeFileSync(join(dir, 'tauri/src-tauri/src/lib.rs'), '');
    mkdirSync(join(dir, 'tauri/src-tauri/tauri/src'), { recursive: true });
    writeFileSync(join(dir, 'tauri/src-tauri/tauri/Cargo.toml'), `
[package]
name = "tauri"
version = "2.0.0"
edition = "2021"

[features]
custom-protocol = []
`);
    writeFileSync(join(dir, 'tauri/src-tauri/tauri/src/lib.rs'), '');

    return spawnSync('bash', [join(dir, 'scripts/ios-release.sh'), '--no-bump'], {
      encoding: 'utf8',
      env: {
        ...process.env,
        PATH: `${dir}:${process.env.PATH}`,
        APPLE_API_KEY: 'fixture',
        APPLE_API_ISSUER: 'fixture',
        APPLE_API_KEY_PATH: join(dir, 'test-key.p8'),
        APPLE_DISTRIBUTION_CERTIFICATE_PATH: '',
        CARGO_NET_OFFLINE: 'true',
      },
      timeout: 15000,
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test('iOS release aborts before project preparation when the Cargo flag is missing', () => {
  const result = runRelease(
    releaseScript.replace('cargo_args=(--no-default-features)', 'cargo_args=()'),
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /requires --no-default-features/);
  assert.doesNotMatch(result.stdout, /Preparing iOS project/);
});

test('iOS release aborts before project preparation when Cargo enables auto_apply_update', () => {
  const result = runRelease(
    releaseScript.replace(
      'cargo_args=(--no-default-features)',
      'cargo_args=(--no-default-features --features auto_apply_update)',
    ),
  );
  assert.equal(result.status, 1);
  assert.match(result.stderr, /auto_apply_update is enabled/);
  assert.doesNotMatch(result.stdout, /Preparing iOS project/);
});

test('iOS release forwards the checked Cargo flag to the Tauri archive command', () => {
  const result = runRelease(releaseScript);
  assert.equal(result.status, 99);
  assert.match(result.stdout, /iOS Cargo features \(aarch64-apple-ios\): none/);
  assert.match(result.stdout, /archive argument: --target\narchive argument: aarch64\n/);
  assert.match(result.stdout, /archive argument: --\narchive argument: --no-default-features\n/);
});
