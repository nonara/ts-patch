import fs from 'fs';
import os from 'os';
import path from 'path';
import { spawnSync } from 'child_process';

it('locates edits after the patch header only with a matching cache in verbose mode', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tsp-check-'));
  const cache = path.join(dir, 'cache');
  const target = path.join(dir, 'node_modules/typescript');
  const cli = path.resolve(__dirname, '../../dist/bin/ts-patch.js');
  const run = (...args: string[]) => {
    const result = spawnSync(process.execPath, [ cli, ...args, '--dir', dir ], {
      env: { ...process.env, TSP_CACHE_DIR: cache },
      encoding: 'utf8'
    });
    expect(result.status).toBe(0);
    return result.stdout + result.stderr;
  };
  try {
    fs.cpSync(path.dirname(require.resolve('ts-latest/package.json')), target, { recursive: true });
    run('install');
    expect(run('check', '--verbose')).not.toContain('differs from');

    const file = path.join(target, 'lib/typescript.js');
    const before = fs.readFileSync(file, 'utf8');
    const line = before.split('\n').length;
    fs.appendFileSync(file, '\n// local adjustment\n');
    expect(run('check')).not.toContain('differs from');
    expect(run('check', '--verbose', '--no-cache')).not.toContain('differs from');
    const report = run('check', '--verbose');
    expect(report).toContain('typescript.js differs from the cached patch at installed line ' + line);
    expect(report).not.toContain('local adjustment');
    expect(fs.readFileSync(file, 'utf8')).toEqual(before + '\n// local adjustment\n');

    fs.renameSync(cache, path.join(dir, 'unused'));
    expect(run('check', '--verbose')).not.toContain('differs from');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}, 30000);
