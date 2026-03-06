export enum ShippingErrorCode {
  VALIDATION_ERROR = 'VALIDATION_ERROR',
  AUTH_FAILURE = 'AUTH_FAILURE',
  CARRIER_ERROR = 'CARRIER_ERROR',
  RATE_LIMIT = 'RATE_LIMIT',
  NETWORK_TIMEOUT = 'NETWORK_TIMEOUT',
  MALFORMED_RESPONSE = 'MALFORMED_RESPONSE',
  UNKNOWN = 'UNKNOWN',
}

export class ShippingError extends Error {
  readonly code: ShippingErrorCode;
  readonly details?: unknown;
  readonly retryable: boolean;

  constructor(message: string, code: ShippingErrorCode, retryable: boolean, details?: unknown) {
    super(message);
    this.name = 'ShippingError';
    this.code = code;
    this.retryable = retryable;
    this.details = details;
    Object.setPrototypeOf(this, new.target.prototype);
  }

  static validation(message: string, details?: unknown): ShippingError {
    return new ShippingError(message, ShippingErrorCode.VALIDATION_ERROR, false, details);
  }

  static auth(message: string, details?: unknown): ShippingError {
    return new ShippingError(message, ShippingErrorCode.AUTH_FAILURE, false, details);
  }

  static timeout(message = 'Request timed out'): ShippingError {
    return new ShippingError(message, ShippingErrorCode.NETWORK_TIMEOUT, true);
  }

  static rateLimit(retryAfter?: number): ShippingError {
    return new ShippingError(
      'Rate limit exceeded',
      ShippingErrorCode.RATE_LIMIT,
      true,
      retryAfter !== undefined ? { retryAfter } : undefined,
    );
  }

  static carrier(message: string, details?: unknown, retryable = false): ShippingError {
    return new ShippingError(message, ShippingErrorCode.CARRIER_ERROR, retryable, details);
  }

  static malformed(message: string, details?: unknown): ShippingError {
    return new ShippingError(message, ShippingErrorCode.MALFORMED_RESPONSE, false, details);
  }
}
