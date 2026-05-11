import fs from 'fs';
import path from 'path';
import http from 'http';

const FILE = path.resolve(__dirname, '../data/sample-telemetry.json');
const HOST = 'localhost';
const PORT = parseInt(process.env.PORT ?? '3000', 10);
const PATH = '/api/v1/telemetry';

const body = fs.readFileSync(FILE, 'utf-8');
const records: unknown[] = JSON.parse(body);

console.log(`\nPosting ${records.length} records from ${path.basename(FILE)} to http://${HOST}:${PORT}${PATH}\n`);

const req = http.request({ host: HOST, port: PORT, path: PATH, method: 'POST', headers: { 'Content-Type': 'application/json' } }, (res) => {
  let data = '';
  res.on('data', (chunk) => (data += chunk));
  res.on('end', () => {
    const result = JSON.parse(data);
    console.log(`HTTP ${res.statusCode}\n`);
    console.log(`  Ingested : ${result.ingested}`);
    console.log(`  Failed   : ${result.failed}`);

    if (result.errors.length > 0) {
      console.log('\n  Validation errors:');
      for (const err of result.errors) {
        console.log(`    [index ${err.index}] ${err.droneId ?? 'unknown droneId'} — ${err.reason}`);
      }
    }

    if (result.records.length > 0) {
      console.log('\n  Stored records:');
      for (const r of result.records) {
        console.log(`    ${r.id}  ${r.droneId}  ${r.eventType}  battery=${r.telemetryData.battery ?? 'n/a'}%`);
      }
    }

    console.log('');
  });
});

req.on('error', (err) => {
  console.error(`\nCould not connect to server: ${err.message}`);
  console.error('Make sure the server is running:  npm run dev\n');
  process.exit(1);
});

req.write(body);
req.end();
