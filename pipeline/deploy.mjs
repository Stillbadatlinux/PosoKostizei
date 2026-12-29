// Puts site/ on the gh-pages branch, which GitHub Pages serves. Run after an import: npm run deploy
// The branch holds one commit with the finished files. main keeps only the source.
// GitHub keeps the site's own domain in a CNAME file on that branch. It is carried over; --domain=example.gr sets it.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
const git = (args, opt = {}) => execFileSync('git', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...opt }).trim();
for (const f of ['site/data.json', 'site/lines/meta.json']) if (!fs.existsSync(f)) { console.error(`${f} is missing. Run npm run import first.`); process.exit(1); }
/** The domain the live site uses now, or ''. A failed look stops the deploy, so that a domain is never dropped by accident. */
function current(remote) {
  if (!git(['ls-remote', remote, 'refs/heads/gh-pages'])) return '';
  git(['fetch', '-q', '--depth=1', remote, 'gh-pages']);
  return git(['ls-tree', '--name-only', 'FETCH_HEAD', 'CNAME']) ? git(['show', 'FETCH_HEAD:CNAME']) : '';
}
const remote = git(['remote', 'get-url', 'origin']), tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'poso-pages-'));
try {
  fs.cpSync('site', tmp, { recursive: true, dereference: true, filter: f => !path.basename(f).startsWith('.') });
  fs.writeFileSync(path.join(tmp, '.nojekyll'), '');
  const domain = process.argv.find(a => a.startsWith('--domain='))?.slice(9) || current(remote);
  if (domain) fs.writeFileSync(path.join(tmp, 'CNAME'), `${domain}\n`);
  const at = { cwd: tmp }, who = ['user.name', 'user.email'].flatMap(k => ['-c', `${k}=${git(['config', k])}`]);
  git(['init', '-q', '-b', 'gh-pages'], at); git(['add', '-A'], at);
  git([...who, 'commit', '-q', '-m', process.env.DEPLOY_MESSAGE || `Site of ${new Date().toISOString().slice(0, 10)}`], at);
  const n = git(['ls-files'], at).split('\n').length;
  git(['push', '-q', '--force', remote, 'gh-pages'], at);
  console.log(`${n} files on gh-pages${domain ? ` for ${domain}` : ''}`);
} finally { fs.rmSync(tmp, { recursive: true, force: true }); }
