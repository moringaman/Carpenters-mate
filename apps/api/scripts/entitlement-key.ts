/**
 * Prints a new Ed25519 key pair for entitlement tokens.
 * Put the private key in ENTITLEMENT_PRIVATE_KEY (Railway); the app fetches
 * the public half from GET /auth/entitlement-key.
 *
 *   pnpm --filter @carpenters-mate/api keys:entitlement
 */
import { generateKeyPairSync } from 'crypto';

const { privateKey } = generateKeyPairSync('ed25519');
const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
console.log('ENTITLEMENT_PRIVATE_KEY (one line, \\n escaped):\n');
console.log(pem.trim().replace(/\n/g, '\\n'));
