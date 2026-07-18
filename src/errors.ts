/**
 * Exception hierarchy for Sydear SDK.
 */

export class SydearError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SydearError";
  }
}

export class AuthenticationError extends SydearError {
  constructor(message = "Invalid or missing API key") {
    super(message);
    this.name = "AuthenticationError";
  }
}

export class InvalidRequestError extends SydearError {
  constructor(message = "Invalid request") {
    super(message);
    this.name = "InvalidRequestError";
  }
}

export class InsufficientSPUError extends SydearError {
  constructor(message = "Insufficient SPU balance") {
    super(message);
    this.name = "InsufficientSPUError";
  }
}

export class RateLimitError extends SydearError {
  retryAfter?: number;  // seconds
  constructor(message = "Rate limit exceeded", retryAfter?: number) {
    super(message);
    this.name = "RateLimitError";
    this.retryAfter = retryAfter;
  }
}

export class APIError extends SydearError {
  status: number;
  body?: string;
  constructor(message: string, status: number, body?: string) {
    super(message);
    this.name = "APIError";
    this.status = status;
    this.body = body;
  }
}