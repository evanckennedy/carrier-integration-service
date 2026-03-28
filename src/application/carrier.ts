import { RateQuote, RateRequest } from "../domain/types.js";

export interface Carrier {
  readonly name: string;
  getRates(request: RateRequest): Promise<RateQuote[]>;
}
