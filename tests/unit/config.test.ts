import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const REQUIRED_ENV = {
  UPS_CLIENT_ID: 'test_client_id',
  UPS_CLIENT_SECRET: 'test_client_secret',
  UPS_ACCOUNT_NUMBER: '123456789',
};

describe('config', () => {
  let originalEnv: NodeJS.ProcessEnv;

  beforeEach(() => {
    originalEnv = { ...process.env };
    vi.resetModules();
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  async function loadConfig() {
    return import('../../src/config/index.js');
  }

  it('throws when UPS_CLIENT_ID is missing', async () => {
    process.env = { ...REQUIRED_ENV };
    delete process.env.UPS_CLIENT_ID;

    await expect(loadConfig()).rejects.toThrow('Invalid environment configuration');
  });

  it('throws when UPS_CLIENT_SECRET is missing', async () => {
    process.env = { ...REQUIRED_ENV };
    delete process.env.UPS_CLIENT_SECRET;

    await expect(loadConfig()).rejects.toThrow('Invalid environment configuration');
  });

  it('throws when UPS_ACCOUNT_NUMBER is missing', async () => {
    process.env = { ...REQUIRED_ENV };
    delete process.env.UPS_ACCOUNT_NUMBER;

    await expect(loadConfig()).rejects.toThrow('Invalid environment configuration');
  });

  it('applies defaults when optional vars are absent', async () => {
    process.env = { ...REQUIRED_ENV };

    const { config } = await loadConfig();

    expect(config.UPS_BASE_URL).toBe('https://onlinetools.ups.com');
    expect(config.UPS_TOKEN_URL).toBe('https://onlinetools.ups.com/security/v1/oauth/token');
    expect(config.HTTP_TIMEOUT_MS).toBe(10000);
    expect(config.HTTP_MAX_RETRIES).toBe(3);
  });

  it('coerces HTTP_TIMEOUT_MS string to number', async () => {
    process.env = { ...REQUIRED_ENV, HTTP_TIMEOUT_MS: '5000' };

    const { config } = await loadConfig();

    expect(config.HTTP_TIMEOUT_MS).toBe(5000);
    expect(typeof config.HTTP_TIMEOUT_MS).toBe('number');
  });

  it('coerces HTTP_MAX_RETRIES string to number', async () => {
    process.env = { ...REQUIRED_ENV, HTTP_MAX_RETRIES: '5' };

    const { config } = await loadConfig();

    expect(config.HTTP_MAX_RETRIES).toBe(5);
    expect(typeof config.HTTP_MAX_RETRIES).toBe('number');
  });

  it('accepts all required variables and loads successfully', async () => {
    process.env = { ...REQUIRED_ENV };

    const { config } = await loadConfig();

    expect(config.UPS_CLIENT_ID).toBe('test_client_id');
    expect(config.UPS_CLIENT_SECRET).toBe('test_client_secret');
    expect(config.UPS_ACCOUNT_NUMBER).toBe('123456789');
  });
});
