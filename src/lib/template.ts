import { z } from "zod";

/**
 * Schema for a file object containing file name and content
 */
export const fileSchema = z.object({
  name: z.string().min(1, "File name cannot be empty"),
  content: z.string(),
});

/**
 * Type inference from the file schema
 */
export type File = z.infer<typeof fileSchema>;
