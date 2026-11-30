// Tests for tools/release-tag.mjs. Run: node --test tools/release-tag.test.mjs
// Fixtures live in the OS temp dir, never under this repo.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { changelogVersion, releaseVersion, scriptVersion } from './release-tag.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, 'release-tag.mjs');
const PS = (v) => `﻿\n$ErrorActionPreference = 'Stop'\r\n$script:AppVersion = '${v}'\r\n$script:WindowTitle = 'Claude usage'\n`;
const LOG = (...v) => `# Changelog\n\n${v.map((x) => `## ${x} — 2026-10-22\n\n- item\n`).join('\n')}`;

function fixture(ps, log) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'release-tag-'));
  fs.mkdirSync(path.join(dir, 'src'));
  fs.writeFileSync(path.join(dir, 'src', 'ClaudeUsageWidget.ps1'), ps);
  fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), log);
  return dir;
}

function run(args, env = {}) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', env: { ...process.env, GITHUB_OUTPUT: '', ...env } });
}

test('reads the version from the script (BOM, CRLF) and the newest changelog heading', () => {
  assert.equal(scriptVersion(PS('1.2.3')), '1.2.3');
  assert.equal(scriptVersion('$script:WindowTitle = "x"'), null);
  assert.equal(changelogVersion(LOG('1.2.0', '1.1.1', '1.0.0')), '1.2.0');
  assert.equal(changelogVersion('# Changelog\n\nnothing yet\n'), null);
});

test('the two agree: version and tag v<x.y.z>', () => {
  assert.deepEqual(releaseVersion(PS('1.1.1'), LOG('1.1.1', '1.1.0')), { version: '1.1.1', tag: 'v1.1.1' });
});

test('refuses a mismatch, a missing version and a version that is not x.y.z', () => {
  assert.match(releaseVersion(PS('1.2.0'), LOG('1.1.1')).error, /1\.2\.0 differs from .* 1\.1\.1/);
  assert.match(releaseVersion('no version here', LOG('1.1.1')).error, /no \$script:AppVersion/);
  assert.match(releaseVersion(PS('1.1.1'), '# Changelog\n').error, /no "## <version>"/);
  assert.match(releaseVersion(PS('1.1'), LOG('1.1')).error, /not x\.y\.z/);
  assert.match(releaseVersion(PS('v1.1.1'), LOG('v1.1.1')).error, /not x\.y\.z/);
});

test('CLI: prints version and tag, appends them to $GITHUB_OUTPUT, exit 1 on a mismatch', () => {
  const ok = fixture(PS('2.0.0'), LOG('2.0.0', '1.1.1'));
  const out = path.join(ok, 'gh-output.txt');
  const r = run(['--root', ok, '--github-output'], { GITHUB_OUTPUT: out });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stdout, 'version=2.0.0\ntag=v2.0.0\n');
  assert.equal(fs.readFileSync(out, 'utf8'), 'version=2.0.0\ntag=v2.0.0\n');
  assert.equal(run(['--root', ok, '--github-output']).status, 1, 'no $GITHUB_OUTPUT');
  const bad = fixture(PS('2.0.1'), LOG('2.0.0'));
  const b = run(['--root', bad]);
  assert.equal(b.status, 1);
  assert.match(b.stderr, /2\.0\.1 differs/);
  for (const d of [ok, bad]) fs.rmSync(d, { recursive: true, force: true });
});

test('this repo: the script and the changelog agree today', () => {
  const r = run([]);
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /^version=\d+\.\d+\.\d+\ntag=v\d+\.\d+\.\d+\n$/);
});
