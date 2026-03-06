import { z } from 'zod';

export const AddressSchema = z.object({
  name: z.string().optional(),
  street: z.string(),
  street2: z.string().optional(),
  city: z.string(),
  state: z.string(),
  postalCode: z.string(),
  country: z.string().length(2),
});

export type Address = z.infer<typeof AddressSchema>;

export const PackageSchema = z.object({
  weightLbs: z.number().positive(),
  lengthIn: z.number().positive(),
  widthIn: z.number().positive(),
  heightIn: z.number().positive(),
});

export type Package = z.infer<typeof PackageSchema>;

export const RateRequestSchema = z.object({
  origin: AddressSchema,
  destination: AddressSchema,
  packages: z.array(PackageSchema).min(1),
  serviceCode: z.string().optional(),
  currency: z.string().default('USD'),
});

export type RateRequest = z.infer<typeof RateRequestSchema>;

export const RateQuoteSchema = z.object({
  carrier: z.string(),
  serviceCode: z.string(),
  serviceName: z.string(),
  totalCharges: z.number(),
  currency: z.string(),
  estimatedDays: z.number().optional(),
  billingWeight: z.number().optional(),
});

export type RateQuote = z.infer<typeof RateQuoteSchema>;
