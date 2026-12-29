import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { VERSION } from '../shared/constants.js';

test('the lobby shows the version that the program and the downloads carry', () => {
  const main = readFileSync(new URL('../cmd/lancients/main.go', import.meta.url), 'utf8');
  assert.equal(VERSION, /--product-version (\S+)/.exec(main)?.[1]);
});
