const fs = require('node:fs');
const path = require('node:path');

exports.default = async function afterPack(context) {
  const srcModules = path.join(__dirname, 'server', 'node_modules');
  const destModules = path.join(context.appOutDir, 'resources', 'server', 'node_modules');

  if (!fs.existsSync(srcModules)) {
    throw new Error(`afterPack: missing ${srcModules}`);
  }

  console.log(`afterPack: copying Next.js runtime dependencies to ${destModules}`);
  fs.rmSync(destModules, { recursive: true, force: true });
  fs.cpSync(srcModules, destModules, { recursive: true, dereference: true });
};
