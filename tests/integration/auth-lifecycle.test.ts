import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios from 'axios';
import { UpsTokenManager } from '../../src/carriers/ups/auth/UpsTokenManager.js';
import { ShippingErrorCode } from '../../src/domain/errors.js';

const AUTH_CONFIG = {
  clientId: 'test_client_id',
  clientSecret: 'test_secret',
  tokenUrl: 'https://onlinetools.ups.com/security/v1/oauth/token',
};

function makeTokenResponse(token = 'access-token-abc', expiresIn = '3600') {
  return {
    data: { access_token: token, expires_in: expiresIn },
    status: 200,
  };
}

describe('Auth Lifecycle Integration', () => {
  let manager: UpsTokenManager;
  let postSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    manager = new UpsTokenManager(AUTH_CONFIG);
    postSpy = vi.spyOn(axios, 'post').mockResolvedValue(makeTokenResponse());
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Acquire — cold start fetches a token once', async () => {
    const token = await manager.getValidToken();

    expect(token).toBe('access-token-abc');
    expect(postSpy).toHaveBeenCalledOnce();
  });

  it('Reuse — second call within TTL returns same token without re-fetching', async () => {
    const first = await manager.getValidToken();
    const second = await manager.getValidToken();

    expect(first).toBe('access-token-abc');
    expect(second).toBe('access-token-abc');
    expect(postSpy).toHaveBeenCalledOnce();
  });

  it('Refresh — expired token triggers a new fetch', async () => {
    await manager.getValidToken();

    // Force expiry
    (manager as unknown as { expiresAt: number }).expiresAt = Date.now() - 1;

    postSpy.mockResolvedValue(makeTokenResponse('refreshed-token'));

    const refreshed = await manager.getValidToken();

    expect(refreshed).toBe('refreshed-token');
    expect(postSpy).toHaveBeenCalledTimes(2);
  });

  it('Concurrency — 3 simultaneous cold calls result in exactly one fetch (inflight dedup)', async () => {
    const [t1, t2, t3] = await Promise.all([
      manager.getValidToken(),
      manager.getValidToken(),
      manager.getValidToken(),
    ]);

    expect(t1).toBe('access-token-abc');
    expect(t2).toBe('access-token-abc');
    expect(t3).toBe('access-token-abc');
    expect(postSpy).toHaveBeenCalledOnce();
  });

  it('Auth failure — HTTP error throws ShippingError with AUTH_FAILURE', async () => {
    postSpy.mockRejectedValue(new Error('Network error'));

    await expect(manager.getValidToken()).rejects.toMatchObject({
      code: ShippingErrorCode.AUTH_FAILURE,
    });
  });
});
