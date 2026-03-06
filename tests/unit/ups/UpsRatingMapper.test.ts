import { describe, expect, it } from 'vitest';
import { ShippingErrorCode } from '../../../src/domain/errors.js';
import type { Address, Package, RateRequest } from '../../../src/domain/types.js';
import {
  buildUpsRateRequest,
  parseUpsRateResponse,
} from '../../../src/carriers/ups/rating/UpsRatingMapper.js';

const baseOrigin: Address = {
  street: '123 Sender St',
  city: 'Atlanta',
  state: 'GA',
  postalCode: '30301',
  country: 'US',
};

const baseDestination: Address = {
  street: '456 Receiver Ave',
  city: 'Los Angeles',
  state: 'CA',
  postalCode: '90001',
  country: 'US',
};

const singlePackage: Package = {
  weightLbs: 5,
  lengthIn: 10,
  widthIn: 8,
  heightIn: 6,
};

const baseRequest: RateRequest = {
  origin: baseOrigin,
  destination: baseDestination,
  packages: [singlePackage],
  currency: 'USD',
};

function makeShopResponse(overrides?: object) {
  return {
    RateResponse: {
      Response: {
        ResponseStatus: { Code: '1', Description: 'Success' },
      },
      RatedShipment: [
        {
          Service: { Code: '03' },
          TotalCharges: { CurrencyCode: 'USD', MonetaryValue: '12.34' },
          BillingWeight: { UnitOfMeasurement: { Code: 'LBS' }, Weight: '5.0' },
          GuaranteedDelivery: { BusinessDaysInTransit: '3' },
          ...overrides,
        },
      ],
    },
  };
}

describe('buildUpsRateRequest', () => {
  it('uses RequestOption Shop and no Service field when no serviceCode', () => {
    const result = buildUpsRateRequest(baseRequest, 'ACC123');
    expect(result.RateRequest.Request.RequestOption).toBe('Shop');
    expect(result.RateRequest.Shipment.Service).toBeUndefined();
  });

  it('uses RequestOption Rate and sets Service.Code when serviceCode is provided', () => {
    const request: RateRequest = { ...baseRequest, serviceCode: '03' };
    const result = buildUpsRateRequest(request, 'ACC123');
    expect(result.RateRequest.Request.RequestOption).toBe('Rate');
    expect(result.RateRequest.Shipment.Service?.Code).toBe('03');
  });

  it('maps multiple packages correctly', () => {
    const pkg2: Package = { weightLbs: 2, lengthIn: 5, widthIn: 4, heightIn: 3 };
    const request: RateRequest = { ...baseRequest, packages: [singlePackage, pkg2] };
    const result = buildUpsRateRequest(request, 'ACC123');
    expect(result.RateRequest.Shipment.Package).toHaveLength(2);
    expect(result.RateRequest.Shipment.Package[0].PackageWeight.Weight).toBe('5');
    expect(result.RateRequest.Shipment.Package[1].PackageWeight.Weight).toBe('2');
  });

  it('maps address fields correctly', () => {
    const result = buildUpsRateRequest(baseRequest, 'ACC123');
    const shipTo = result.RateRequest.Shipment.ShipTo.Address;
    expect(shipTo.City).toBe('Los Angeles');
    expect(shipTo.StateProvinceCode).toBe('CA');
    expect(shipTo.PostalCode).toBe('90001');
    expect(shipTo.CountryCode).toBe('US');
  });

  it('includes street2 in AddressLine array when present', () => {
    const originWithStreet2: Address = { ...baseOrigin, street2: 'Suite 100' };
    const request: RateRequest = { ...baseRequest, origin: originWithStreet2 };
    const result = buildUpsRateRequest(request, 'ACC123');
    const shipper = result.RateRequest.Shipment.Shipper.Address;
    expect(Array.isArray(shipper.AddressLine)).toBe(true);
    expect(shipper.AddressLine).toContain('Suite 100');
  });

  it('sets dimension and weight units correctly', () => {
    const result = buildUpsRateRequest(baseRequest, 'ACC123');
    const pkg = result.RateRequest.Shipment.Package[0];
    expect(pkg.Dimensions.UnitOfMeasurement.Code).toBe('IN');
    expect(pkg.PackageWeight.UnitOfMeasurement.Code).toBe('LBS');
  });
});

describe('parseUpsRateResponse', () => {
  it('maps MonetaryValue string to totalCharges number', () => {
    const quotes = parseUpsRateResponse(makeShopResponse());
    expect(quotes[0].totalCharges).toBe(12.34);
  });

  it('maps service code 03 to UPS Ground', () => {
    const quotes = parseUpsRateResponse(makeShopResponse());
    expect(quotes[0].serviceName).toBe('UPS Ground');
  });

  it('falls back to service code string for unknown codes', () => {
    const response = makeShopResponse({ Service: { Code: '99' } });
    const quotes = parseUpsRateResponse(response);
    expect(quotes[0].serviceName).toBe('99');
  });

  it('omits estimatedDays when GuaranteedDelivery is absent', () => {
    const response = makeShopResponse({ GuaranteedDelivery: undefined });
    const quotes = parseUpsRateResponse(response);
    expect(quotes[0].estimatedDays).toBeUndefined();
  });

  it('maps GuaranteedDelivery.BusinessDaysInTransit to estimatedDays', () => {
    const quotes = parseUpsRateResponse(makeShopResponse());
    expect(quotes[0].estimatedDays).toBe(3);
  });

  it('throws ShippingError with MALFORMED_RESPONSE for invalid response shape', () => {
    expect(() => parseUpsRateResponse({ garbage: true })).toThrow();
    try {
      parseUpsRateResponse({ garbage: true });
    } catch (err: unknown) {
      expect((err as { code: string }).code).toBe(ShippingErrorCode.MALFORMED_RESPONSE);
    }
  });

  it('maps carrier to UPS', () => {
    const quotes = parseUpsRateResponse(makeShopResponse());
    expect(quotes[0].carrier).toBe('UPS');
  });

  it('maps multiple RatedShipments', () => {
    const response = {
      RateResponse: {
        Response: { ResponseStatus: { Code: '1', Description: 'Success' } },
        RatedShipment: [
          { Service: { Code: '03' }, TotalCharges: { CurrencyCode: 'USD', MonetaryValue: '12.34' } },
          { Service: { Code: '01' }, TotalCharges: { CurrencyCode: 'USD', MonetaryValue: '45.00' } },
        ],
      },
    };
    const quotes = parseUpsRateResponse(response);
    expect(quotes).toHaveLength(2);
    expect(quotes[1].serviceName).toBe('UPS Next Day Air');
    expect(quotes[1].totalCharges).toBe(45.0);
  });
});
