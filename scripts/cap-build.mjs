#!/usr/bin/env node
/**
 * Capacitor Build Script
 * Handles platform-specific Bundle ID configuration
 *
 * Usage:
 *   node scripts/cap-build.mjs ios [--open]
 *   node scripts/cap-build.mjs android [--open]
 *   node scripts/cap-build.mjs ios --dev [--open]  (use development environment)
 */

import { readFileSync, writeFileSync, copyFileSync, existsSync, rmSync } from 'fs';
import { execFileSync, execSync } from 'child_process';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const projectRoot = join(__dirname, '..');

// Platform-specific Bundle IDs
const BUNDLE_IDS = {
  ios: 'com.naturebot-lab.FerryTransit',
  android: 'com.naturebotlab.ferrytransit',
};

const CONFIG_PATH = join(projectRoot, 'capacitor.config.ts');
const OXC_BINDING_BY_ARCH = {
  arm64: '@oxc-parser/binding-darwin-arm64',
  x64: '@oxc-parser/binding-darwin-x64',
};

function readConfig() {
  return readFileSync(CONFIG_PATH, 'utf-8');
}

function writeConfig(content) {
  writeFileSync(CONFIG_PATH, content, 'utf-8');
}

function updateAppId(content, newAppId) {
  return content.replace(
    /appId:\s*['"]([^'"]+)['"]/,
    `appId: '${newAppId}'`
  );
}

function run(command, env = {}) {
  console.log(`\n> ${command}\n`);
  execSync(command, { stdio: 'inherit', cwd: projectRoot, env: { ...process.env, ...env } });
}

function nativeFirebaseProjectId(platform, appId) {
  if (platform === 'android') {
    const path = join(projectRoot, 'android/app/google-services.json');
    if (!existsSync(path)) return '';
    const config = JSON.parse(readFileSync(path, 'utf8'));
    const registered = config.client?.some(client =>
      client.client_info?.android_client_info?.package_name === appId);
    return registered ? config.project_info?.project_id ?? '' : '';
  }

  const path = join(projectRoot, 'ios/App/App/GoogleService-Info.plist');
  if (!existsSync(path)) return '';
  const read = key => execFileSync('plutil', ['-extract', key, 'raw', '-o', '-', path], { encoding: 'utf8' }).trim();
  return read('BUNDLE_ID') === appId ? read('PROJECT_ID') : '';
}

function runNpmInstall(commandArgs) {
  run(`npm install --ignore-scripts --no-audit --no-fund ${commandArgs}`);
}

function ensureNpmOptionalDeps() {
  if (process.platform !== 'darwin') return;

  const bindingPackage = OXC_BINDING_BY_ARCH[process.arch];
  if (!bindingPackage) return;

  const bindingPath = join(projectRoot, 'node_modules', bindingPackage, 'package.json');
  if (existsSync(bindingPath)) return;

  console.warn(
    `⚠️  ${bindingPackage} が見つかりません。npm optional dependency の不整合を修復するため、該当 binding のみを安全なオプション付きで追加します。`
  );
  runNpmInstall(`--no-save ${bindingPackage}`);
}

async function main() {
  const args = process.argv.slice(2);
  const platform = args[0];
  const shouldOpen = args.includes('--open');
  const isDev = args.includes('--dev');

  if (!platform || !['ios', 'android'].includes(platform)) {
    console.error('Usage: node scripts/cap-build.mjs <ios|android> [--dev] [--open]');
    process.exit(1);
  }

  const targetAppId = BUNDLE_IDS[platform];
  const envFile = isDev ? '.env.development' : '.env.production';
  const envPath = join(projectRoot, envFile);
  const targetEnvPath = join(projectRoot, '.env');

  console.log(`\n📱 Building for ${platform.toUpperCase()}`);
  console.log(`   Bundle ID: ${targetAppId}`);
  console.log(`   Environment: ${isDev ? 'Development' : 'Production'}`);
  console.log(`   Using: ${envFile}\n`);

  // Check if env file exists
  if (!existsSync(envPath)) {
    console.error(`❌ Environment file not found: ${envFile}`);
    process.exit(1);
  }

  // Save original config and .env
  const originalConfig = readConfig();
  const originalEnv = existsSync(targetEnvPath) ? readFileSync(targetEnvPath, 'utf-8') : null;

  try {
    // Copy environment file
    copyFileSync(envPath, targetEnvPath);
    console.log(`✅ Copied ${envFile} to .env`);

    // Update config with platform-specific Bundle ID
    const updatedConfig = updateAppId(originalConfig, targetAppId);
    writeConfig(updatedConfig);
    console.log(`✅ Updated capacitor.config.ts with appId: ${targetAppId}`);

    // npm optionalDependencies 不整合（oxc-parser native binding 欠落）を事前に補修
    ensureNpmOptionalDeps();

    // Run Nuxt generate
    // Mobile builds use the anonymous aggregate Firestore counters only.
    // Keep the Google Analytics measurement ID out of the generated WebView assets.
    run('CAPACITOR_BUILD=true NUXT_PUBLIC_FIREBASE_MEASUREMENT_ID= npm run generate', {
      FERRYTRANSIT_NATIVE_PUSH_PROJECT_ID: nativeFirebaseProjectId(platform, targetAppId),
    });

    // テスト用HTMLをアプリへ含めず、時刻表データが成果物へ混入していないことを保証
    rmSync(join(projectRoot, '.output', 'public', 'test-route.html'), { force: true });
    run('node scripts/assert-no-bundled-timetable.mjs .output/public');

    // Sync with Capacitor
    run(`npx cap sync ${platform}`);

    // Open IDE if requested
    if (shouldOpen) {
      run(`npx cap open ${platform}`);
    }

    console.log(`\n✅ ${platform.toUpperCase()} build completed successfully!`);
  } finally {
    // Restore original config
    writeConfig(originalConfig);
    console.log('✅ Restored original capacitor.config.ts');

    // Restore original .env
    if (originalEnv !== null) {
      writeFileSync(targetEnvPath, originalEnv, 'utf-8');
      console.log('✅ Restored original .env');
    }
  }
}

main().catch((error) => {
  console.error('Build failed:', error);
  process.exit(1);
});
