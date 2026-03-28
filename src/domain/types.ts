export type WeightUnit = "lb" | "kg";
export type DimensionUnit = "in" | "cm";

export interface Address {
  name?: string;
  companyName?: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  stateProvince?: string;
  postalCode: string;
  countryCode: string;
  residential?: boolean;
}

export interface Parcel {
  packagingType?: "package" | "tube" | "envelope" | "pak";
  weight: {
    value: number;
    unit: WeightUnit;
  };
  dimensions?: {
    length: number;
    width: number;
    height: number;
    unit: DimensionUnit;
  };
}

export type UpsServiceLevel =
  | "ups_ground"
  | "ups_2nd_day_air"
  | "ups_next_day_air";

export interface RateRequest {
  shipFrom: Address;
  shipTo: Address;
  packages: Parcel[];
  serviceLevel?: UpsServiceLevel;
  shipmentDate?: string;
}

export interface Money {
  amount: string;
  currency: string;
}

export interface RateQuote {
  carrier: "ups";
  serviceLevel: string;
  serviceName: string;
  totalCharge: Money;
  deliveryDays?: number;
  negotiated?: boolean;
  raw?: unknown;
}
