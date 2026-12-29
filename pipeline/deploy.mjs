// Puts site/ on the gh-pages branch, which GitHub Pages serves. Run after an import: npm run deploy
// The branch holds one commit with the finished files. main keeps only the source.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const git = (args, opt = {}) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...opt }).trim();
for (const f of ['site/data.json', 'site/lines/meta.json']) if (!fs.existsSync(f)) { console.error(`${f} is missing. Run npm run import first.`); process.exit(1); }
const remote = git(['remote', 'get-url', 'origin']), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'poso-pages-'));
try {
  fs.cpSync('site', tmp, { recursive: true, dereference: true, filter: f => !path.basename(f).startsWith('.') });
  fs.writeFileSync(path.join(tmp, '.nojekyll'), '');
  const at = { cwd: tmp }, who = ['user.name', 'user.email'].flatMap(k => ['-c', `${k}=${git(['config', k])}`]);
  git(['init', '-q', '-b', 'gh-pages'], at); git(['add', '-A'], at);
  git([...who, 'commit', '-q', '-m', process.env.DEPLOY_MESSAGE || `Site of ${new Date().toISOString().slice(0, 10)}`], at);
  const n = git(['ls-files'], at).split('\n').length;
  git(['push', '-q', '--force', remote, 'gh-pages'], at);
  console.log(`${n} files on gh-pages`);
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
