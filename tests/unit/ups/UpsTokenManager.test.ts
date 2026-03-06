import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import { UpsTokenManager } from '../../../src/carriers/ups/auth/UpsTokenManager.js';
import { ShippingError, ShippingErrorCode } from '../../../src/domain/errors.js';

const authConfig = {
  clientId: 'test-client-id',
  clientSecret: 'test-client-secret',
  tokenUrl: 'https://example.com/security/v1/oauth/token',
};

function makeTokenResponse(expiresIn = 3600) {
  return {
    data: {
      access_token: 'test-access-token',
      expires_in: String(expiresIn),
    },
    status: 200,
  };
}

describe('UpsTokenManager', () => {
  let manager: UpsTokenManager;
  let postSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    vi.clearAllMocks();
    manager = new UpsTokenManager(authConfig);
    postSpy = vi.spyOn(axios, 'post').mockResolvedValue(makeTokenResponse());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('acquires a token on first call', async () => {
    const token = await manager.getValidToken();

    expect(token).toBe('test-access-token');
    expect(postSpy).toHaveBeenCalledTimes(1);
  });

  it('reuses cached token on second call within TTL', async () => {
    await manager.getValidToken();
    const token = await manager.getValidToken();

    expect(token).toBe('test-access-token');
    expect(postSpy).toHaveBeenCalledTimes(1);
  });

  it('refreshes token after expiry', async () => {
    await manager.getValidToken();

    // Force expiry
    (manager as unknown as { expiresAt: number }).expiresAt = Date.now() - 1;

    postSpy.mockResolvedValue({
      data: { access_token: 'refreshed-token', expires_in: '3600' },
      status: 200,
    });

    const token = await manager.getValidToken();
    expect(token).toBe('refreshed-token');
    expect(postSpy).toHaveBeenCalledTimes(2);
  });

  it('deduplicates concurrent inflight requests', async () => {
    // All 3 fire simultaneously from cold state — only one HTTP call should happen
    const [t1, t2, t3] = await Promise.all([
      manager.getValidToken(),
      manager.getValidToken(),
      manager.getValidToken(),
    ]);

    expect(t1).toBe('test-access-token');
    expect(t2).toBe('test-access-token');
    expect(t3).toBe('test-access-token');
    expect(postSpy).toHaveBeenCalledTimes(1);
  });

  it('throws ShippingError with AUTH_FAILURE on HTTP 401', async () => {
    postSpy.mockRejectedValue({ response: { status: 401 } });

    await expect(manager.getValidToken()).rejects.toSatisfy((err: unknown) => {
      return (
        err instanceof ShippingError &&
        err.code === ShippingErrorCode.AUTH_FAILURE &&
        err.retryable === false
      );
    });
  });
});
