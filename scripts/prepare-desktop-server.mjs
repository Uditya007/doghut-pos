import fs from 'node:fs';
import path from 'node:path';

const projectRoot = process.cwd();
const standaloneDir = path.join(projectRoot, '.next', 'standalone');
const staticDir = path.join(projectRoot, '.next', 'static');
const publicDir = path.join(projectRoot, 'public');
const targetServerDir = path.join(projectRoot, 'desktop', 'server');

function findServerRoot(dir) {
  if (fs.existsSync(path.join(dir, 'server.js'))) {
    return dir;
  }
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.isDirectory() && entry.name !== 'node_modules' && !entry.name.startsWith('.')) {
      const candidate = findServerRoot(path.join(dir, entry.name));
      if (candidate) return candidate;
    }
  }
  return null;
}

if (!fs.existsSync(standaloneDir)) {
  console.error('Error: .next/standalone does not exist. Run `npm run build` first.');
  process.exit(1);
}

const actualStandaloneRoot = findServerRoot(standaloneDir);
if (!actualStandaloneRoot) {
  console.error('Error: Could not locate server.js inside .next/standalone.');
  process.exit(1);
}

console.log(`Preparing embedded desktop server from ${actualStandaloneRoot} -> ${targetServerDir}`);

fs.rmSync(targetServerDir, { recursive: true, force: true });
fs.mkdirSync(targetServerDir, { recursive: true });

fs.cpSync(actualStandaloneRoot, targetServerDir, { recursive: true, dereference: true });

// Ensure top-level node_modules from .next/standalone is also copied if standalone nested inside a subdir
const topNodeModules = path.join(standaloneDir, 'node_modules');
const targetNodeModules = path.join(targetServerDir, 'node_modules');
if (actualStandaloneRoot !== standaloneDir && fs.existsSync(topNodeModules)) {
  fs.cpSync(topNodeModules, targetNodeModules, { recursive: true, dereference: true });
}

if (fs.existsSync(staticDir)) {
  const targetStatic = path.join(targetServerDir, '.next', 'static');
  fs.mkdirSync(path.dirname(targetStatic), { recursive: true });
  fs.cpSync(staticDir, targetStatic, { recursive: true, dereference: true });
}

if (fs.existsSync(publicDir)) {
  const targetPublic = path.join(targetServerDir, 'public');
  fs.cpSync(publicDir, targetPublic, { recursive: true, dereference: true });
}

console.log('Desktop standalone server bundle ready.');
