export interface UpsAddress {
  AddressLine?: string[];
  City: string;
  StateProvinceCode?: string;
  PostalCode: string;
  CountryCode: string;
  ResidentialAddressIndicator?: string;
}

export interface UpsParty {
  Name?: string | undefined;
  Address: UpsAddress;
}

export interface UpsPackagingType {
  Code: string;
}

export interface UpsUnitOfMeasurement {
  Code: string;
}

export interface UpsDimensions {
  UnitOfMeasurement: UpsUnitOfMeasurement;
  Length: string;
  Width: string;
  Height: string;
}

export interface UpsPackageWeight {
  UnitOfMeasurement: UpsUnitOfMeasurement;
  Weight: string;
}

export interface UpsPackage {
  PackagingType: UpsPackagingType;
  Dimensions?: UpsDimensions;
  PackageWeight: UpsPackageWeight;
}

export interface UpsService {
  Code: string;
  Description?: string;
}

export interface UpsShipment {
  Shipper: UpsParty;
  ShipTo: UpsParty;
  ShipFrom: UpsParty;
  Service?: UpsService;
  Package: UpsPackage[];
}

export interface UpsRateRequest {
  RateRequest: {
    Request: {
      TransactionReference?: { CustomerContext?: string };
    };
    Shipment: UpsShipment;
  };
}

// Response shapes
export interface UpsMonetaryValue {
  CurrencyCode: string;
  MonetaryValue: string;
}

export interface UpsGuaranteedDelivery {
  BusinessDaysInTransit?: string;
}

export interface UpsRatedShipment {
  Service: UpsService;
  TotalCharges: UpsMonetaryValue;
  NegotiatedRateCharges?: {
    TotalCharge: UpsMonetaryValue;
  };
  GuaranteedDelivery?: UpsGuaranteedDelivery;
}

export interface UpsRateResponse {
  RateResponse: {
    Response: {
      ResponseStatus: { Code: string; Description: string };
      Alert?: Array<{ Code: string; Description: string }>;
    };
    RatedShipment: UpsRatedShipment[];
  };
}

export interface UpsErrorResponse {
  response: {
    errors: Array<{ code: string; message: string }>;
  };
}
