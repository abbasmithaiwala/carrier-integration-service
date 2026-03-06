import { describe, it, expect } from 'vitest';
import { ShippingError, ShippingErrorCode } from '../../../src/domain/errors.js';

describe('ShippingError', () => {
  describe('prototype chain', () => {
    it('is instanceof ShippingError', () => {
      const err = ShippingError.validation('bad input');
      expect(err).toBeInstanceOf(ShippingError);
    });

    it('is instanceof Error', () => {
      const err = ShippingError.validation('bad input');
      expect(err).toBeInstanceOf(Error);
    });
  });

  describe('ShippingError.validation', () => {
    it('sets code to VALIDATION_ERROR', () => {
      const err = ShippingError.validation('invalid field');
      expect(err.code).toBe(ShippingErrorCode.VALIDATION_ERROR);
    });

    it('is not retryable', () => {
      expect(ShippingError.validation('x').retryable).toBe(false);
    });

    it('passes details through', () => {
      const details = { field: 'origin' };
      expect(ShippingError.validation('x', details).details).toEqual(details);
    });
  });

  describe('ShippingError.auth', () => {
    it('sets code to AUTH_FAILURE', () => {
      expect(ShippingError.auth('unauthorized').code).toBe(ShippingErrorCode.AUTH_FAILURE);
    });

    it('is not retryable', () => {
      expect(ShippingError.auth('unauthorized').retryable).toBe(false);
    });

    it('passes details through', () => {
      const details = { status: 401 };
      expect(ShippingError.auth('unauthorized', details).details).toEqual(details);
    });
  });

  describe('ShippingError.timeout', () => {
    it('sets code to NETWORK_TIMEOUT', () => {
      expect(ShippingError.timeout().code).toBe(ShippingErrorCode.NETWORK_TIMEOUT);
    });

    it('is retryable', () => {
      expect(ShippingError.timeout().retryable).toBe(true);
    });

    it('uses default message when none provided', () => {
      expect(ShippingError.timeout().message).toBe('Request timed out');
    });

    it('uses provided message', () => {
      expect(ShippingError.timeout('custom timeout').message).toBe('custom timeout');
    });
  });

  describe('ShippingError.rateLimit', () => {
    it('sets code to RATE_LIMIT', () => {
      expect(ShippingError.rateLimit().code).toBe(ShippingErrorCode.RATE_LIMIT);
    });

    it('is retryable', () => {
      expect(ShippingError.rateLimit().retryable).toBe(true);
    });

    it('stores retryAfter in details', () => {
      const err = ShippingError.rateLimit(30);
      expect((err.details as { retryAfter: number }).retryAfter).toBe(30);
    });

    it('details is undefined when no retryAfter provided', () => {
      expect(ShippingError.rateLimit().details).toBeUndefined();
    });
  });

  describe('ShippingError.carrier', () => {
    it('sets code to CARRIER_ERROR', () => {
      expect(ShippingError.carrier('carrier down').code).toBe(ShippingErrorCode.CARRIER_ERROR);
    });

    it('defaults to not retryable', () => {
      expect(ShippingError.carrier('carrier down').retryable).toBe(false);
    });

    it('respects explicit retryable=true', () => {
      expect(ShippingError.carrier('server error', undefined, true).retryable).toBe(true);
    });

    it('passes details through', () => {
      const details = { errors: ['invalid zip'] };
      expect(ShippingError.carrier('bad request', details).details).toEqual(details);
    });
  });

  describe('ShippingError.malformed', () => {
    it('sets code to MALFORMED_RESPONSE', () => {
      expect(ShippingError.malformed('bad json').code).toBe(ShippingErrorCode.MALFORMED_RESPONSE);
    });

    it('is not retryable', () => {
      expect(ShippingError.malformed('bad json').retryable).toBe(false);
    });

    it('passes details through', () => {
      const details = { raw: '<!DOCTYPE html>' };
      expect(ShippingError.malformed('bad json', details).details).toEqual(details);
    });
  });
});
