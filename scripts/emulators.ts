import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

// A partial private setup should fail loudly instead of silently using the fixture.
const hasConfig = existsSync('firebase.json');
if (hasConfig !== existsSync('firestore.rules')) {
  throw new Error('Local Firebase tests require both firebase.json and firestore.rules, or neither.');
}
const config = hasConfig ? 'firebase.json' : 'firebase.emulators.json';
console.log(`Starting demo emulators with ${config}`);
const cli = fileURLToPath(import.meta.resolve('firebase-tools/lib/bin/firebase.js'));
const result = spawnSync(process.execPath, [
  cli, 'emulators:exec', '--project', 'demo-cozy-reading-corner', '--config', config,
  '--only', 'auth,firestore', process.argv[2],
], { stdio: 'inherit' });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
