import { Schema } from "effect";

export class NotFoundError extends Schema.TaggedError<NotFoundError>()(
  "NotFoundError",
  {
    resource: Schema.String,
    id: Schema.String,
    message: Schema.String,
  },
  { httpApiStatus: 404 },
) {}

export class ValidationError extends Schema.TaggedError<ValidationError>()(
  "ValidationError",
  {
    message: Schema.String,
  },
  { httpApiStatus: 400 },
) {}

export class ConflictError extends Schema.TaggedError<ConflictError>()(
  "ConflictError",
  {
    message: Schema.String,
  },
  { httpApiStatus: 409 },
) {}

export class RateLimitError extends Schema.TaggedError<RateLimitError>()(
  "RateLimitError",
  {
    message: Schema.String,
    retryAfterSeconds: Schema.Number,
  },
  { httpApiStatus: 429 },
) {}

export class StorageError extends Schema.TaggedError<StorageError>()(
  "StorageError",
  {
    message: Schema.String,
  },
  { httpApiStatus: 500 },
) {}

export class ExternalApiError extends Schema.TaggedError<ExternalApiError>()(
  "ExternalApiError",
  {
    service: Schema.String,
    message: Schema.String,
  },
  { httpApiStatus: 502 },
) {}
