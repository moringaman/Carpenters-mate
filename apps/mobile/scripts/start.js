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
 */
const fs = require('fs');
const net = require('net');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');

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
