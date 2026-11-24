// Verifies the committed Plotly bundle against src/vendor/plotly-dcp.lock.json:
// - the bundle's sha256 must match the recorded hash (any change to the 1.2 MB file must also
//   change the lock file, which is small and reviewable)
// - the plotly.js devDependency must be the version the bundle was built from, so SCA tools
//   (npm audit, osv-scanner, Renovate) report advisories for the Plotly code that actually ships.
// Runs as part of `npm run build`. Update the lock only via `npm run bundle:plotly`.
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const projectRoot = path.resolve(__dirname, '..');
const vendorDir = path.join(projectRoot, 'src', 'vendor');
const lockFile = path.join(vendorDir, 'plotly-dcp.lock.json');

function fail(message) {
    console.error(`[plotly] verification failed: ${message}`);
    process.exit(1);
}

const lock = JSON.parse(fs.readFileSync(lockFile, 'utf8'));
const bundleFile = path.join(vendorDir, lock.bundle);

if (!fs.existsSync(bundleFile)) {
    fail(`bundle ${path.relative(projectRoot, bundleFile)} not found`);
}

const actualHash = crypto.createHash('sha256').update(fs.readFileSync(bundleFile)).digest('hex');
if (actualHash !== lock.sha256) {
    fail(
        `${lock.bundle} sha256 is ${actualHash}, lock file expects ${lock.sha256}. ` +
        'The bundle was changed without rebuilding it via `npm run bundle:plotly`.'
    );
}

const pkg = JSON.parse(fs.readFileSync(path.join(projectRoot, 'package.json'), 'utf8'));
const declared = pkg.devDependencies?.['plotly.js'];
if (declared !== lock.plotlyVersion) {
    fail(
        `package.json devDependencies["plotly.js"] is ${JSON.stringify(declared)}, ` +
        `but the bundle was built from plotly.js ${lock.plotlyVersion}. Pin it exactly to the bundled version.`
    );
}

console.log(`[ok] ${lock.bundle} matches plotly.js ${lock.plotlyVersion} @ ${lock.commit.slice(0, 12)} (sha256 ${actualHash.slice(0, 12)}…)`);
