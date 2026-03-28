import { CarrierError } from "../../domain/errors.js";
import { RateRequestSchema } from "../../domain/schemas.js";
import type { RateRequest, RateQuote } from "../../domain/types.js";
import type { HttpClient } from "../../infrastructure/http.js";
import type { AppConfig } from "../../infrastructure/config.js";
import type { TokenProvider } from "./ups-auth.js";
import type { UpsRateResponse, UpsErrorResponse } from "./ups-types.js";
import {
  mapRateRequestToUps,
  mapUpsRatedShipmentToQuote,
} from "./ups-mappers.js";

export class UpsRatingClient {
  constructor(
    private readonly config: AppConfig,
    private readonly http: HttpClient,
    private readonly tokenProvider: TokenProvider,
  ) {}

  async getRates(request: RateRequest): Promise<RateQuote[]> {
    // validate caller input before touching the network
    const validation = RateRequestSchema.safeParse(request);
    if (!validation.success) {
      throw new CarrierError("VALIDATION_ERROR", "Invalid rate request", {
        issues: validation.error.issues,
      });
    }

    // get a valid bearer token (cached or freshly fetched)
    const token = await this.tokenProvider.getToken();

    // build the UPS payload from our internal domain model
    const upsPayload = mapRateRequestToUps(validation.data as RateRequest);

    // call the UPS Rating API
    let rawBody: string;
    try {
      const response = await this.http.request({
        method: "POST",
        url: this.config.UPS_RATING_URL,
        headers: {
          Authorization: `Bearer ${token}`,
          "Content-Type": "application/json",
          Accept: "application/json",
          transId: Date.now().toString(),
          transactionSrc: "testing",
        },
        body: JSON.stringify(upsPayload),
        timeoutMs: this.config.UPS_TIMEOUT_MS,
      });

      rawBody = response.body;
      this.handleHttpErrors(response.status, rawBody);
    } catch (err) {
      // Re-throw CarrierErrors as-is; wrap everything else.
      if (err instanceof CarrierError) throw err;
      const isTimeout =
        err instanceof Error && err.message.toLowerCase().includes("timeout");
      throw new CarrierError(
        isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
        "UPS Rating API request failed",
        undefined,
        err,
      );
    }

    // parse and validate the response
    const parsed = this.parseResponse(rawBody);

    // map UPS rated shipments to normalized quotes
    return parsed.RateResponse.RatedShipment.map(mapUpsRatedShipmentToQuote);
  }

  private handleHttpErrors(status: number, body: string): void {
    if (status === 200) return;

    if (status === 401 || status === 403) {
      throw new CarrierError(
        "AUTH_ERROR",
        `UPS Rating API rejected credentials (HTTP ${status})`,
      );
    }

    if (status === 429) {
      throw new CarrierError(
        "RATE_LIMITED",
        "UPS Rating API rate limit exceeded",
        { retryAfter: "see response headers" },
      );
    }

    // Try to extract UPS error messages from the body.
    let upsErrors: string[] | undefined;
    try {
      const errBody = JSON.parse(body) as UpsErrorResponse;
      upsErrors = errBody.response?.errors?.map(
        (e) => `${e.code}: ${e.message}`,
      );
    } catch {
      // Body was not valid JSON — that's fine, we'll report status only.
    }

    if (status >= 400 && status < 500) {
      throw new CarrierError(
        "CARRIER_API_ERROR",
        `UPS Rating API returned ${status}`,
        { errors: upsErrors, body },
      );
    }

    if (status >= 500) {
      throw new CarrierError(
        "CARRIER_API_ERROR",
        `UPS Rating API server error (HTTP ${status})`,
        { errors: upsErrors, body },
      );
    }
  }

  private parseResponse(body: string): UpsRateResponse {
    try {
      // TODO: validate the response shape with zod before casting
      return JSON.parse(body) as UpsRateResponse;
    } catch {
      throw new CarrierError(
        "BAD_RESPONSE",
        "UPS Rating API response was not valid JSON",
        { body },
      );
    }
  }
}
