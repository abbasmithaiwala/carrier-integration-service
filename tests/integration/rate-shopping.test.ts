import { describe, it, expect, vi, beforeEach } from 'vitest';
import { UpsAdapter } from '../../src/carriers/ups/UpsAdapter.js';
import type { UpsRatingClient } from '../../src/carriers/ups/rating/UpsRatingClient.js';
import type { RateRequest } from '../../src/domain/types.js';
import shopFixture from '../fixtures/ups-rate-shop-success.json' assert { type: 'json' };
import singleFixture from '../fixtures/ups-rate-single-success.json' assert { type: 'json' };

const baseRequest: RateRequest = {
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

function makeAdapter(mockRatingClient: Partial<UpsRatingClient>) {
  return new UpsAdapter(mockRatingClient as UpsRatingClient, 'TEST_ACCOUNT');
}

describe('Rate Shopping Integration', () => {
  let getRatesMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    getRatesMock = vi.fn();
  });

  it('Shop mode returns multiple normalized RateQuotes for all services', async () => {
    getRatesMock.mockResolvedValue(shopFixture);
    const adapter = makeAdapter({ getRates: getRatesMock });

    const quotes = await adapter.getRates(baseRequest);

    expect(quotes).toHaveLength(4);
    expect(getRatesMock).toHaveBeenCalledOnce();

    // Verify Shop RequestOption was set
    const payload = getRatesMock.mock.calls[0][0];
    expect(payload.RateRequest.Request.RequestOption).toBe('Shop');
    expect(payload.RateRequest.Shipment.Service).toBeUndefined();
  });

  it('Rate mode returns single quote for the specified service', async () => {
    getRatesMock.mockResolvedValue(singleFixture);
    const adapter = makeAdapter({ getRates: getRatesMock });

    const quotes = await adapter.getRates({ ...baseRequest, serviceCode: '03' });

    expect(quotes).toHaveLength(1);
    expect(quotes[0].serviceCode).toBe('03');

    const payload = getRatesMock.mock.calls[0][0];
    expect(payload.RateRequest.Request.RequestOption).toBe('Rate');
    expect(payload.RateRequest.Shipment.Service?.Code).toBe('03');
  });

  it('normalizes MonetaryValue string to totalCharges number', async () => {
    getRatesMock.mockResolvedValue(shopFixture);
    const adapter = makeAdapter({ getRates: getRatesMock });

    const quotes = await adapter.getRates(baseRequest);

    const ground = quotes.find((q) => q.serviceCode === '03');
    expect(ground).toBeDefined();
    expect(ground!.totalCharges).toBe(12.34);
    expect(typeof ground!.totalCharges).toBe('number');
  });

  it('maps service code 03 to UPS Ground', async () => {
    getRatesMock.mockResolvedValue(shopFixture);
    const adapter = makeAdapter({ getRates: getRatesMock });

    const quotes = await adapter.getRates(baseRequest);

    const ground = quotes.find((q) => q.serviceCode === '03');
    expect(ground!.serviceName).toBe('UPS Ground');
  });

  it('maps GuaranteedDelivery.BusinessDaysInTransit to estimatedDays', async () => {
    getRatesMock.mockResolvedValue(shopFixture);
    const adapter = makeAdapter({ getRates: getRatesMock });

    const quotes = await adapter.getRates(baseRequest);

    const twoDayAir = quotes.find((q) => q.serviceCode === '02');
    expect(twoDayAir!.estimatedDays).toBe(2);

    const ground = quotes.find((q) => q.serviceCode === '03');
    expect(ground!.estimatedDays).toBeUndefined();
  });

  it('multi-package request produces correct number of Package entries in payload', async () => {
    getRatesMock.mockResolvedValue(shopFixture);
    const adapter = makeAdapter({ getRates: getRatesMock });

    const multiPkgRequest: RateRequest = {
      ...baseRequest,
      packages: [
        { weightLbs: 5, lengthIn: 10, widthIn: 8, heightIn: 6 },
        { weightLbs: 3, lengthIn: 6, widthIn: 4, heightIn: 4 },
        { weightLbs: 8, lengthIn: 12, widthIn: 10, heightIn: 8 },
      ],
    };

    await adapter.getRates(multiPkgRequest);

    const payload = getRatesMock.mock.calls[0][0];
    expect(payload.RateRequest.Shipment.Package).toHaveLength(3);
  });

  it('all returned quotes carry carrier=UPS and a currency', async () => {
    getRatesMock.mockResolvedValue(shopFixture);
    const adapter = makeAdapter({ getRates: getRatesMock });

    const quotes = await adapter.getRates(baseRequest);

    for (const q of quotes) {
      expect(q.carrier).toBe('UPS');
      expect(q.currency).toBe('USD');
    }
  });
});
