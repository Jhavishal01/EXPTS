const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..', '..', '..');
const vendorDir = path.join(projectRoot, 'public', 'assets', 'vendor');

const filesToCopy = [
  {
    src: path.join(projectRoot, 'node_modules', 'chart.js', 'dist', 'chart.umd.js'),
    dest: path.join(vendorDir, 'chart.umd.min.js')
  },
  {
    src: path.join(projectRoot, 'node_modules', 'lucide', 'dist', 'umd', 'lucide.min.js'),
    dest: path.join(vendorDir, 'lucide.min.js')
  }
];

function copyVendors() {
  try {
    fs.mkdirSync(vendorDir, { recursive: true });
    for (const item of filesToCopy) {
      if (fs.existsSync(item.src)) {
        fs.copyFileSync(item.src, item.dest);
      } else {
        // Fallback check for minified chart.js filename in different patch versions
        if (item.src.endsWith('chart.umd.js')) {
          const alt = item.src.replace('chart.umd.js', 'chart.umd.min.js');
          if (fs.existsSync(alt)) {
            fs.copyFileSync(alt, item.dest);
          }
        }
      }
    }
  } catch (err) {
    console.warn('[copyVendors] Warning:', err.message);
  }
}

copyVendors();
