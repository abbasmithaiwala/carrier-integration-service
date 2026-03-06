import type { AxiosInstance } from 'axios';
import type { UpsRateRequest, UpsRateResponse } from './UpsRatingTypes.js';

export class UpsRatingClient {
  constructor(private readonly http: AxiosInstance) {}

  async getRates(payload: UpsRateRequest): Promise<UpsRateResponse> {
    const requestOption = payload.RateRequest.Request.RequestOption;
    const endpoint =
      requestOption === 'Shop'
        ? '/api/rating/v2403/Shop'
        : '/api/rating/v2403/Rate';

    const response = await this.http.post<UpsRateResponse>(endpoint, payload);
    return response.data;
  }
}
