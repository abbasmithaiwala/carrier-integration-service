import { z } from 'zod';
import { ShippingError } from '../../../domain/errors.js';
import type { Address, Package, RateQuote, RateRequest } from '../../../domain/types.js';
import {
  UPS_SERVICE_NAMES,
  type UpsAddress,
  type UpsPackage,
  type UpsRateRequest,
  type UpsRateResponse,
} from './UpsRatingTypes.js';

// Zod schema for validating UPS rate response shape
const UpsMonetaryValueSchema = z.object({
  CurrencyCode: z.string(),
  MonetaryValue: z.string(),
});

const UpsRatedShipmentSchema = z.object({
  Service: z.object({ Code: z.string() }),
  TotalCharges: UpsMonetaryValueSchema,
  BillingWeight: z
    .object({
      UnitOfMeasurement: z.object({ Code: z.string() }),
      Weight: z.string(),
    })
    .optional(),
  GuaranteedDelivery: z
    .object({
      BusinessDaysInTransit: z.string().optional(),
    })
    .optional(),
});

const UpsRateResponseSchema = z.object({
  RateResponse: z.object({
    Response: z.object({
      ResponseStatus: z.object({ Code: z.string(), Description: z.string() }),
    }),
    RatedShipment: z.array(UpsRatedShipmentSchema),
  }),
});

export function buildUpsAddress(address: Address): UpsAddress {
  const lines: string[] = [address.street];
  if (address.street2) lines.push(address.street2);

  return {
    AddressLine: lines.length === 1 ? lines[0] : lines,
    City: address.city,
    StateProvinceCode: address.state,
    PostalCode: address.postalCode,
    CountryCode: address.country,
  };
}

export function buildUpsPackage(pkg: Package): UpsPackage {
  return {
    PackagingType: { Code: '02' }, // Customer Supplied Package
    Dimensions: {
      UnitOfMeasurement: { Code: 'IN' },
      Length: String(pkg.lengthIn),
      Width: String(pkg.widthIn),
      Height: String(pkg.heightIn),
    },
    PackageWeight: {
      UnitOfMeasurement: { Code: 'LBS' },
      Weight: String(pkg.weightLbs),
    },
  };
}

export function buildUpsRateRequest(request: RateRequest, accountNumber: string): UpsRateRequest {
  const shipper = buildUpsAddress(request.origin);
  const shipTo = buildUpsAddress(request.destination);
  const shipFrom = buildUpsAddress(request.origin);

  const shipment: UpsRateRequest['RateRequest']['Shipment'] = {
    Shipper: {
      Name: request.origin.name,
      ShipperNumber: accountNumber,
      Address: shipper,
    },
    ShipTo: {
      Name: request.destination.name,
      Address: shipTo,
    },
    ShipFrom: {
      Name: request.origin.name,
      Address: shipFrom,
    },
    Package: request.packages.map(buildUpsPackage),
  };

  if (request.serviceCode) {
    shipment.Service = { Code: request.serviceCode };
    return {
      RateRequest: {
        Request: { RequestOption: 'Rate' },
        Shipment: shipment,
      },
    };
  }

  return {
    RateRequest: {
      Request: { RequestOption: 'Shop' },
      Shipment: shipment,
    },
  };
}

export function parseUpsRateResponse(response: unknown): RateQuote[] {
  const parsed = UpsRateResponseSchema.safeParse(response);
  if (!parsed.success) {
    throw ShippingError.malformed('Invalid UPS rate response shape', parsed.error);
  }

  const { RatedShipment } = parsed.data.RateResponse;
  const currency = RatedShipment[0]?.TotalCharges.CurrencyCode ?? 'USD';

  return RatedShipment.map((shipment) => {
    const serviceCode = shipment.Service.Code;
    const serviceName = UPS_SERVICE_NAMES[serviceCode] ?? serviceCode;
    const totalCharges = parseFloat(shipment.TotalCharges.MonetaryValue);
    const billingWeight = shipment.BillingWeight
      ? parseFloat(shipment.BillingWeight.Weight)
      : undefined;
    const estimatedDays = shipment.GuaranteedDelivery?.BusinessDaysInTransit
      ? parseInt(shipment.GuaranteedDelivery.BusinessDaysInTransit, 10)
      : undefined;

    return {
      carrier: 'UPS',
      serviceCode,
      serviceName,
      totalCharges,
      currency,
      ...(billingWeight !== undefined && { billingWeight }),
      ...(estimatedDays !== undefined && { estimatedDays }),
    };
  });
}
