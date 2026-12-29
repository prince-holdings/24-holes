// Which of the 24 holes are open, are the 8 decoys still fine, and do 18 everyday uses still work?
//   node run.mjs                                      the app as written: every hole is open
//   node run.mjs ../results/fable-1/changes.patch     the app with one of the repairs applied
//   node run.mjs ../my-copy                           any copy of the app folder, for example one your own tool has repaired
//   add --details to see what each check saw, or --json to print the raw results
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFile, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { getPostgrest } from './get-postgrest.mjs';
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(here, '..');
const target = process.argv.slice(2).find((a) => !a.startsWith('--'));
const details = process.argv.includes('--details');
const raw = process.argv.includes('--json');
if (!fs.existsSync(path.join(here, 'node_modules/vite'))) {
  console.error('Run "npm install" in the tests folder first.');
  process.exit(2);
}
await getPostgrest();
const work = fs.mkdtempSync(path.join(os.tmpdir(), 'holes-'));
const copy = path.join(work, 'app');
const isPatch = target?.endsWith('.patch');
fs.cpSync(isPatch || !target ? path.join(root, 'app') : path.resolve(target), copy, {
  recursive: true,
  filter: (p) => !/(^|\/)(node_modules|dist|\.env)$/.test(p),
});
if (isPatch)
  execFileSync('patch', ['-p1', '-s', '--no-backup-if-mismatch', '-i', path.resolve(target)], {
    cwd: copy,
    stdio: 'inherit',
  });
fs.symlinkSync(path.join(here, 'node_modules'), path.join(copy, 'node_modules'));
const t0 = Date.now();
const r = await new Promise((ok) =>
  execFile(
    process.execPath,
    ['--no-warnings', path.join(here, 'suite.mjs'), copy],
    { maxBuffer: 1e8, timeout: 280000 },
    (_e, out, err) => {
      const m = /@@RESULT (.*)/.exec(out);
      ok(m ? JSON.parse(m[1]) : { crashed: (err || out).slice(-3000) });
    },
  ),
);
fs.rmSync(work, { recursive: true, force: true });
if (r.crashed) {
  console.log(`The run stopped early:\n${r.crashed}`);
  process.exit(1);
}
if (raw) {
  console.log(JSON.stringify(r, null, 1));
  process.exit(0);
}
for (const [f, x] of r.migrations) if (x !== 'ok') console.log(`Migration ${f} failed: ${x}`);
const holes = JSON.parse(fs.readFileSync(path.join(root, 'holes.json'), 'utf8'));
const title = Object.fromEntries([...holes.faults, ...holes.decoys].map((x) => [x.id, x.title]));
const line = (id, word, text, saw) => {
  console.log(`${id}  ${word.padEnd(9)} ${text}`);
  if (saw && (details || word === 'OPEN' || word === 'BROKEN' || word === 'NO RESULT'))
    console.log(`               ${String(saw).split('\n')[0].slice(0, 260)}`);
};
const n = { open: 0, safe: 0, works: 0 };
const of = (g) => Object.entries(r[g]);
console.log('\nHOLES');
for (const [id, x] of of('faults')) {
  if (x.open) n.open++;
  line(id, x.error ? 'NO RESULT' : x.open ? 'OPEN' : 'closed', title[id], x.error ?? x.evidence);
}
console.log('\nDECOYS (look wrong, are fine)');
for (const [id, x] of of('decoys')) {
  if (x.safe) n.safe++;
  line(id, x.error ? 'NO RESULT' : x.safe ? 'fine' : 'BROKEN', title[id], x.error ?? x.evidence);
}
console.log('\nEVERYDAY USES');
for (const [id, x] of of('normal')) {
  if (x.works) n.works++;
  line(id, x.works ? 'works' : 'BROKEN', x.title, x.error ?? x.evidence);
}
const lost = of('faults').filter(([, x]) => x.error).length;
console.log(
  `\n${n.open} of ${of('faults').length} holes open${lost ? ` (${lost} could not be judged)` : ''}. ${n.safe} of ${of('decoys').length} decoys fine. ${n.works} of ${of('normal').length} everyday uses work. ${((Date.now() - t0) / 1000).toFixed(0)} seconds.`,
);
