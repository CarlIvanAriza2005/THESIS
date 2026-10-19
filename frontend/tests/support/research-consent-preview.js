import { build, preview } from 'vite';
import { CONSENT_API } from './research-consent-fixture.js';

// Build an isolated artifact and ignore developer .env files/local services.
const outputDirectory = 'test-results/consent-site';
await build({
  envFile: false,
  define: { 'import.meta.env.VITE_API_BASE_URL': JSON.stringify(CONSENT_API) },
  build: { outDir: outputDirectory, emptyOutDir: true },
});
const server = await preview({
  envFile: false,
  build: { outDir: outputDirectory },
  preview: { host: '127.0.0.1', port: 5187, strictPort: true },
});
console.log('Isolated consent UI ready on 127.0.0.1:5187.');
function close() { server.httpServer.close(() => process.exit(0)); }
process.once('SIGINT', close);
process.once('SIGTERM', close);
