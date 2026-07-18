/**
 * Shared types for the Sydear SDK.
 */

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ChatCompletionRequest {
  model: string;
  messages: ChatMessage[];
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  stop?: string[];
  stream?: boolean;
  [key: string]: unknown;
}

export interface ChatCompletionChoice {
  index: number;
  message: ChatMessage;
  finish_reason: string;
}

export interface ChatCompletionResponse {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: ChatCompletionChoice[];
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    total_tokens: number;
  };
}

export interface ChatCompletionChunk {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{
    index: number;
    delta: Partial<ChatMessage>;
    finish_reason: string | null;
  }>;
}

export interface SpeechRequest {
  model?: string;       // default 'sydear-echo'
  input: string;
  voice?: string;       // default 'default'
  response_format?: "mp3" | "wav" | "opus" | "flac";
}

export interface TranscriptionRequest {
  file: Buffer | Uint8Array | string;  // Buffer / Blob / file path
  filename?: string;                    // required when file is Buffer
  model?: string;                       // default 'sydear-stt-1'
  language?: string;
  response_format?: "json" | "text" | "srt" | "verbose_json";
}

export interface ImageGenerationRequest {
  prompt: string;
  model?: string;  // default 'sydear-galaxy'
  n?: number;
  size?: "256x256" | "512x512" | "1024x1024" | "1024x1792" | "1792x1024";
  [key: string]: unknown;
}

export interface ImageEditRequest extends ImageGenerationRequest {
  image: Buffer | Uint8Array | string;
  mask?: Buffer | Uint8Array | string;
}

export interface MusicGenerationRequest {
  prompt: string;
  lyrics?: string;
  model?: string;  // default 'sydear-supernova'
}

export interface VideoGenerationRequest {
  prompt: string;
  model?: string;  // default 'sydear-video-v1'
}

export interface ModelInfo {
  id: string;
  object?: string;
  created?: number;
  owned_by?: string;
  capabilities?: string[];
  context_window?: number;
}

export interface CreditsResponse {
  unit: "SPU";
  spu_balance: number;
  spu_limit?: number;
  credit_balance?: number;     // legacy alias
  credit_limit?: number;       // legacy alias
}

export interface UsageResponse {
  requests_today: number;
  daily_request_limit: number;
  rpm_limit: number;
}

export interface APIErrorBody {
  error?: {
    message?: string;
    type?: string;
    code?: string | number;
  };
}

export interface RequestOptions {
  baseURL?: string;
  timeout?: number;        // ms
  maxRetries?: number;
  signal?: AbortSignal;
}