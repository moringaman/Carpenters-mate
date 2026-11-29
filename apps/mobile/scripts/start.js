#!/usr/bin/env node
/**
 * Runs an Expo CLI command (start, run:android, ...) on a free Metro port.
 *
 *   node scripts/start.js start [...expo args]
 *   node scripts/start.js run:android [...expo args]
 *
 * Metro defaults to 8081, which other projects on the same machine often
 * hold. Expo would normally ask whether to use another port, but it can't
 * ask under turbo (no TTY) and fails instead. This picks the first free port
 * from 8081 upward and passes it to Expo as --port.
 *
 * An explicit port always wins: pass --port <n> (or -p <n>) yourself, or set
 * RCT_METRO_PORT.
 *
 * When Metro is up, it also points the installed debug app on any attached
 * Android emulator/device at this port and launches it (see openOnAndroid).
 */
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn, spawnSync } = require('child_process');

const FIRST_PORT = 8081;
const LAST_PORT = 8199;

// A port is free only if we can bind it on both IPv4 and IPv6 (Metro listens
// on all interfaces, and Docker publishes ports on both).
function canListen(port, host) {
  return new Promise((resolve) => {
    const server = net.createServer();
    server.unref();
    server.once('error', (err) => {
      // No IPv6 on this machine: that stack can't conflict.
      resolve(err.code === 'EAFNOSUPPORT' || err.code === 'EADDRNOTAVAIL');
    });
    server.listen({ port, host, exclusive: true }, () => server.close(() => resolve(true)));
  });
}

async function isFree(port) {
  return (await canListen(port, '0.0.0.0')) && (await canListen(port, '::'));
}

async function findFreePort() {
  for (let port = FIRST_PORT; port <= LAST_PORT; port++) {
    if (await isFree(port)) return port;
  }
  throw new Error(`No free Metro port between ${FIRST_PORT} and ${LAST_PORT}`);
}

function explicitPort(args) {
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (a === '--port' || a === '-p') return args[i + 1];
    if (a.startsWith('--port=')) return a.slice('--port='.length);
  }
  return undefined;
}

// ---------------------------------------------------------------------------
// Opening the app on Android
//
// The debug app is a plain React Native build (no Expo dev client). It loads
// its bundle from the port baked in at build time, normally 8081, and on this
// kind of machine 8081 may be another project's Metro. So once our Metro is
// up, for every attached device or emulator with the app installed we point
// the app's dev-server setting (the same one as Dev Menu > Change bundle
// location) at localhost:<port>, forward that port with `adb reverse`, and
// (re)launch the app. Set CM_NO_AUTO_OPEN=1 to skip this.
// ---------------------------------------------------------------------------
const APP_ID = require('../app.json').expo.android.package;

function adbPath(env) {
  const sdk = env.ANDROID_HOME || env.ANDROID_SDK_ROOT;
  const candidate = sdk && path.join(sdk, 'platform-tools', 'adb');
  return candidate && fs.existsSync(candidate) ? candidate : 'adb';
}

function adb(env, serial, args, input) {
  const res = spawnSync(adbPath(env), serial ? ['-s', serial, ...args] : args, { input, encoding: 'utf8' });
  if (res.error) throw res.error;
  return res;
}

async function waitForMetro(port, timeoutMs = 180000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const ok = await new Promise((resolve) => {
      const req = http.get({ host: '127.0.0.1', port, path: '/status', timeout: 2000 }, (res) => {
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => resolve(body.includes('packager-status:running')));
      });
      req.on('error', () => resolve(false));
      req.on('timeout', () => req.destroy());
    });
    if (ok) return true;
    await new Promise((r) => setTimeout(r, 1000));
  }
  return false;
}

async function openOnAndroid(env, port) {
  let devices;
  try {
    devices = adb(env, null, ['devices'])
      .stdout.split('\n')
      .slice(1)
      .map((line) => line.trim().split(/\s+/))
      .filter(([serial, state]) => serial && state === 'device')
      .map(([serial]) => serial);
  } catch {
    return; // no adb on this machine
  }
  if (devices.length === 0) {
    console.log('\n  No Android device or emulator attached, so the app was not opened.');
    console.log('  Start the tablet with `pnpm emulator:tablet`, then run `pnpm dev` again.\n');
    return;
  }
  if (!(await waitForMetro(port))) return;

  const prefs = `shared_prefs/${APP_ID}_preferences.xml`;
  const xml =
    `<?xml version='1.0' encoding='utf-8' standalone='yes' ?>\n<map>\n` +
    `    <string name="debug_http_host">localhost:${port}</string>\n</map>\n`;

  for (const serial of devices) {
    if (!adb(env, serial, ['shell', 'pm', 'path', APP_ID]).stdout.includes('package:')) {
      console.log(`  ${serial}: ${APP_ID} isn't installed yet. Run \`pnpm android\` once to build it.`);
      continue;
    }
    adb(env, serial, ['shell', 'am', 'force-stop', APP_ID]);
    adb(env, serial, ['shell', `run-as ${APP_ID} sh -c 'mkdir -p shared_prefs && cat > ${prefs}'`], xml);
    adb(env, serial, ['reverse', `tcp:${port}`, `tcp:${port}`]);
    adb(env, serial, ['shell', 'am', 'start', '-n', `${APP_ID}/.MainActivity`]);
    console.log(`  Opened ${APP_ID} on ${serial}, loading from Metro on port ${port}`);
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length === 0) args.push('start');

  let port = explicitPort(args);
  let source = 'from --port';
  if (!port) {
    if (process.env.RCT_METRO_PORT) {
      port = process.env.RCT_METRO_PORT;
      source = 'from RCT_METRO_PORT';
    } else {
      port = String(await findFreePort());
      source = port === String(FIRST_PORT) ? 'default' : `${FIRST_PORT} is busy`;
    }
    args.push('--port', port);
  }

  console.log(`\n  Metro port: ${port} (${source})\n`);

  // Gradle needs the Android SDK; fall back to the default install location
  // when ANDROID_HOME isn't exported (same default as `pnpm emulator:tablet`).
  const env = { ...process.env, RCT_METRO_PORT: port };
  if (!env.ANDROID_HOME && !env.ANDROID_SDK_ROOT) {
    const sdk = [
      path.join(os.homedir(), 'Android', 'Sdk'),
      path.join(os.homedir(), 'Library', 'Android', 'sdk'),
    ].find((dir) => fs.existsSync(dir));
    if (sdk) env.ANDROID_HOME = sdk;
  }

  const child = spawn(process.execPath, [require.resolve('expo/bin/cli'), ...args], {
    stdio: 'inherit',
    env,
  });
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => child.kill(signal));
  }
  const command = args[0];
  if (command === 'start' && !args.includes('--web') && !process.env.CM_NO_AUTO_OPEN) {
    openOnAndroid(env, port).catch((err) => console.warn(`  Could not open the app on Android: ${err.message}`));
  }

  child.on('exit', (code, signal) => {
    if (signal) {
      process.removeAllListeners(signal);
      process.kill(process.pid, signal);
    } else process.exit(code ?? 0);
  });
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
