import fs from 'fs';
import { TsModule } from '../module';
import { readFileWithLock } from '../utils';

/** Compare against a snapshot of the same patch, never the original unpatched backup. */
export function getCacheDrift(tsModule: TsModule): string | undefined {
  const { cacheKey, moduleContentFilePath, patchedCachePaths, moduleFile } = tsModule;
  const detail = moduleFile.patchDetail;
  if (!detail || !/^[a-f0-9]{32}$/.test(cacheKey)) return;

  const snapshot = patchedCachePaths.js;
  if (!fs.existsSync(snapshot)) return;

  let cached: string;
  let installed: string;
  try {
    for (const file of [ snapshot, moduleContentFilePath ]) {
      const stat = fs.lstatSync(file);
      if (!stat.isFile() || stat.size > 16 * 1024 * 1024) return;
    }
    cached = readFileWithLock(snapshot);
    installed = readFileWithLock(moduleContentFilePath);
  } catch {
    return; // The cache may have been cleared during the check.
  }

  const header = detail.toHeader() + '\n';
  if (cached === installed || !cached.startsWith(header) || !installed.startsWith(header)) return;

  const message = tsModule.moduleName + ' differs from the cached patch';
  const { createPatch } = require('diff') as typeof import('diff');
  const { patchCoordinates } = require('@mattbusel/throng-review/coordinates') as
    typeof import('@mattbusel/throng-review/coordinates.mjs');

  const patch = createPatch('module', cached, installed, '', '', { context: 0, maxEditLength: 200, timeout: 500 });
  if (patch) {
    for (const row of patchCoordinates(patch)) {
      if (row.type === 'added') return message + ' at installed line ' + row.newLine;
      if (row.type === 'removed') return message + ' at cached line ' + row.oldLine;
    }
  }

  return message;
}
