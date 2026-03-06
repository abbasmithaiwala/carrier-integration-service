import axios from 'axios';
import { ShippingError } from '../../../domain/errors.js';

export interface UpsAuthConfig {
  clientId: string;
  clientSecret: string;
  tokenUrl: string;
}

interface TokenResponse {
  access_token: string;
  expires_in: string;
}

export class UpsTokenManager {
  private cachedToken: string | null = null;
  private expiresAt: number = 0;
  private inflightRequest: Promise<string> | null = null;

  constructor(private readonly authConfig: UpsAuthConfig) {}

  async getValidToken(): Promise<string> {
    if (this.cachedToken !== null && !this.isExpired()) {
      return this.cachedToken;
    }

    if (this.inflightRequest !== null) {
      return this.inflightRequest;
    }

    this.inflightRequest = this.fetchNewToken().finally(() => {
      this.inflightRequest = null;
    });

    return this.inflightRequest;
  }

  private async fetchNewToken(): Promise<string> {
    const credentials = Buffer.from(
      `${this.authConfig.clientId}:${this.authConfig.clientSecret}`,
    ).toString('base64');

    try {
      const response = await axios.post<TokenResponse>(
        this.authConfig.tokenUrl,
        'grant_type=client_credentials',
        {
          headers: {
            'Content-Type': 'application/x-www-form-urlencoded',
            Authorization: `Basic ${credentials}`,
          },
        },
      );

      const { access_token, expires_in } = response.data;
      this.cachedToken = access_token;
      this.expiresAt = Date.now() + Number(expires_in) * 1000 - 60_000;
      return this.cachedToken;
    } catch (error) {
      throw ShippingError.auth('Failed to obtain UPS access token', error);
    }
  }

  private isExpired(): boolean {
    return Date.now() >= this.expiresAt;
  }

  /** Invalidate the cached token (called by HTTP client on 401) */
  invalidate(): void {
    this.cachedToken = null;
    this.expiresAt = 0;
  }
}
