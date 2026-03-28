import type { Carrier } from "../../application/carrier.js";
import type { RateRequest, RateQuote } from "../../domain/types.js";
import type { HttpClient } from "../../infrastructure/http.js";
import type { AppConfig } from "../../infrastructure/config.js";
import { UpsTokenProvider } from "./ups-auth.js";
import { UpsRatingClient } from "./ups-rating.js";

export class UpsCarrier implements Carrier {
  readonly name = "ups";

  private readonly tokenProvider: UpsTokenProvider;
  private readonly ratingClient: UpsRatingClient;

  constructor(config: AppConfig, http: HttpClient) {
    this.tokenProvider = new UpsTokenProvider(config, http);
    this.ratingClient = new UpsRatingClient(config, http, this.tokenProvider);
  }

  getRates(request: RateRequest): Promise<RateQuote[]> {
    return this.ratingClient.getRates(request);
  }
}
