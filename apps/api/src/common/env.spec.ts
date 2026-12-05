import { intEnv } from './env';

describe('intEnv', () => {
  const interval = { default: 60_000, min: 0 };

  it('uses the default when the variable is unset, empty or blank', () => {
    expect(intEnv('X', undefined, interval)).toBe(60_000);
    expect(intEnv('X', '', interval)).toBe(60_000);
    expect(intEnv('X', '   ', interval)).toBe(60_000);
  });

  it('reads an explicit value, including 0 to disable a job', () => {
    expect(intEnv('X', '30000', interval)).toBe(30_000);
    expect(intEnv('X', ' 15000 ', interval)).toBe(15_000);
    expect(intEnv('X', '0', interval)).toBe(0);
  });

  it('rejects values that are not integers', () => {
    for (const raw of ['abc', '1.5', '1e3', '0x10', '60s', 'NaN', 'Infinity']) {
      expect(() => intEnv('HOLD_SWEEP_INTERVAL_MS', raw, interval)).toThrow(/HOLD_SWEEP_INTERVAL_MS must be an integer/);
    }
  });

  it('rejects values below the minimum', () => {
    expect(() => intEnv('X', '-1', interval)).toThrow(/>= 0/);
    expect(() => intEnv('AUTH_ACCESS_TTL_SECONDS', '0', { default: 900, min: 1 })).toThrow(/AUTH_ACCESS_TTL_SECONDS must be an integer >= 1/);
    expect(intEnv('AUTH_ACCESS_TTL_SECONDS', '1', { default: 900, min: 1 })).toBe(1);
  });

  it('rejects integers too large to represent exactly', () => {
    expect(() => intEnv('X', '9007199254740993', interval)).toThrow(/>= 0/);
  });
});
