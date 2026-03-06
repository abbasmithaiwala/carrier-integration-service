export { RateService } from './services/RateService.js';
export { createUpsAdapter } from './carriers/ups/index.js';
export { UpsAdapter } from './carriers/ups/UpsAdapter.js';
export type { RateRequest, RateQuote, Address, Package } from './domain/types.js';
export { ShippingError, ShippingErrorCode } from './domain/errors.js';
export { config, type Config } from './config/index.js';
