/**
 * Copies sample telemetry files into data/inbox/ to demonstrate the file watcher.
 * Run with the server already started: npm run dev in one terminal, npm run watcher:demo in another.
 */
import fs from 'fs';
import path from 'path';

const INBOX = path.resolve('data/inbox');
const SAMPLES = path.resolve('data');

const files = [
  { src: path.join(SAMPLES, 'sample-telemetry.json'), dest: path.join(INBOX, 'sample-telemetry.json') },
  { src: path.join(SAMPLES, 'sample-telemetry.csv'), dest: path.join(INBOX, 'sample-telemetry.csv') },
];

for (const { src, dest } of files) {
  if (!fs.existsSync(src)) {
    console.error(`Source file not found: ${src}`);
    process.exit(1);
  }
  fs.copyFileSync(src, dest);
  console.log(`Dropped: ${path.basename(dest)} → data/inbox/`);
}

console.log('\nWatch the server logs — files will be picked up, ingested, and moved to data/processed/');
