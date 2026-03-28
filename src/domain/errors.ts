export type CarrierErrorCode =
  | "VALIDATION_ERROR"
  | "AUTH_ERROR"
  | "RATE_LIMITED"
  | "NETWORK_ERROR"
  | "TIMEOUT"
  | "BAD_RESPONSE"
  | "CARRIER_API_ERROR";

export class CarrierError extends Error {
  public readonly code: CarrierErrorCode;
  public readonly details?: Record<string, unknown> | undefined;
  public readonly cause?: unknown | undefined;

  constructor(
    code: CarrierErrorCode,
    message: string,
    details?: Record<string, unknown>,
    cause?: unknown,
  ) {
    super(message);
    this.name = "CarrierError";
    this.code = code;
    this.details = details;
    this.cause = cause;
  }
}
