import { describe, it, expect } from "vitest";
import { UpsCarrier } from "../../src/carriers/ups/ups-carrier.js";
import type { AppConfig } from "../../src/infrastructure/config.js";
import type {
  HttpClient,
  HttpRequest,
  HttpResponse,
} from "../../src/infrastructure/http.js";
import type { RateRequest } from "../../src/domain/types.js";

type Step =
  | { kind: "response"; response: HttpResponse }
  | { kind: "throw"; error: Error };

class FakeHttpClient implements HttpClient {
  public requests: HttpRequest[] = [];
  private queue: Step[] = [];

  enqueueResponse(response: HttpResponse): void {
    this.queue.push({ kind: "response", response });
  }

  enqueueError(error: Error): void {
    this.queue.push({ kind: "throw", error });
  }

  async request(request: HttpRequest): Promise<HttpResponse> {
    this.requests.push(request);
    const next = this.queue.shift();
    if (!next) throw new Error("No queued fake HTTP step");
    if (next.kind === "throw") throw next.error;
    return next.response;
  }
}

const config: AppConfig = {
  UPS_CLIENT_ID: "client-id",
  UPS_CLIENT_SECRET: "client-secret",
  UPS_OAUTH_URL: "https://example.test/oauth",
  UPS_RATING_URL: "https://example.test/rating",
  UPS_TIMEOUT_MS: 10000,
};

const sampleRequest: RateRequest = {
  shipFrom: {
    addressLine1: "123 Sender St",
    city: "Austin",
    stateProvince: "TX",
    postalCode: "78701",
    countryCode: "US",
  },
  shipTo: {
    addressLine1: "500 Receiver Ave",
    city: "Dallas",
    stateProvince: "TX",
    postalCode: "75201",
    countryCode: "US",
    residential: true,
  },
  packages: [
    {
      packagingType: "package",
      weight: { value: 2.5, unit: "lb" },
      dimensions: { length: 10, width: 8, height: 4, unit: "in" },
    },
  ],
  serviceLevel: "ups_ground",
};

// TODO: add tests for token refresh on expiry, malformed JSON (BAD_RESPONSE), and network timeout (TIMEOUT)

describe("UPS integration flow", () => {
  it("builds request payload and normalizes successful response", async () => {
    const http = new FakeHttpClient();

    http.enqueueResponse({
      status: 200,
      headers: {},
      body: JSON.stringify({
        access_token: "token-1",
        expires_in: 3600,
        token_type: "Bearer",
      }),
    });

    http.enqueueResponse({
      status: 200,
      headers: {},
      body: JSON.stringify({
        RateResponse: {
          Response: {
            ResponseStatus: { Code: "1", Description: "Success" },
          },
          RatedShipment: [
            {
              Service: { Code: "03", Description: "Ground" },
              TotalCharges: { CurrencyCode: "USD", MonetaryValue: "14.27" },
              GuaranteedDelivery: { BusinessDaysInTransit: "2" },
            },
          ],
        },
      }),
    });

    const carrier = new UpsCarrier(config, http);
    const quotes = await carrier.getRates(sampleRequest);

    expect(quotes).toHaveLength(1);
    expect(quotes[0]?.carrier).toBe("ups");
    expect(quotes[0]?.serviceLevel).toBe("ups_ground");
    expect(quotes[0]?.totalCharge).toEqual({
      amount: "14.27",
      currency: "USD",
    });
    expect(quotes[0]?.deliveryDays).toBe(2);

    const oauthReq = http.requests[0];
    expect(oauthReq?.url).toBe(config.UPS_OAUTH_URL);
    expect(oauthReq?.headers?.Authorization?.startsWith("Basic ")).toBe(true);

    const ratingReq = http.requests[1];
    expect(ratingReq?.url).toBe(config.UPS_RATING_URL);
    expect(ratingReq?.headers?.Authorization).toBe("Bearer token-1");
    expect(ratingReq?.headers?.transactionSrc).toBe("testing");
    expect(typeof ratingReq?.headers?.transId).toBe("string");

    const sent = JSON.parse(ratingReq?.body ?? "{}");
    expect(sent.RateRequest.Shipment.Service.Code).toBe("03");
    expect(sent.RateRequest.Shipment.Package[0].PackageWeight.Weight).toBe(
      "2.5",
    );
    expect(
      sent.RateRequest.Shipment.ShipTo.Address.ResidentialAddressIndicator,
    ).toBe("Y");
  });

  it("maps 401 from oauth into AUTH_ERROR", async () => {
    const http = new FakeHttpClient();

    http.enqueueResponse({
      status: 401,
      headers: {},
      body: JSON.stringify({ message: "invalid_client" }),
    });

    const carrier = new UpsCarrier(config, http);

    await expect(carrier.getRates(sampleRequest)).rejects.toMatchObject({
      name: "CarrierError",
      code: "AUTH_ERROR",
    });
  });

  it("maps 429 into RATE_LIMITED", async () => {
    const http = new FakeHttpClient();

    http.enqueueResponse({
      status: 200,
      headers: {},
      body: JSON.stringify({
        access_token: "token-1",
        expires_in: 3600,
        token_type: "Bearer",
      }),
    });

    http.enqueueResponse({
      status: 429,
      headers: {},
      body: JSON.stringify({
        response: {
          errors: [{ code: "429001", message: "Too many requests" }],
        },
      }),
    });

    const carrier = new UpsCarrier(config, http);

    await expect(carrier.getRates(sampleRequest)).rejects.toMatchObject({
      name: "CarrierError",
      code: "RATE_LIMITED",
    });
  });
});
