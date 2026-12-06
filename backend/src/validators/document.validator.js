import { z } from "zod";

export const uploadDocumentSchema = z.object({
  categoryId: z
    .string()
    .regex(/^[1-9]\d*$/, "Category ID must be a positive integer")
    .transform(Number),
  name: z
    .string()
    .trim()
    .min(1, "Document name cannot be empty")
    .max(255, "Document name cannot exceed 255 characters")
    .optional(),
  description: z
    .string()
    .trim()
    .max(5000, "Description cannot exceed 5000 characters")
    .optional(),
});

export const listDocumentsSchema = z.object({
  scope: z.enum(["owned", "shared", "all"]).optional(),
  search: z.string().trim().max(100).optional(),
  categoryId: z
    .string()
    .regex(/^[1-9]\d*$/, "Category ID must be a positive integer")
    .transform(Number)
    .optional(),
  sort: z.enum(["newest", "oldest"]).default("newest"),
  page: z
    .string()
    .regex(/^[1-9]\d*$/, "Page must be a positive integer")
    .transform(Number)
    .optional(),
  pageSize: z
    .string()
    .regex(/^[1-9]\d*$/, "Page size must be a positive integer")
    .transform(Number)
    .refine((value) => value <= 100, "Page size cannot exceed 100")
    .optional(),
});

export const updateDocumentSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, "Document name cannot be empty")
      .max(255, "Document name cannot exceed 255 characters")
      .optional(),
    description: z
      .string()
      .trim()
      .max(5000, "Description cannot exceed 5000 characters")
      .nullable()
      .optional(),
    categoryId: z.number().int().positive().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required for update",
  });

export const shareDocumentSchema = z.object({
  email: z
    .string()
    .trim()
    .email("Enter a valid email address")
    .max(191)
    .transform((email) => email.toLowerCase()),
  permission: z.enum(["VIEW", "DOWNLOAD"]),
});
