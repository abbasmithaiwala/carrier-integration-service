// UPS Rating API wire types — internal to ups/ only, never exported from src/index.ts

export interface UpsAddress {
  AddressLine?: string | string[];
  City: string;
  StateProvinceCode: string;
  PostalCode: string;
  CountryCode: string;
}

export interface UpsShipper {
  Name?: string;
  ShipperNumber: string;
  Address: UpsAddress;
}

export interface UpsShipEndpoint {
  Name?: string;
  Address: UpsAddress;
}

export interface UpsPackageDimensions {
  UnitOfMeasurement: { Code: string };
  Length: string;
  Width: string;
  Height: string;
}

export interface UpsPackageWeight {
  UnitOfMeasurement: { Code: string };
  Weight: string;
}

export interface UpsPackage {
  PackagingType: { Code: string };
  Dimensions: UpsPackageDimensions;
  PackageWeight: UpsPackageWeight;
}

export interface UpsService {
  Code: string;
}

export interface UpsRateRequest {
  RateRequest: {
    Request: {
      RequestOption: 'Shop' | 'Rate';
      TransactionReference?: { CustomerContext?: string };
    };
    Shipment: {
      Shipper: UpsShipper;
      ShipTo: UpsShipEndpoint;
      ShipFrom: UpsShipEndpoint;
      Service?: UpsService;
      Package: UpsPackage[];
    };
  };
}

export interface UpsMonetaryValue {
  CurrencyCode: string;
  MonetaryValue: string;
}

export interface UpsGuaranteedDelivery {
  BusinessDaysInTransit?: string;
}

export interface UpsRatedShipment {
  Service: { Code: string };
  TotalCharges: UpsMonetaryValue;
  BillingWeight?: { UnitOfMeasurement: { Code: string }; Weight: string };
  GuaranteedDelivery?: UpsGuaranteedDelivery;
}

export interface UpsRateResponse {
  RateResponse: {
    Response: {
      ResponseStatus: { Code: string; Description: string };
    };
    RatedShipment: UpsRatedShipment[];
  };
}

export const UPS_SERVICE_NAMES: Record<string, string> = {
  '01': 'UPS Next Day Air',
  '02': 'UPS 2nd Day Air',
  '03': 'UPS Ground',
  '07': 'UPS Worldwide Express',
  '08': 'UPS Worldwide Expedited',
  '11': 'UPS Standard',
  '12': 'UPS 3 Day Select',
  '13': 'UPS Next Day Air Saver',
  '14': 'UPS Next Day Air Early',
  '54': 'UPS Worldwide Express Plus',
  '59': 'UPS 2nd Day Air AM',
  '65': 'UPS Worldwide Saver',
};
