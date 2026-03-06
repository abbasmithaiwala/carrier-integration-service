import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import axios, { type AxiosInstance } from 'axios';
import { createUpsHttpClient } from '../../src/carriers/ups/http/UpsHttpClient.js';
import { UpsTokenManager } from '../../src/carriers/ups/auth/UpsTokenManager.js';
import { UpsRatingClient } from '../../src/carriers/ups/rating/UpsRatingClient.js';
import { UpsAdapter } from '../../src/carriers/ups/UpsAdapter.js';
import { ShippingErrorCode } from '../../src/domain/errors.js';
import type { RateRequest } from '../../src/domain/types.js';
import rate400Fixture from '../fixtures/ups-rate-400.json' assert { type: 'json' };
import rate500Fixture from '../fixtures/ups-rate-500.json' assert { type: 'json' };

const VALID_REQUEST: RateRequest = {
  origin: {
    street: '100 Main St',
    city: 'New York',
    state: 'NY',
    postalCode: '10001',
    country: 'US',
  },
  destination: {
    street: '200 Oak Ave',
    city: 'Los Angeles',
    state: 'CA',
    postalCode: '90001',
    country: 'US',
  },
  packages: [{ weightLbs: 5, lengthIn: 10, widthIn: 8, heightIn: 6 }],
};

/**
 * Build a mock axios adapter that rejects with a given AxiosError. Returning
 * a rejected promise from the adapter runs the full response-interceptor
 * chain, which is where UpsHttpClient normalises errors to ShippingError.
 */
function adapterThatRejects(error: unknown) {
  return async () => Promise.reject(error);
}

function makeAxiosError(
  instance: AxiosInstance,
  status: number,
  data: unknown,
  headers: Record<string, string> = {},
) {
  // Build a minimal config that satisfies AxiosError so isAxiosError() returns true
  const config = { headers: new axios.AxiosHeaders(), url: '/test', method: 'post' };
  const response = { status, data, headers, statusText: String(status), config } as never;
  return new axios.AxiosError(
    `Request failed with status code ${status}`,
    'ERR_BAD_REQUEST',
    config as never,
    null,
    response,
  );
}

function makeTimeoutError() {
  const config = { headers: new axios.AxiosHeaders(), url: '/test', method: 'post' };
  return new axios.AxiosError('timeout of 10000ms exceeded', 'ECONNABORTED', config as never);
}

describe('Error Paths Integration', () => {
  let tokenManager: UpsTokenManager;
  let httpClient: AxiosInstance;
  let adapter: UpsAdapter;

  beforeEach(() => {
    tokenManager = new UpsTokenManager({
      clientId: 'test_id',
      clientSecret: 'test_secret',
      tokenUrl: 'https://onlinetools.ups.com/security/v1/oauth/token',
    });

    // Stub token acquisition so HTTP requests don't need real auth
    vi.spyOn(tokenManager, 'getValidToken').mockResolvedValue('mock-bearer-token');
    vi.spyOn(tokenManager, 'invalidate').mockReturnValue(undefined);

    httpClient = createUpsHttpClient(tokenManager, {
      baseUrl: 'https://onlinetools.ups.com',
      timeoutMs: 10_000,
    });

    const ratingClient = new UpsRatingClient(httpClient);
    adapter = new UpsAdapter(ratingClient, 'TEST_ACCOUNT');
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('Timeout — ECONNABORTED produces NETWORK_TIMEOUT, retryable: true', async () => {
    httpClient.defaults.adapter = adapterThatRejects(makeTimeoutError());

    await expect(adapter.getRates(VALID_REQUEST)).rejects.toMatchObject({
      code: ShippingErrorCode.NETWORK_TIMEOUT,
      retryable: true,
    });
  });

  it('Auth failure — persistent 401 produces AUTH_FAILURE, retryable: false', async () => {
    httpClient.defaults.adapter = adapterThatRejects(
      makeAxiosError(httpClient, 401, { message: 'Unauthorized' }),
    );

    await expect(adapter.getRates(VALID_REQUEST)).rejects.toMatchObject({
      code: ShippingErrorCode.AUTH_FAILURE,
      retryable: false,
    });
  });

  it('Rate limit — 429 with Retry-After header produces RATE_LIMIT with retryAfter in details', async () => {
    httpClient.defaults.adapter = adapterThatRejects(
      makeAxiosError(httpClient, 429, { message: 'Too Many Requests' }, { 'retry-after': '30' }),
    );

    await expect(adapter.getRates(VALID_REQUEST)).rejects.toMatchObject({
      code: ShippingErrorCode.RATE_LIMIT,
      retryable: true,
      details: { retryAfter: 30 },
    });
  });

  it('Carrier error — 400 with UPS error body produces CARRIER_ERROR, retryable: false', async () => {
    httpClient.defaults.adapter = adapterThatRejects(
      makeAxiosError(httpClient, 400, rate400Fixture),
    );

    await expect(adapter.getRates(VALID_REQUEST)).rejects.toMatchObject({
      code: ShippingErrorCode.CARRIER_ERROR,
      retryable: false,
    });
  });

  it('Server error — 500 produces CARRIER_ERROR, retryable: true', async () => {
    httpClient.defaults.adapter = adapterThatRejects(
      makeAxiosError(httpClient, 500, rate500Fixture),
    );

    await expect(adapter.getRates(VALID_REQUEST)).rejects.toMatchObject({
      code: ShippingErrorCode.CARRIER_ERROR,
      retryable: true,
    });
  });

  it('Malformed JSON — non-JSON string response body produces MALFORMED_RESPONSE', async () => {
    // A 4xx with a string body triggers the JSON.parse path in the interceptor
    httpClient.defaults.adapter = adapterThatRejects(
      makeAxiosError(httpClient, 422, '<html>error</html>'),
    );

    await expect(adapter.getRates(VALID_REQUEST)).rejects.toMatchObject({
      code: ShippingErrorCode.MALFORMED_RESPONSE,
    });
  });

  it('Invalid input — missing required field throws VALIDATION_ERROR without making HTTP call', async () => {
    const adapterSpy = vi.fn().mockRejectedValue(new Error('should not be called'));
    httpClient.defaults.adapter = adapterSpy;

    const invalidRequest = {
      origin: {
        street: '100 Main St',
        city: 'New York',
        state: 'NY',
        postalCode: '10001',
        country: 'US',
      },
      // destination is missing
      packages: [{ weightLbs: 5, lengthIn: 10, widthIn: 8, heightIn: 6 }],
    } as unknown as RateRequest;

    await expect(adapter.getRates(invalidRequest)).rejects.toMatchObject({
      code: ShippingErrorCode.VALIDATION_ERROR,
    });

    expect(adapterSpy).not.toHaveBeenCalled();
  });
});
