import type { ICarrierAdapter } from '../carriers/ICarrierAdapter.js';
import { ShippingError } from '../domain/errors.js';
import type { RateQuote, RateRequest } from '../domain/types.js';

export class RateService {
  private readonly adapters: Map<string, ICarrierAdapter>;

  constructor(adapters: ICarrierAdapter[]) {
    this.adapters = new Map(adapters.map((a) => [a.carrierId, a]));

    if (this.adapters.size === 0) {
      throw ShippingError.carrier('No adapters registered');
    }
  }

  async getRates(request: RateRequest, carrierId?: string): Promise<RateQuote[]> {
    if (carrierId !== undefined) {
      const adapter = this.adapters.get(carrierId);
      if (adapter === undefined) {
        throw ShippingError.carrier(`No adapter registered for carrier: ${carrierId}`);
      }
      return adapter.getRates(request);
    }

    const results = await Promise.allSettled(
      Array.from(this.adapters.values()).map((adapter) => adapter.getRates(request)),
    );

    const quotes: RateQuote[] = [];
    for (const result of results) {
      if (result.status === 'fulfilled') {
        quotes.push(...result.value);
      } else {
        // Log per-carrier failure but do not fail the whole response
        console.error('[RateService] Carrier error:', result.reason);
      }
    }

    return quotes;
  }

  getAvailableCarriers(): string[] {
    return Array.from(this.adapters.keys());
  }
}
