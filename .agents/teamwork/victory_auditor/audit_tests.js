const fs = require('fs');
const path = require('path');

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  fs.readdirSync(dir, { withFileTypes: true }).forEach(d => {
    const p = path.join(dir, d.name);
    if (d.isDirectory()) walk(p, out);
    else if (p.endsWith('.spec.ts')) out.push(p);
  });
  return out;
}

const files = [...walk('backend/src'), ...walk('backend/test')];
let totalTests = 0;
let suspiciousTests = 0;

files.forEach(f => {
  const content = fs.readFileSync(f, 'utf8');
  // Match test or it blocks
  const itMatches = content.match(/(?:it|test)\s*\(\s*['"`]/g) || [];
  totalTests += itMatches.length;

  // Split by test/it block start
  const parts = content.split(/(?:it|test)\s*\(/);
  for (let i = 1; i < parts.length; i++) {
    const block = parts[i];
    // Find matching opening brace to closing
    if (!block.includes('expect(') && !block.includes('assert')) {
      console.log('Suspicious test block without expect:', f, 'part index:', i);
      suspiciousTests++;
    }
  }
});

console.log('Audited Spec Files:', files.length);
console.log('Total Test Count Identified:', totalTests);
console.log('Suspicious Tests Without Expect/Assert:', suspiciousTests);
