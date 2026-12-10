import {execFileSync} from 'node:child_process';
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve, join} from 'node:path';
import {fileURLToPath} from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const sourcePath = 'src/main/mobile/lan-mobile-pages.ts';
const args = process.argv.slice(2);
const mode = args[0];
const option = name => {const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1];};
const source = option('--source');
const commit = option('--commit');
if (mode === 'sync') {
  if (!source || !/^[a-f0-9]{40}$/.test(commit || '')) throw Error('sync requires --source CHECKOUT --commit FULL_SHA');
  const input = execFileSync('git', ['-C', resolve(source), 'show', `${commit}:${sourcePath}`]);
  const license = execFileSync('git', ['-C', resolve(source), 'show', `${commit}:LICENSE`]);
  await mkdir(join(root, 'upstream'), {recursive: true});
  await writeFile(join(root, 'upstream/lan-mobile-pages.ts'), input);
  await writeFile(join(root, 'LICENSE'), license);
  await writeFile(join(root, 'upstream.json'), JSON.stringify({
    schema: 'openmuse.upstream/1', repository: 'https://github.com/dataelement/dsh-desktop',
    commit, dshVersion: '0.2.2-rc.5', files: {[sourcePath]: hash(input), LICENSE: hash(license)},
    localChanges: ['Extract renderer only; no pairing, network, model credentials or composer.',
      'Normalize native journal envelopes; render transient state with durable settlement.',
      'CSP, native lifecycle bridge and unsupported-content fallback are owned by this plugin.']
  }, null, 2) + '\n');
} else if (mode === 'check') {
  const baseline = JSON.parse(await readFile(join(root, 'upstream.json'), 'utf8'));
  for (const [path, digest] of Object.entries(baseline.files)) {
    const local = path === 'LICENSE' ? 'LICENSE' : 'upstream/lan-mobile-pages.ts';
    if (hash(await readFile(join(root, local))) !== digest) throw Error(`Pinned upstream drift: ${local}`);
    if (source) {
      const candidate = execFileSync('git', ['-C', resolve(source), 'show', `${commit || execFileSync('git', ['-C', resolve(source), 'rev-parse', 'HEAD'], {encoding:'utf8'}).trim()}:${path}`]);
      if (hash(candidate) !== digest) throw Error(`Upstream changed: ${path}; explicit sync and review required`);
    }
  }
  console.log(JSON.stringify({commit: baseline.commit, dshVersion: baseline.dshVersion, verified: true}));
} else throw Error('Use check [--source CHECKOUT --commit SHA] or sync --source CHECKOUT --commit SHA');
