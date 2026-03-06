import type { Config } from '../../config/index.js';
import { UpsTokenManager } from './auth/UpsTokenManager.js';
import { createUpsHttpClient } from './http/UpsHttpClient.js';
import { UpsRatingClient } from './rating/UpsRatingClient.js';
import { UpsAdapter } from './UpsAdapter.js';

export function createUpsAdapter(config: Config): UpsAdapter {
  const tokenManager = new UpsTokenManager({
    clientId: config.UPS_CLIENT_ID,
    clientSecret: config.UPS_CLIENT_SECRET,
    tokenUrl: config.UPS_TOKEN_URL,
  });

  const httpClient = createUpsHttpClient(tokenManager, {
    baseUrl: config.UPS_BASE_URL,
    timeoutMs: config.HTTP_TIMEOUT_MS,
  });

  const ratingClient = new UpsRatingClient(httpClient);

  return new UpsAdapter(ratingClient, config.UPS_ACCOUNT_NUMBER);
}
