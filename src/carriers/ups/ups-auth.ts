import { CarrierError } from "../../domain/errors.js";
import type { HttpClient } from "../../infrastructure/http.js";
import type { AppConfig } from "../../infrastructure/config.js";

export interface TokenProvider {
  getToken(): Promise<string>;
}

interface CachedToken {
  value: string;
  expiresAtMs: number;
}

// How many milliseconds before expiry we consider a token stale and proactively refresh.
// This guards against clock skew and in-flight requests being rejected.
const EXPIRY_BUFFER_MS = 30_000;

interface UpsOAuthResponse {
  access_token: string;
  expires_in: string | number;
  token_type: string;
}

export class UpsTokenProvider implements TokenProvider {
  private cached: CachedToken | null = null;

  constructor(
    private readonly config: AppConfig,
    private readonly http: HttpClient,
  ) {}

  async getToken(): Promise<string> {
    if (this.isTokenValid()) {
      return this.cached!.value;
    }
    return this.fetchToken();
  }

  private isTokenValid(): boolean {
    if (!this.cached) return false;
    // TODO: inject a clock abstraction here to make token expiry testable
    return Date.now() < this.cached.expiresAtMs - EXPIRY_BUFFER_MS;
  }

  private async fetchToken(): Promise<string> {
    // UPS requires Basic auth using client_id:client_secret, base64-encoded.
    const credentials = Buffer.from(
      `${this.config.UPS_CLIENT_ID}:${this.config.UPS_CLIENT_SECRET}`,
    ).toString("base64");

    let response;
    try {
      response = await this.http.request({
        method: "POST",
        url: this.config.UPS_OAUTH_URL,
        headers: {
          Authorization: `Basic ${credentials}`,
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: "grant_type=client_credentials",
        timeoutMs: this.config.UPS_TIMEOUT_MS,
      });
    } catch (err) {
      // The HTTP client itself threw; treat as network/timeout failure.
      const isTimeout =
        err instanceof Error && err.message.toLowerCase().includes("timeout");
      throw new CarrierError(
        isTimeout ? "TIMEOUT" : "NETWORK_ERROR",
        "UPS OAuth request failed",
        undefined,
        err,
      );
    }

    if (response.status === 401 || response.status === 403) {
      throw new CarrierError(
        "AUTH_ERROR",
        `UPS OAuth rejected credentials (HTTP ${response.status})`,
      );
    }

    if (response.status !== 200) {
      throw new CarrierError(
        "CARRIER_API_ERROR",
        `UPS OAuth returned unexpected status ${response.status}`,
        { body: response.body },
      );
    }

    let data: UpsOAuthResponse;
    try {
      data = JSON.parse(response.body) as UpsOAuthResponse;
    } catch {
      throw new CarrierError(
        "BAD_RESPONSE",
        "UPS OAuth response was not valid JSON",
        { body: response.body },
      );
    }

    if (!data.access_token || !data.expires_in) {
      throw new CarrierError(
        "BAD_RESPONSE",
        "UPS OAuth response missing required fields",
        { body: response.body },
      );
    }

    const expiresInMs = Number(data.expires_in) * 1000;
    this.cached = {
      value: data.access_token,
      expiresAtMs: Date.now() + expiresInMs,
    };

    return this.cached.value;
  }
}
