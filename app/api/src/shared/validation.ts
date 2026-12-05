import { z, ZodError } from "zod";

export interface ValidationDetail {
  field: string;
  message: string;
}

export interface ValidationErrorPayload {
  message: string;
  details: ValidationDetail[];
}

export const uuidSchema = z.string().uuid({ message: "Invalid resource identifier." });

/**
 * Formats a ZodError into TaskFlow's standard `{ message, details }` API error shape.
 */
export function formatZodError(error: ZodError, message: string): ValidationErrorPayload {
  return {
    message,
    details: error.issues.map((issue) => ({
      field: issue.path.length > 0 ? issue.path.join(".") : "body",
      message: issue.message,
    })),
  };
}
