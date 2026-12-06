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
