import test from 'node:test';
import assert from 'node:assert/strict';
import configuration from '../next.config.ts';
import { createRequire } from 'node:module';
const { hasRemoteMatch } = createRequire(import.meta.url)('next/dist/shared/lib/match-remote-pattern.js');

const productionBuild = 'phase-production-build';

test('production builds require an explicit public HTTPS API URL; development stays compatible', () => {
  const previous = process.env.NEXT_PUBLIC_API_BASE_URL;
  try {
    for (const value of [undefined, '', ' http://localhost:5000/api', 'http://api.example.test/api',
      'https://localhost/api', 'https://localhost./api', 'https://demo.localhost/api', 'https://127.0.0.1/api',
      'https://[::1]/api', 'https://0.0.0.0/api', 'https://user:password@api.example.test/api',
      'https://api.example.test/api?token=private', 'https://api.example.test/api#fragment']) {
      if (value === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
      else process.env.NEXT_PUBLIC_API_BASE_URL = value;
      assert.throws(() => configuration(productionBuild), /public HTTPS API URL/);
      assert.doesNotThrow(() => configuration('phase-development-server'));
    }
    process.env.NEXT_PUBLIC_API_BASE_URL = 'https://api.example.test/api';
    assert.doesNotThrow(() => configuration(productionBuild));
  } finally {
    if (previous === undefined) delete process.env.NEXT_PUBLIC_API_BASE_URL;
    else process.env.NEXT_PUBLIC_API_BASE_URL = previous;
  }
});


test('image optimizer accepts required image hosts and rejects arbitrary or loopback sources', () => {
  const patterns = configuration('phase-development-server').images.remotePatterns;
  for (const value of ['https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=400',
    'https://lh3.googleusercontent.com/a/profile=s96-c']) {
    assert.equal(hasRemoteMatch([], patterns, new URL(value)), true);
  }
  for (const value of ['https://untrusted.example.test/image.png', 'http://localhost/image.png',
    'https://localhost/image.png', 'https://images.unsplash.com:8443/image.png',
    'https://lh3.googleusercontent.com.untrusted.example.test/avatar']) {
    assert.equal(hasRemoteMatch([], patterns, new URL(value)), false);
  }
});
