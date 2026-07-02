const { generateApiKey, hashApiKey } = require('../src/utils/apiKey');

describe('generateApiKey', () => {
  it('produces a properly prefixed live key', () => {
    const { plaintextKey, keyPrefix } = generateApiKey('live');
    expect(plaintextKey).toMatch(/^sck_live_[A-Za-z0-9_-]+$/);
    expect(plaintextKey.startsWith(keyPrefix)).toBe(true);
  });

  it('produces a properly prefixed test key', () => {
    const { plaintextKey } = generateApiKey('test');
    expect(plaintextKey).toMatch(/^sck_test_[A-Za-z0-9_-]+$/);
  });

  it('generates unique keys on each call', () => {
    const a = generateApiKey('test');
    const b = generateApiKey('test');
    expect(a.plaintextKey).not.toEqual(b.plaintextKey);
    expect(a.keyHash).not.toEqual(b.keyHash);
  });

  it('rejects invalid environments', () => {
    expect(() => generateApiKey('staging')).toThrow();
  });

  it('hash is deterministic for the same input', () => {
    const key = 'sck_test_abc123';
    expect(hashApiKey(key)).toEqual(hashApiKey(key));
  });

  it('keyHash matches an independent hash of the plaintext', () => {
    const { plaintextKey, keyHash } = generateApiKey('test');
    expect(hashApiKey(plaintextKey)).toEqual(keyHash);
  });
});
