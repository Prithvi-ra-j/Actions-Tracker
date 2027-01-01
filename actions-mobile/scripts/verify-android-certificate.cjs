const normalize = value => (value ?? '').replace(/[:\s]/g, '').toLowerCase();
const expected = normalize(process.env.EXPECTED_CERT);
const actual = normalize(process.argv[2]);

if (!/^[a-f0-9]{64}$/.test(expected)) {
  throw new Error('Configure the expected Android signing certificate SHA-256 fingerprint.');
}
if (actual !== expected) {
  throw new Error('The signed artifact certificate does not match the configured fingerprint.');
}
