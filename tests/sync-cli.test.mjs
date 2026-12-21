import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseArgs, resolveSource } from '../scripts/sync-epdk.mjs';

describe('sync CLI', () => {
  it('parses dry-run, limit and file flags', () => {
    const args = parseArgs(['--dry-run', '--limit', '10', '--file', 'data/epdk.sample.json']);
    assert.equal(args.dryRun, true);
    assert.equal(args.limit, 10);
    assert.equal(args.file, 'data/epdk.sample.json');
  });

  it('prefers --file, then EPDK_LOCAL_JSON, then remote URL', () => {
    assert.deepEqual(
      resolveSource({ file: 'local.json' }, { EPDK_LOCAL_JSON: 'env.json' }),
      { type: 'file', path: 'local.json' },
    );
    assert.deepEqual(
      resolveSource({}, { EPDK_LOCAL_JSON: 'env.json' }),
      { type: 'file', path: 'env.json' },
    );
    assert.equal(resolveSource({}, {}).type, 'remote');
  });
});
