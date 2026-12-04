const fs = require('fs');
const path = require('path');

const filePath = path.resolve(__dirname, '../src/app/dashboard/settings/SettingsClient.tsx');
let content = fs.readFileSync(filePath, 'utf8');

// Normalize CRLF to LF temporarily
const isCRLF = content.includes('\r\n');
if (isCRLF) {
  content = content.replace(/\r\n/g, '\n');
}

const marker = '      {/* ============================================================\n          ONGLET CONFIDENTIALITÉ SECRÉTARIAT (RÉSERVÉ AU MÉDECIN)\n         ============================================================ */}';

const parts = content.split(marker);
console.log('Total occurrences found:', parts.length - 1);

if (parts.length === 4) {
  const endPrivacyMarker = '      )}\n\n';
  const endIdx1 = parts[1].indexOf(endPrivacyMarker);
  const cleanPart1 = parts[1].substring(endIdx1 + endPrivacyMarker.length);

  const endIdx3 = parts[3].indexOf(endPrivacyMarker);
  const cleanPart3 = parts[3].substring(endIdx3 + endPrivacyMarker.length);

  let cleanContent = parts[0] + cleanPart1 + marker + parts[2] + cleanPart3;
  if (isCRLF) {
    cleanContent = cleanContent.replace(/\n/g, '\r\n');
  }
  fs.writeFileSync(filePath, cleanContent, 'utf8');
  console.log('Successfully cleaned spurious privacy tabs, kept only the single valid one!');
} else {
  console.log('Unexpected number of occurrences:', parts.length);
}
