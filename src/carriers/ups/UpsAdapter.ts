import { ZodError } from 'zod';
import { ShippingError } from '../../domain/errors.js';
import { RateRequestSchema, type RateQuote, type RateRequest } from '../../domain/types.js';
import type { ICarrierAdapter } from '../ICarrierAdapter.js';
import { buildUpsRateRequest, parseUpsRateResponse } from './rating/UpsRatingMapper.js';
import type { UpsRatingClient } from './rating/UpsRatingClient.js';

export class UpsAdapter implements ICarrierAdapter {
  readonly carrierId = 'UPS';

  constructor(
    private readonly ratingClient: UpsRatingClient,
    private readonly accountNumber: string,
  ) {}

  async getRates(request: RateRequest): Promise<RateQuote[]> {
    let validated: RateRequest;
    try {
      validated = RateRequestSchema.parse(request);
    } catch (err) {
      if (err instanceof ZodError) {
        throw ShippingError.validation('Invalid rate request', err.issues);
      }
      throw err;
    }

    const payload = buildUpsRateRequest(validated, this.accountNumber);
    const response = await this.ratingClient.getRates(payload);
    return parseUpsRateResponse(response);
  }
}
