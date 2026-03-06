import type { RateRequest, RateQuote } from '../domain/types.js';

/**
 * Port interface for carrier adapters (Hexagonal / Ports & Adapters pattern).
 *
 * Each shipping carrier (UPS, FedEx, USPS, DHL, …) is an adapter that implements
 * this interface. The rest of the application depends only on this contract —
 * never on a concrete carrier implementation.
 *
 * ## Adding a new carrier (e.g. FedEx)
 *
 * 1. Create `src/carriers/fedex/` with its own auth, http, and rating modules.
 * 2. Implement `FedExAdapter` that satisfies this interface.
 * 3. Export a `createFedExAdapter(config: Config): FedExAdapter` wiring factory.
 * 4. Register the adapter in `RateService` at startup — zero changes to existing code.
 *
 * Future operations can be added to this interface without breaking existing adapters
 * as long as they are optional or introduced with a migration:
 *
 * ```ts
 * // createLabel(request: LabelRequest): Promise<LabelResult>;
 * // trackShipment(trackingNumber: string): Promise<TrackingResult>;
 * // validateAddress(address: Address): Promise<AddressValidationResult>;
 * ```
 */
export interface ICarrierAdapter {
  /** Unique identifier for the carrier (e.g. `'UPS'`, `'FEDEX'`). */
  readonly carrierId: string;

  /**
   * Retrieve rate quotes for the given shipment request.
   *
   * @param request - Validated domain `RateRequest`.
   * @returns Array of `RateQuote` objects, one per available service.
   * @throws {ShippingError} on validation failure, auth errors, or carrier errors.
   */
  getRates(request: RateRequest): Promise<RateQuote[]>;
}
