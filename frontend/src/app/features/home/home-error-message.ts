import { HttpErrorResponse } from "@angular/common/http";

export function getHomeErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof HttpErrorResponse) {
    const body: unknown = error.error;

    if (
      typeof body === "object" &&
      body !== null &&
      "message" in body &&
      typeof body.message === "string"
    ) {
      return body.message;
    }

    if (error.status === 0) {
      return "Could not connect to the server. Please try again.";
    }
  }

  return fallback;
}
