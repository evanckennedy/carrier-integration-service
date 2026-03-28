import type {
  RateRequest,
  RateQuote,
  Address,
  Parcel,
} from "../../domain/types.js";
import type {
  UpsRateRequest,
  UpsAddress,
  UpsParty,
  UpsPackage,
  UpsRatedShipment,
} from "./ups-types.js";

// Service level maps
const INTERNAL_TO_UPS_SERVICE_CODE: Record<string, string> = {
  ups_ground: "03",
  ups_2nd_day_air: "02",
  ups_next_day_air: "01",
};

// Only mapping the service levels we expose to callers. Others fall back to a generic label.
// TODO: expand these as more service levels are added
const UPS_SERVICE_CODE_TO_NAME: Record<string, string> = {
  "01": "UPS Next Day Air",
  "02": "UPS 2nd Day Air",
  "03": "UPS Ground",
};

const UPS_SERVICE_CODE_TO_INTERNAL: Record<string, string> = {
  "01": "ups_next_day_air",
  "02": "ups_2nd_day_air",
  "03": "ups_ground",
};

// Packaging type map
const PACKAGING_TYPE_TO_UPS_CODE: Record<string, string> = {
  package: "02",
  tube: "03",
  envelope: "01",
  pak: "04",
};

// Address mapper
function mapAddress(address: Address): UpsParty {
  const upsAddress: UpsAddress = {
    City: address.city,
    PostalCode: address.postalCode,
    CountryCode: address.countryCode,
  };

  const lines = [address.addressLine1, address.addressLine2].filter(
    (l): l is string => l !== undefined,
  );
  if (lines.length > 0) upsAddress.AddressLine = lines;
  if (address.stateProvince)
    upsAddress.StateProvinceCode = address.stateProvince;
  if (address.residential === true)
    upsAddress.ResidentialAddressIndicator = "Y";

  return {
    Name: address.name ?? address.companyName,
    Address: upsAddress,
  };
}

// Package mapper
function mapParcel(parcel: Parcel): UpsPackage {
  const packagingCode =
    PACKAGING_TYPE_TO_UPS_CODE[parcel.packagingType ?? "package"] ?? "02";

  const weightUnit = parcel.weight.unit === "lb" ? "LBS" : "KGS";

  const upsPackage: UpsPackage = {
    PackagingType: { Code: packagingCode },
    PackageWeight: {
      UnitOfMeasurement: { Code: weightUnit },
      Weight: String(parcel.weight.value),
    },
  };

  if (parcel.dimensions) {
    const dimUnit = parcel.dimensions.unit === "in" ? "IN" : "CM";
    upsPackage.Dimensions = {
      UnitOfMeasurement: { Code: dimUnit },
      Length: String(parcel.dimensions.length),
      Width: String(parcel.dimensions.width),
      Height: String(parcel.dimensions.height),
    };
  }

  return upsPackage;
}

// Full request mapper
export function mapRateRequestToUps(request: RateRequest): UpsRateRequest {
  const shipment = {
    // UPS requires Shipper to match ShipFrom for rate shopping
    Shipper: mapAddress(request.shipFrom),
    ShipFrom: mapAddress(request.shipFrom),
    ShipTo: mapAddress(request.shipTo),
    // UPS docs often show Package as an object for single-package shipments.
    // We send an array to support multi-package requests.
    // TODO: if endpoint strictness requires it, send object when length === 1.
    Package: request.packages.map(mapParcel),
    ...(request.serviceLevel && {
      Service: {
        Code: INTERNAL_TO_UPS_SERVICE_CODE[request.serviceLevel] ?? "03",
      },
    }),
  };

  return {
    RateRequest: {
      Request: {
        TransactionReference: { CustomerContext: "cybership-rate-request" },
      },
      Shipment: shipment,
    },
  };
}

// Response mapper
export function mapUpsRatedShipmentToQuote(
  shipment: UpsRatedShipment,
): RateQuote {
  const serviceCode = shipment.Service.Code;
  const serviceLevel =
    UPS_SERVICE_CODE_TO_INTERNAL[serviceCode] ?? `ups_service_${serviceCode}`;
  const serviceName =
    UPS_SERVICE_CODE_TO_NAME[serviceCode] ?? `UPS Service ${serviceCode}`;

  // Prefer negotiated rate if present — that is the discounted account rate.
  const charge =
    shipment.NegotiatedRateCharges?.TotalCharge ?? shipment.TotalCharges;

  const quote: RateQuote = {
    carrier: "ups",
    serviceLevel,
    serviceName,
    totalCharge: {
      amount: charge.MonetaryValue,
      currency: charge.CurrencyCode,
    },
    negotiated: shipment.NegotiatedRateCharges !== undefined,
    raw: shipment,
  };

  const days = shipment.GuaranteedDelivery?.BusinessDaysInTransit;
  if (days !== undefined) {
    quote.deliveryDays = parseInt(days, 10);
  }

  return quote;
}
