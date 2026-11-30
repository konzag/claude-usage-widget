// The release version of the widget and its tag (P8, owner GO 2026-11-30: «a tag per release»).
// The version lives in two places that must agree: `$script:AppVersion = 'x.y.z'` in src/ClaudeUsageWidget.ps1 (sent
// as the User-Agent and logged at start) and the newest `## x.y.z — date` heading of CHANGELOG.md. A release = a merge
// to main that changes both; .github/workflows/release-tag.yml then creates the tag `v<x.y.z>` on that commit, once.
// Usage: node tools/release-tag.mjs [--root <dir>] [--github-output]
//   prints `version=x.y.z` and `tag=vx.y.z`; with --github-output also appends them to $GITHUB_OUTPUT.
//   Exit 1 when the two disagree or a version is missing or not x.y.z. No dependencies.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const SEMVER = /^\d+\.\d+\.\d+$/;

/** `$script:AppVersion = '1.1.1'` -> '1.1.1', or null. */
export function scriptVersion(text) {
  const m = /^\$script:AppVersion\s*=\s*'([^']*)'\s*$/m.exec(text.replace(/^﻿/, ''));
  return m ? m[1] : null;
}

/** The newest release heading of the changelog (`## 1.1.1 — 2026-10-22`) -> '1.1.1', or null. */
export function changelogVersion(text) {
  const m = /^##\s+(\S+)/m.exec(text.replace(/^﻿/, ''));
  return m ? m[1] : null;
}

/** { version, tag } or { error } for the two file texts. */
export function releaseVersion(scriptText, changelogText) {
  const s = scriptVersion(scriptText);
  const c = changelogVersion(changelogText);
  if (!s) return { error: 'src/ClaudeUsageWidget.ps1 has no $script:AppVersion line' };
  if (!c) return { error: 'CHANGELOG.md has no "## <version>" heading' };
  if (!SEMVER.test(s)) return { error: `AppVersion '${s}' is not x.y.z` };
  if (s !== c) return { error: `AppVersion ${s} differs from the newest CHANGELOG.md heading ${c}` };
  return { version: s, tag: `v${s}` };
}

function main(argv) {
  const i = argv.indexOf('--root');
  const root = i >= 0 ? argv[i + 1] : path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
  const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
  const r = releaseVersion(read('src/ClaudeUsageWidget.ps1'), read('CHANGELOG.md'));
  if (r.error) {
    console.error(`release-tag: ${r.error}`);
    return 1;
  }
  const lines = `version=${r.version}\ntag=${r.tag}\n`;
  process.stdout.write(lines);
  if (argv.includes('--github-output')) {
    if (!process.env.GITHUB_OUTPUT) {
      console.error('release-tag: --github-output needs $GITHUB_OUTPUT');
      return 1;
    }
    fs.appendFileSync(process.env.GITHUB_OUTPUT, lines);
  }
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
