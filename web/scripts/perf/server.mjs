// The server of the speed scripts: vite preview of the perf build. The build does not copy public/ (gigabytes),
// so data/ and fonts/ in it are links to public/data and public/fonts, but only while the server runs.
// why: a recursive delete of perf-out/ that follows a link (Windows PowerShell 5.1 Remove-Item -Recurse does)
// would empty public/data, which is not in git.
import { spawn } from 'node:child_process';
import { lstatSync, rmdirSync, symlinkSync, unlinkSync } from 'node:fs';
import { createServer } from 'node:net';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
export const DIST = join(WEB, 'perf-out', 'dist');
const LINKS = ['data', 'fonts'];

/** Removes a link to a folder without following it; stops at a real folder, which may hold data. */
function removeLink(path) {
  let st;
  try {
    st = lstatSync(path);
  } catch {
    return;
  }
  if (!st.isSymbolicLink()) throw new Error(`${path} is not a link: move it away by hand`);
  // why: Windows removes a directory junction with rmdir; a symlink goes with unlink
  try {
    unlinkSync(path);
  } catch {
    rmdirSync(path);
  }
}

/** Removes the links of a perf build (left by a run that was stopped hard). */
export function removeLinks(dist = DIST) {
  for (const name of LINKS) removeLink(join(dist, name));
}

const freePort = () => new Promise((res, rej) => {
  const s = createServer();
  s.on('error', rej);
  s.listen(0, '127.0.0.1', () => {
    const { port } = s.address();
    s.close(() => res(port));
  });
});

/** Starts vite preview of a perf build with the links; gives { url, stop }. stop() ends the server and removes
 *  the links; on exit and on Ctrl+C it runs by itself. */
export async function startPreview({ dist = DIST, port = 0 } = {}) {
  removeLinks(dist);
  for (const name of LINKS) symlinkSync(join(WEB, 'public', name), join(dist, name), 'junction');
  const p = port || (await freePort());
  const url = `http://127.0.0.1:${p}/`;
  const server = spawn(process.execPath, [join(WEB, 'node_modules', 'vite', 'bin', 'vite.js'), 'preview', '--outDir', dist, '--host', '127.0.0.1', '--port', String(p), '--strictPort'], {
    cwd: WEB, stdio: ['ignore', 'ignore', 'inherit'],
  });
  const exited = new Promise((res) => server.on('exit', res));
  let stopped = false;
  const stopNow = () => {
    if (stopped) return;
    stopped = true;
    if (server.exitCode === null) server.kill();
    try {
      removeLinks(dist);
    } catch (e) {
      console.error(`could not remove the links in ${dist} (${e.code ?? e.message}); the next perf command removes them`);
    }
  };
  process.on('exit', stopNow);
  process.on('SIGINT', () => process.exit(130));
  for (let i = 0; ; i++) {
    if (i > 150) {
      stopNow();
      throw new Error(`the preview server did not answer at ${url}`);
    }
    if (await fetch(url).then((r) => r.ok, () => false)) break;
    await new Promise((r) => setTimeout(r, 200));
  }
  // why: the links go after the server has ended, so no open file holds them
  const stop = async () => {
    if (server.exitCode === null) server.kill();
    await exited;
    stopNow();
  };
  return { url, stop };
}
