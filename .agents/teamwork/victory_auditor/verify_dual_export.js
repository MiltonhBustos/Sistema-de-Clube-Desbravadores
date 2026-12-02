const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const baseDir = path.resolve('frontend');
const exportDir1 = 'C:\\Users\\Milton\\Desktop\\frontend';
const exportDir2 = 'C:\\Users\\Milton\\Desktop\\BookWorms-Frontend';

function hashFile(filePath) {
  const buf = fs.readFileSync(filePath);
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function walk(dir, rel = '') {
  let results = [];
  const list = fs.readdirSync(path.join(dir, rel), { withFileTypes: true });
  for (const item of list) {
    const itemRel = rel ? path.join(rel, item.name) : item.name;
    if (item.isDirectory()) {
      if (item.name !== 'node_modules' && item.name !== '.git') {
        results = results.concat(walk(dir, itemRel));
      }
    } else {
      results.push(itemRel);
    }
  }
  return results;
}

console.log('Auditing dual export bit-for-bit parity...');

if (!fs.existsSync(exportDir1)) {
  console.error('Export directory 1 does not exist:', exportDir1);
  process.exit(1);
}
if (!fs.existsSync(exportDir2)) {
  console.error('Export directory 2 does not exist:', exportDir2);
  process.exit(1);
}

// Check src files
const srcFiles = walk(path.join(baseDir, 'src'));
console.log(`Found ${srcFiles.length} files under frontend/src.`);

let mismatches = 0;
let missingFiles = 0;

for (const rel of srcFiles) {
  const originalFile = path.join(baseDir, 'src', rel);
  const target1File = path.join(exportDir1, 'src', rel);
  const target2File = path.join(exportDir2, 'src', rel);

  const hashOriginal = hashFile(originalFile);

  if (!fs.existsSync(target1File)) {
    console.error(`Missing in Export 1: src/${rel}`);
    missingFiles++;
  } else {
    const hash1 = hashFile(target1File);
    if (hashOriginal !== hash1) {
      console.error(`SHA-256 Mismatch in Export 1: src/${rel}`);
      mismatches++;
    }
  }

  if (!fs.existsSync(target2File)) {
    console.error(`Missing in Export 2: src/${rel}`);
    missingFiles++;
  } else {
    const hash2 = hashFile(target2File);
    if (hashOriginal !== hash2) {
      console.error(`SHA-256 Mismatch in Export 2: src/${rel}`);
      mismatches++;
    }
  }
}

// Also check top-level frontend configuration files
const rootFiles = ['package.json', 'vite.config.js', 'index.html'];
for (const rf of rootFiles) {
  const orig = path.join(baseDir, rf);
  if (fs.existsSync(orig)) {
    const hOrig = hashFile(orig);
    const t1 = path.join(exportDir1, rf);
    const t2 = path.join(exportDir2, rf);
    if (fs.existsSync(t1)) {
      if (hashFile(t1) !== hOrig) {
        console.error(`SHA-256 Mismatch in Export 1: ${rf}`);
        mismatches++;
      }
    }
    if (fs.existsSync(t2)) {
      if (hashFile(t2) !== hOrig) {
        console.error(`SHA-256 Mismatch in Export 2: ${rf}`);
        mismatches++;
      }
    }
  }
}

console.log(`Dual Export Audit Summary:`);
console.log(`- Files audited per target: ${srcFiles.length + rootFiles.length}`);
console.log(`- Total Missing Files: ${missingFiles}`);
console.log(`- Total SHA-256 Mismatches: ${mismatches}`);

if (missingFiles === 0 && mismatches === 0) {
  console.log('PARITY CONFIRMED: 100% bit-for-bit SHA-256 identical across both export locations.');
  process.exit(0);
} else {
  console.log('PARITY REJECTED.');
  process.exit(1);
}
