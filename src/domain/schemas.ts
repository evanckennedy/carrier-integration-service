import { z } from "zod";

export const AddressSchema = z.object({
  name: z.string().min(1).optional(),
  companyName: z.string().min(1).optional(),
  addressLine1: z.string().min(1),
  addressLine2: z.string().min(1).optional(),
  city: z.string().min(1),
  stateProvince: z.string().min(1).optional(),
  postalCode: z.string().min(1),
  countryCode: z.string().length(2),
  residential: z.boolean().optional(),
});

export const ParcelSchema = z.object({
  packagingType: z.enum(["package", "tube", "envelope", "pak"]).optional(),
  weight: z.object({
    value: z.number().positive(),
    unit: z.enum(["lb", "kg"]),
  }),
  dimensions: z
    .object({
      length: z.number().positive(),
      width: z.number().positive(),
      height: z.number().positive(),
      unit: z.enum(["in", "cm"]),
    })
    .optional(),
});

export const RateRequestSchema = z.object({
  shipFrom: AddressSchema,
  shipTo: AddressSchema,
  packages: z.array(ParcelSchema).min(1),
  serviceLevel: z
    .enum(["ups_ground", "ups_2nd_day_air", "ups_next_day_air"])
    .optional(),
  shipmentDate: z.string().date().optional(),
});
