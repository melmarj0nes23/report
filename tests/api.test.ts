import test from 'node:test';
import assert from 'node:assert/strict';
import { signUploadToken, verifyUploadToken } from '../worker/security';
import { validateImageUpload, validateVideoMeta } from '../worker/media';

test('upload HMAC token signs and verifies valid payload', async () => {
  const secret = 'test-secret-123';
  const token = await signUploadToken(
    {
      r2Key: 'evidence/2026-12-15/abc.webp',
      mediaType: 'image',
      mimeType: 'image/webp',
      maxBytes: 2 * 1024 * 1024,
      exp: Date.now() + 60_000,
    },
    secret
  );

  const verified = await verifyUploadToken(token, secret);
  assert.ok(verified);
  assert.equal(verified.r2Key, 'evidence/2026-12-15/abc.webp');

  const tampered = await verifyUploadToken(`${token}x`, secret);
  assert.equal(tampered, null);
});

test('image validation enforces 2MB and WebP/JPEG/PNG types', () => {
  assert.doesNotThrow(() => validateImageUpload('image/webp', 150_000));
  assert.throws(() => validateImageUpload('image/gif', 50_000));
  assert.throws(() => validateImageUpload('image/webp', 3 * 1024 * 1024));
});

test('video validation enforces 25MB and 15s duration caps', () => {
  assert.doesNotThrow(() => validateVideoMeta('video/mp4', 10 * 1024 * 1024, 14.5));
  assert.throws(() => validateVideoMeta('video/mp4', 26 * 1024 * 1024, 10));
  assert.throws(() => validateVideoMeta('video/mp4', 5 * 1024 * 1024, 18));
});
