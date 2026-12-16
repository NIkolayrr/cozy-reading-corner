import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inspectFile } from '../../scripts/security.ts';

const sample = 'AIza' + 'x'.repeat(35);

test('only the configured Firebase browser key can appear in the release', () => {
  assert.throws(() => inspectFile('src/app.ts', sample), /Unexpected Google/);
  assert.throws(() => inspectFile('dist/app.js', sample + ' ' + sample.replaceAll('x', 'y'), sample), /Unexpected Google/);
  assert.equal(inspectFile('dist/app.js', sample, sample), true);
  assert.equal(inspectFile('firebase.emulators.json', '{"firestore":{}}'), false);
});

test('rejects private configuration and credentials even for production', () => {
  for (const path of [
    '.env', 'public/.env.production', 'private.pem', 'assets/serviceAccount.json',
    'firebase.json', '.firebaserc', 'dist/firestore.rules', 'credentials.json', 'client_secret_123.json',
  ]) {
    assert.throws(() => inspectFile(path, '', sample), /Private configuration/);
  }
  for (const text of ['-----BEGIN ' + 'PRIVATE KEY-----', JSON.stringify({ type: 'service_account' }), 'ghp_' + 'a'.repeat(36)]) {
    assert.throws(() => inspectFile('app.js', text, sample), /private credential/);
  }
});
