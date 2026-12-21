import http from 'node:http';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { app } from '../../server.js';
import { dbStore } from '../../server/db/store.js';
import { serverAuthService } from '../../server/services/auth-service.js';

export interface EphemeralServerContext {
  baseUrl: string;
  testPassword: string;
  close: () => Promise<void>;
}

export async function startEphemeralTestServer(): Promise<EphemeralServerContext> {
  const testPassword = `Sgef_${crypto.randomBytes(8).toString('hex')}!`;
  dbStore.resetDatabase();
  serverAuthService.resetForTests(testPassword);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const addr = server.address() as AddressInfo;
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const originalFetch = globalThis.fetch.bind(globalThis);
  globalThis.fetch = ((input: RequestInfo | URL, init?: RequestInit) => {
    if (typeof input === 'string' && input.startsWith('/')) {
      return originalFetch(`${baseUrl}${input}`, init);
    }
    if (input instanceof URL && input.pathname.startsWith('/')) {
      return originalFetch(`${baseUrl}${input.pathname}${input.search}`, init);
    }
    return originalFetch(input, init);
  }) as typeof fetch;

  return {
    baseUrl,
    testPassword,
    close: async () => {
      globalThis.fetch = originalFetch;
      await new Promise<void>((resolve, reject) => {
        server.close((err) => (err ? reject(err) : resolve()));
      });
    },
  };
}
