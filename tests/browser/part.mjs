// The browser tests in two parts of about the same length, for two computers beside each other: node tests/browser/part.mjs 1
// The second part is whatever is not in the first, so a new file is never forgotten.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = fileURLToPath(new URL('.', import.meta.url)), FIRST = ['shapes', 'site', 'music', 'shortcuts', 'behind'].map((name) => name + '.test.mjs');
const all = readdirSync(HERE).filter((name) => name.endsWith('.test.mjs')).sort(), missing = FIRST.filter((name) => !all.includes(name)), part = process.argv[2];
if (missing.length || !['1', '2'].includes(part)) throw new Error(missing.length ? 'Not there any more: ' + missing : 'Which part, 1 or 2?');
const files = part === '1' ? FIRST : all.filter((name) => !FIRST.includes(name));
console.log('Part ' + part + ': ' + files.join(', '));
process.exit(spawnSync(process.execPath, ['--test', '--test-concurrency=2', ...files.map((name) => HERE + name)], { stdio: 'inherit' }).status ?? 1);
