import axios, { AxiosInstance, isAxiosError } from 'axios';
import { ShippingError } from '../../../domain/errors.js';
import type { UpsTokenManager } from '../auth/UpsTokenManager.js';

export interface HttpConfig {
  baseUrl: string;
  timeoutMs: number;
}

export function createUpsHttpClient(
  tokenManager: UpsTokenManager,
  config: HttpConfig,
): AxiosInstance {
  const instance = axios.create({
    baseURL: config.baseUrl,
    timeout: config.timeoutMs,
  });

  // Request interceptor: inject Bearer token
  instance.interceptors.request.use(async (axiosConfig) => {
    const token = await tokenManager.getValidToken();
    axiosConfig.headers.Authorization = `Bearer ${token}`;
    return axiosConfig;
  });

  // Response error interceptor: normalize all failures to ShippingError
  instance.interceptors.response.use(
    (response) => response,
    async (error) => {
      if (isAxiosError(error)) {
        const code = error.code;
        const response = error.response;

        // Timeout / connection aborted
        if (code === 'ECONNABORTED' || code === 'ETIMEDOUT') {
          throw ShippingError.timeout();
        }

        if (response) {
          const status = response.status;

          // 401 — invalidate token and retry once
          if (status === 401) {
            tokenManager.invalidate();
            try {
              const retryConfig = error.config!;
              const newToken = await tokenManager.getValidToken();
              retryConfig.headers = retryConfig.headers ?? {};
              retryConfig.headers['Authorization'] = `Bearer ${newToken}`;
              return await axios(retryConfig);
            } catch {
              throw ShippingError.auth('UPS authentication failed after token refresh', error.response?.data);
            }
          }

          // 429 — rate limit
          if (status === 429) {
            const retryAfter = response.headers['retry-after'];
            const retryAfterNum = retryAfter !== undefined ? Number(retryAfter) : undefined;
            throw ShippingError.rateLimit(
              !isNaN(retryAfterNum as number) ? retryAfterNum : undefined,
            );
          }

          // 4xx — carrier/client error
          if (status >= 400 && status < 500) {
            let details: unknown = response.data;
            try {
              if (typeof response.data === 'string') {
                details = JSON.parse(response.data);
              }
            } catch {
              throw ShippingError.malformed('UPS returned non-JSON error response', response.data);
            }
            throw ShippingError.carrier(
              `UPS request failed with status ${status}`,
              details,
              false,
            );
          }

          // 5xx — server error (retryable)
          if (status >= 500) {
            let details: unknown = response.data;
            try {
              if (typeof response.data === 'string') {
                details = JSON.parse(response.data);
              }
            } catch {
              // keep raw string as details
            }
            throw ShippingError.carrier(
              `UPS server error with status ${status}`,
              details,
              true,
            );
          }
        }

        // No response — likely network issue
        throw ShippingError.timeout(`Network error: ${error.message}`);
      }

      // Non-axios error — re-throw as-is
      throw error;
    },
  );

  return instance;
}
