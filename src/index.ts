/**
 * sydear — official SDK for the Sydear API.
 * https://docs.sydear.space
 */

export { Sydear } from "./client.js";
export type {
  APIErrorBody,
  ChatCompletionChunk,
  ChatCompletionChoice,
  ChatCompletionRequest,
  ChatCompletionResponse,
  ChatMessage,
  CreditsResponse,
  ImageEditRequest,
  ImageGenerationRequest,
  MusicGenerationRequest,
  ModelInfo,
  RequestOptions,
  SpeechRequest,
  TranscriptionRequest,
  UsageResponse,
  VideoGenerationRequest,
} from "./types.js";

export {
  APIError,
  AuthenticationError,
  InsufficientSPUError,
  InvalidRequestError,
  RateLimitError,
  SydearError,
} from "./errors.js";

export const VERSION = "0.1.0";