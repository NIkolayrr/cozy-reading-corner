import { execFileSync } from 'node:child_process';
import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join } from 'node:path';

const browserKey = /AIza[\w-]{35}/g;
const privateFiles = new Set([
  '.firebaserc', 'firebase.json', 'firestore.rules', 'firestore.indexes.json', 'storage.rules',
  'database.rules.json', 'firebase-export-metadata.json', '.npmrc', 'credentials.json',
  'application_default_credentials.json',
]);
const credentials = [
  /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/,
  /"type"\s*:\s*"service_account"/,
  /"private_key"\s*:\s*"[^"]+"/,
  /\b(?:gh[pousr]_[A-Za-z0-9]{36,}|github_pat_[A-Za-z0-9_]{80,})\b/,
  /GOCSPX-[\w-]{20,}/,
];

export function inspectFile(path: string, text: string, allowedKey?: string) {
  const name = basename(path).toLowerCase();
  if (privateFiles.has(name) || /^\.env(?:\.|$)|\.(pem|key|p12|pfx)$|(?:firebase-adminsdk|service[-_]?account|client_secret).*\.json$/.test(name)) {
    throw new Error('Private configuration file');
  }
  if (credentials.some((pattern) => pattern.test(text))) throw new Error('Possible private credential');
  const keys = text.match(browserKey) ?? [];
  if (keys.some((key) => key !== allowedKey)) throw new Error('Unexpected Google API key');
  return keys.length > 0;
}

function checkFiles() {
  const release = process.argv.includes('--dist');
  const allowedKey = release ? process.env.VITE_FIREBASE_API_KEY?.trim() : undefined;
  if (release && !/^AIza[\w-]{35}$/.test(allowedKey ?? '')) {
    throw new Error('Set the FIREBASE_API_KEY repository secret to the Firebase browser key.');
  }
  const files = release
    ? readdirSync('dist', { recursive: true, encoding: 'utf8' }).map((name) => join('dist', name))
    : execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\0').filter(Boolean);

  let foundKey = false;
  for (const file of files) {
    const stat = lstatSync(file, { throwIfNoEntry: false });
    if (!stat || stat.isDirectory()) continue;
    if (!stat.isFile()) throw new Error('Unexpected link or non-regular file in site sources.');
    if (release && /\/\.|\.map$/i.test(file)) throw new Error('Hidden files and source maps cannot be published.');
    try {
      const hasKey = inspectFile(file, readFileSync(file, 'utf8'), allowedKey);
      if (hasKey && !file.endsWith('.js')) throw new Error('Unexpected key outside the application bundle');
      foundKey ||= hasKey;
    } catch (error) {
      // Only report the path and type of problem. Never print matching content.
      const reason = error instanceof Error ? error.message : 'File check failed';
      throw new Error(`${reason} in ${JSON.stringify(file)}`);
    }
  }
  if (release && !foundKey) throw new Error('Firebase is missing from the production bundle.');
  console.log(`Security checks passed for ${files.length} ${release ? 'release' : 'repository'} entries.`);
}

if (import.meta.main) checkFiles();
