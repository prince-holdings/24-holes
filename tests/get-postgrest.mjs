// Downloads PostgREST 16.8, the program behind Supabase's data API, from its official releases and checks it against the published checksum.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const V = 'v16.8';
const FILES = {
  'linux-arm64': ['linux-static-aarch64', '1503b44f19e306e1419360db2c3ad2cf114f4b5bab64b269b87ed1e9b7ee3d38'],
  'linux-x64': ['linux-static-x86-64', 'b71a3d14938c9539d04080d14ecfb21bf2ee010feb8f20261abd38eabcaf2fac'],
  'darwin-arm64': ['macos-aarch64', '44d414776e6f3f2ee0082557e7bfbc63fbebe258431a6de6a71d4d010033bcad'],
  'darwin-x64': ['macos-x86-64', '0fbb5c8aa4f39a531be85774ef29eaafa1b21c600f2262e234ffbfdb4b36a1e0'],
};
const bin = path.join(path.dirname(fileURLToPath(import.meta.url)), 'bin');
const exe = path.join(bin, 'postgrest');
export async function getPostgrest() {
  if (fs.existsSync(exe)) return exe;
  const pick = FILES[`${process.platform}-${process.arch}`];
  if (!pick) throw new Error(`No PostgREST build known for ${process.platform}-${process.arch}. On Windows, use WSL.`);
  const url = `https://github.com/PostgREST/postgrest/releases/download/${V}/postgrest-${V}-${pick[0]}.tar.xz`;
  console.log(`Fetching ${url}`);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Download failed: ${res.status}`);
  const data = Buffer.from(await res.arrayBuffer());
  if (crypto.createHash('sha256').update(data).digest('hex') !== pick[1])
    throw new Error('The checksum does not match. Nothing was installed.');
  fs.mkdirSync(bin, { recursive: true });
  const file = path.join(bin, 'postgrest.tar.xz');
  fs.writeFileSync(file, data);
  execFileSync('tar', ['xJf', file, '-C', bin]);
  fs.rmSync(file);
  return exe;
}
if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(await getPostgrest());
