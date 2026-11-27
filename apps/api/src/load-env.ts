import { existsSync } from 'fs';
import { resolve } from 'path';

// Load apps/api/.env into process.env before anything reads it (AppModule
// reads DATABASE_URL while it is being imported). Variables already set in the
// real environment win. Works from src/ (ts-node) and dist/ (compiled) alike.
const envFile = resolve(__dirname, '..', '.env');
if (existsSync(envFile)) {
  process.loadEnvFile(envFile);
}
