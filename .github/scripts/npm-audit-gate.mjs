// Puerta de auditoría npm para la CI: falla (exit 1) con cualquier aviso high o critical,
// salvo las excepciones documentadas abajo, que también fallan al vencer.
// Uso: npm audit --json > audit.json; node npm-audit-gate.mjs audit.json
import { readFileSync } from 'node:fs';

const BLOCKING = new Set(['high', 'critical']);

// Excepciones aceptadas temporalmente (Prompt 4.0, 11-12-2026).
const EXCEPTIONS = [
  {
    ghsa: 'GHSA-2756-j7rr-9464',
    package: 'unzipper',
    expires: '2027-03-31',
    reason:
      'Llega por exceljs 4.4.0 (última versión). unzipper solo se usa para LEER .xlsx en Node; ' +
      'la app solo exporta y Vite empaqueta el build de navegador de exceljs (dist/exceljs.min.js, usa jszip), ' +
      'que no incluye unzipper. La única corrección de npm es bajar a exceljs 1.7.0 (cambio mayor).',
  },
];

const report = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const today = new Date().toISOString().slice(0, 10);
const blocking = [];
const accepted = [];

for (const [name, vuln] of Object.entries(report.vulnerabilities ?? {})) {
  for (const via of vuln.via ?? []) {
    if (typeof via !== 'object' || !BLOCKING.has(via.severity)) continue;
    const ghsa = (via.url ?? '').split('/').pop();
    const exception = EXCEPTIONS.find((e) => e.ghsa === ghsa && e.package === name);
    if (exception && today <= exception.expires) accepted.push(`${name} ${ghsa} (${via.severity}) hasta ${exception.expires}`);
    else blocking.push(`${name} ${ghsa || via.title} (${via.severity})${exception ? ' — excepción vencida' : ''}`);
  }
}

const counts = report.metadata?.vulnerabilities ?? {};
console.log('Resumen npm audit:', JSON.stringify(counts));
for (const line of accepted) console.log('Aceptada (documentada):', line);
if (blocking.length) {
  for (const line of blocking) console.error('BLOQUEA:', line);
  process.exit(1);
}
console.log('Sin avisos high/critical fuera de las excepciones documentadas.');
