'use strict';

/**
 * Builds Croaker 16x9.app (ad-hoc signed for local Apple Silicon & Intel macOS)
 * and Croaker-16x9-<arch>.dmg from the single 16x9-Version/index.html without duplicating game code.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { packager } = require('@electron/packager');

const APP_DIR = path.resolve(__dirname, '..');
const EDITION_ROOT = path.resolve(APP_DIR, '..');
const ROOT_INDEX_HTML = path.join(EDITION_ROOT, 'index.html');
const DIST_DIR = path.join(APP_DIR, 'dist');
const ASSETS_DIR = path.join(APP_DIR, 'assets');
const ICON_ICNS = path.join(ASSETS_DIR, 'icon.icns');
const ICON_PNG = path.join(ASSETS_DIR, 'icon.png');

const appOnly = process.argv.includes('--app-only');
const archArg = process.argv.find(a => a.startsWith('--arch='));
const targetArch = archArg ? archArg.split('=')[1] : process.arch;

function codesignPath(targetPath) {
  execFileSync('/usr/bin/codesign', ['--force', '--sign', '-', targetPath], {
    stdio: 'pipe'
  });
}

function adHocSignAppBundle(appBundlePath) {
  try {
    execFileSync('/usr/bin/xattr', ['-cr', appBundlePath], { stdio: 'pipe' });
  } catch (_) {}

  const frameworksDir = path.join(appBundlePath, 'Contents', 'Frameworks');
  if (fs.existsSync(frameworksDir)) {
    const entries = fs.readdirSync(frameworksDir);

    for (const name of entries) {
      const full = path.join(frameworksDir, name);
      if (name.endsWith('.framework')) {
        const versionCurrent = path.join(full, 'Versions', 'Current');
        const librariesDir = path.join(versionCurrent, 'Libraries');
        if (fs.existsSync(librariesDir)) {
          for (const lib of fs.readdirSync(librariesDir)) {
            if (lib.endsWith('.dylib')) {
              codesignPath(path.join(librariesDir, lib));
            }
          }
        }
        const helpersDir = path.join(versionCurrent, 'Helpers');
        if (fs.existsSync(helpersDir)) {
          for (const helper of fs.readdirSync(helpersDir)) {
            codesignPath(path.join(helpersDir, helper));
          }
        }
        codesignPath(full);
      }
    }

    for (const name of entries) {
      if (name.endsWith('.app')) {
        codesignPath(path.join(frameworksDir, name));
      }
    }
  }

  codesignPath(appBundlePath);

  execFileSync('/usr/bin/codesign', ['--verify', '--deep', '--strict', '--verbose=2', appBundlePath], {
    stdio: 'inherit'
  });
}

async function main() {
  if (!fs.existsSync(ROOT_INDEX_HTML)) {
    throw new Error(`Missing game file: ${ROOT_INDEX_HTML}`);
  }

  if (!fs.existsSync(ICON_ICNS) || !fs.existsSync(ICON_PNG) || process.argv.includes('--regen-icon')) {
    execFileSync(process.execPath, [path.join(__dirname, 'generate-icon.js')], { stdio: 'inherit' });
  }

  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), 'croaker16x9-stage-'));
  const buildOutDir = fs.mkdtempSync(path.join(os.tmpdir(), 'croaker16x9-out-'));
  const pkg = JSON.parse(fs.readFileSync(path.join(APP_DIR, 'package.json'), 'utf8'));
  const runtimePkg = {
    name: 'croaker-16x9',
    productName: 'Croaker 16x9',
    version: pkg.version || '1.0.0',
    description: pkg.description,
    main: 'main.js'
  };

  try {
    fs.writeFileSync(path.join(stageDir, 'package.json'), JSON.stringify(runtimePkg, null, 2));
    fs.copyFileSync(path.join(APP_DIR, 'main.js'), path.join(stageDir, 'main.js'));
    fs.copyFileSync(path.join(APP_DIR, 'preload.js'), path.join(stageDir, 'preload.js'));
    fs.copyFileSync(ROOT_INDEX_HTML, path.join(stageDir, 'index.html'));
    fs.mkdirSync(path.join(stageDir, 'assets'), { recursive: true });
    fs.copyFileSync(ICON_PNG, path.join(stageDir, 'assets', 'icon.png'));

    const electronPkg = JSON.parse(
      fs.readFileSync(path.join(APP_DIR, 'node_modules', 'electron', 'package.json'), 'utf8')
    );

    console.log(`Packaging Croaker 16x9.app (darwin/${targetArch}, Electron ${electronPkg.version})...`);

    const appPaths = await packager({
      dir: stageDir,
      name: 'Croaker 16x9',
      platform: 'darwin',
      arch: targetArch,
      electronVersion: electronPkg.version,
      out: buildOutDir,
      overwrite: true,
      icon: ICON_ICNS,
      appBundleId: 'com.croaker.arcade.wide',
      appCategoryType: 'public.app-category.arcade-games',
      osxSign: false,
      osxNotarize: false,
      quiet: false
    });

    const tempOutFolder = appPaths[0];
    const tempAppPath = path.join(tempOutFolder, 'Croaker 16x9.app');

    console.log('Ad-hoc signing Croaker 16x9.app (sealing frameworks, helpers, Info.plist, and resources)...');
    adHocSignAppBundle(tempAppPath);

    fs.mkdirSync(DIST_DIR, { recursive: true });
    const finalOutFolder = path.join(DIST_DIR, path.basename(tempOutFolder));
    fs.rmSync(finalOutFolder, { recursive: true, force: true });
    execFileSync('/bin/cp', ['-R', tempOutFolder, finalOutFolder]);
    const appBundlePath = path.join(finalOutFolder, 'Croaker 16x9.app');
    console.log('\nBuilt & ad-hoc signed .app bundle:', appBundlePath);

    if (appOnly) {
      return;
    }

    const dmgStage = fs.mkdtempSync(path.join(os.tmpdir(), 'croaker16x9-dmg-'));
    const dmgOut = path.join(DIST_DIR, `Croaker-16x9-${targetArch}.dmg`);
    try {
      execFileSync('/bin/cp', ['-R', tempAppPath, path.join(dmgStage, 'Croaker 16x9.app')]);
      fs.symlinkSync('/Applications', path.join(dmgStage, 'Applications'));

      if (fs.existsSync(dmgOut)) fs.unlinkSync(dmgOut);
      console.log(`Creating compressed DMG: ${dmgOut}...`);
      execFileSync('/usr/bin/hdiutil', [
        'create',
        '-volname', 'Croaker 16x9',
        '-srcfolder', dmgStage,
        '-ov',
        '-format', 'UDZO',
        dmgOut
      ], { stdio: 'inherit' });
      console.log('\nBuilt .dmg installer:', dmgOut);
    } finally {
      fs.rmSync(dmgStage, { recursive: true, force: true });
    }
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
    fs.rmSync(buildOutDir, { recursive: true, force: true });
  }
}

main().catch((err) => {
  console.error('Build failed:', err);
  process.exit(1);
});
