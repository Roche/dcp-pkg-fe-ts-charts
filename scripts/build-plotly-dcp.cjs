const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { execSync } = require('child_process');
const esbuild = require('esbuild');

const projectRoot = path.resolve(__dirname, '..');
const vendorDir = path.join(projectRoot, 'src', 'vendor');
const outFile = path.join(vendorDir, 'plotly-dcp.js');
// Pins the exact upstream commit (tags can be moved) and records the bundle hash.
// Verified on every build by scripts/verify-plotly-dcp.cjs.
const lockFile = path.join(vendorDir, 'plotly-dcp.lock.json');

const traceModules = ['bar', 'scatter', 'histogram', 'heatmap', 'box', 'pie', 'scatterpolar'];

function sh(command, cwd) {
    execSync(command, {
        cwd,
        stdio: 'inherit',
        env: process.env
    });
}

function installPlotlyDependencies(plotlyRepoDir) {
    const npmArgs = '--ignore-scripts --no-audit --no-fund';
    const lockFilePath = path.join(plotlyRepoDir, 'package-lock.json');

    if (fs.existsSync(lockFilePath)) {
        // Prefer deterministic installs to avoid surprise transitive dependency changes in CI.
        sh(`npm ci ${npmArgs}`, plotlyRepoDir);
        return;
    }

    sh(`npm i ${npmArgs}`, plotlyRepoDir);
}

function git(args, cwd) {
    return execSync(`git ${args}`, { cwd, encoding: 'utf8' }).trim();
}

function readLock() {
    return JSON.parse(fs.readFileSync(lockFile, 'utf8'));
}

function getPlotlyVersion() {
    // Use the installed package version to select a matching upstream tag.
    const version = require('plotly.js/package.json').version;
    if (!version) {
        throw new Error('Unable to resolve plotly.js version from node_modules');
    }

    return version;
}

async function buildFromPlotlySource() {
    const plotlyVersion = getPlotlyVersion();
    const lock = readLock();
    if (lock.plotlyVersion !== plotlyVersion) {
        throw new Error(
            `Installed plotly.js is ${plotlyVersion}, but ${path.relative(projectRoot, lockFile)} pins ${lock.plotlyVersion}. ` +
            `To upgrade: look up the commit of tag v${plotlyVersion} on https://github.com/plotly/plotly.js ` +
            '(the "^{}" line of `git ls-remote https://github.com/plotly/plotly.js refs/tags/v<version>*`), ' +
            'review the upstream changes, then update plotlyVersion, tag and commit in the lock file.'
        );
    }
    const plotlyTag = lock.tag;
    const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'plotly-custom-bundle-'));
    const plotlyRepoDir = path.join(tempRoot, 'plotly.js');
    const plotlyDistFile = path.join(plotlyRepoDir, 'dist', 'plotly-dcp.min.js');

    console.log(`[plotly] Building custom bundle from upstream tag ${plotlyTag} @ ${lock.commit}`);

    try {
        sh(`git clone --depth 1 --branch ${plotlyTag} https://github.com/plotly/plotly.js.git ${plotlyRepoDir}`);
        const clonedCommit = git('rev-parse HEAD', plotlyRepoDir);
        if (clonedCommit !== lock.commit) {
            throw new Error(`Upstream tag ${plotlyTag} now points to ${clonedCommit}, expected pinned commit ${lock.commit}. Refusing to build.`);
        }
        // Keep optional deps (esbuild platform binaries) but skip install scripts to avoid node-gyp/Python requirements in CI.
        installPlotlyDependencies(plotlyRepoDir);
        sh(`npm run custom-bundle -- --traces ${traceModules.join(',')} --out dcp`, plotlyRepoDir);

        if (!fs.existsSync(plotlyDistFile)) {
            throw new Error(`Expected custom bundle was not generated: ${plotlyDistFile}`);
        }

        const entryContents = [
            `const PlotlyMod = require(${JSON.stringify(plotlyDistFile)});`,
            'const Plotly = PlotlyMod && PlotlyMod.default ? PlotlyMod.default : PlotlyMod;',
            "if (!Plotly || typeof Plotly.newPlot !== 'function') throw new Error('Invalid Plotly custom bundle output');",
            'module.exports = Plotly;'
        ].join('\n');

        await esbuild.build({
            stdin: {
                contents: entryContents,
                loader: 'js',
                resolveDir: projectRoot,
                sourcefile: 'plotly-dcp-source-entry.cjs'
            },
            outfile: outFile,
            bundle: true,
            format: 'esm',
            platform: 'browser',
            target: ['es2018'],
            minify: true,
            legalComments: 'none'
        });

        const sha256 = crypto.createHash('sha256').update(fs.readFileSync(outFile)).digest('hex');
        fs.writeFileSync(lockFile, JSON.stringify({ ...lock, sha256 }, null, 2) + '\n');
        console.log(`[ok] sha256 ${sha256} recorded in ${path.relative(projectRoot, lockFile)} - commit it together with the bundle`);
        console.log(`[ok] Built Plotly DCP bundle from source: ${path.relative(projectRoot, outFile)} (traces: ${traceModules.join(', ')})`);
    } finally {
        fs.rmSync(tempRoot, { recursive: true, force: true });
    }
}

async function build() {
    try {
        fs.mkdirSync(vendorDir, { recursive: true });
        await buildFromPlotlySource();
    } catch (error) {
        console.error(error.message);
        process.exit(1);
    }
}

build();
