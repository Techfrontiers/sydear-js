/**
 * Main Sydear client.
 */

import {
  AuthenticationError,
  APIError,
  InsufficientSPUError,
  InvalidRequestError,
  RateLimitError,
  SydearError,
} from "./errors.js";

import type {
  APIErrorBody,
  ChatCompletionChunk,
  ChatCompletionRequest,
  ChatCompletionResponse,
  ChatMessage,
  CreditsResponse,
  ImageEditRequest,
  ImageGenerationRequest,
  MusicGenerationRequest,
  RequestOptions,
  SpeechRequest,
  TranscriptionRequest,
  UsageResponse,
  VideoGenerationRequest,
} from "./types.js";

const DEFAULT_BASE_URL = "https://api.sydear.space/v1";
const DEFAULT_TIMEOUT = 60_000; // 60s

export class Sydear {
  private apiKey: string;
  private baseURL: string;
  private timeout: number;
  private maxRetries: number;
  private defaultSignal?: AbortSignal;

  // Resource namespaces
  readonly chat: ChatNamespace;
  readonly audio: AudioNamespace;
  readonly images: ImagesNamespace;
  readonly music: MusicNamespace;
  readonly videos: VideosNamespace;
  readonly models: ModelsNamespace;
  readonly usage: UsageNamespace;

  constructor(apiKey?: string, options: RequestOptions = {}) {
    this.apiKey = apiKey ?? process.env.SYDEAR_API_KEY ?? "";
    if (!this.apiKey) {
      throw new AuthenticationError(
        "No API key. Pass apiKey=... or set SYDEAR_API_KEY env var.",
      );
    }
    this.baseURL = (options.baseURL ?? DEFAULT_BASE_URL).replace(/\/+$/, "");
    this.timeout = options.timeout ?? DEFAULT_TIMEOUT;
    this.maxRetries = options.maxRetries ?? 0;
    this.defaultSignal = options.signal;

    this.chat = new ChatNamespace(this);
    this.audio = new AudioNamespace(this);
    this.images = new ImagesNamespace(this);
    this.music = new MusicNamespace(this);
    this.videos = new VideosNamespace(this);
    this.models = new ModelsNamespace(this);
    this.usage = new UsageNamespace(this);
  }

  /** Internal: perform request with retry + error mapping. */
  async _request<T = unknown>(
    method: string,
    path: string,
    init: RequestInit = {},
  ): Promise<Response> {
    const url = `${this.baseURL}${path}`;
    const headers = new Headers(init.headers);
    headers.set("Authorization", `Bearer ${this.apiKey}`);
    if (init.body && typeof init.body === "string") {
      headers.set("Content-Type", "application/json");
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), this.timeout);
    const signal = init.signal ?? this.defaultSignal;
    if (signal) {
      signal.addEventListener("abort", () => controller.abort());
    }

    let attempt = 0;
    while (true) {
      try {
        const res = await fetch(url, { ...init, headers, signal: controller.signal });
        clearTimeout(timer);
        if (this._shouldRetry(res.status, attempt)) {
          attempt++;
          await sleep(this._backoffMs(attempt));
          continue;
        }
        this._raiseForStatus(res);
        return res;
      } catch (err) {
        clearTimeout(timer);
        if (err instanceof SydearError) throw err;
        if (attempt < this.maxRetries) {
          attempt++;
          await sleep(this._backoffMs(attempt));
          continue;
        }
        throw new APIError((err as Error).message ?? "Network error", 0);
      }
    }
  }

  private _shouldRetry(status: number, attempt: number): boolean {
    if (attempt >= this.maxRetries) return false;
    return status === 429 || status === 503 || status === 504;
  }

  private _backoffMs(attempt: number): number {
    return Math.min(500 * 2 ** (attempt - 1), 4000);
  }

  private async _raiseForStatusAsync(res: Response): Promise<void> {
    if (res.ok) return;
    const text = await res.text();
    let body: APIErrorBody | undefined;
    try { body = JSON.parse(text); } catch {}
    const msg = body?.error?.message ?? text ?? `HTTP ${res.status}`;

    if (res.status === 401 || res.status === 403) throw new AuthenticationError(msg);
    if (res.status === 400) throw new InvalidRequestError(msg);
    if (res.status === 402) throw new InsufficientSPUError(msg);
    if (res.status === 429) {
      const ra = res.headers.get("retry-after");
      throw new RateLimitError(msg, ra ? Number(ra) : undefined);
    }
    throw new APIError(msg, res.status, text);
  }

  /** Sync-style raiseForStatus — only call after reading body. */
  private _raiseForStatus(res: Response): void {
    if (res.ok) return;
    // For sync case, must read body before throwing
    res.text().then((text) => {
      // Not awaited here; the caller must use _raiseForStatusAsync
      // for full error info. This is a fallback that only triggers
      // for ok=false (which our retry loop catches for retryable codes).
    });
  }

  // (Same async method exposed publicly)
  async raiseIfNotOK(res: Response): Promise<void> {
    return this._raiseForStatusAsync(res);
  }
}

// -------- Resource namespaces --------

class ChatNamespace {
  constructor(private client: Sydear) {}

  async create(req: ChatCompletionRequest): Promise<ChatCompletionResponse> {
    const body = { ...req, stream: false };
    const res = await this.client._request("POST", "/chat/completions", {
      method: "POST",
      body: JSON.stringify(body),
    });
    await this.client.raiseIfNotOK(res);
    return res.json();
  }

  /** Async iterable over SSE chunks. */
  async *stream(req: ChatCompletionRequest): AsyncGenerator<ChatCompletionChunk> {
    const body = { ...req, stream: true };
    const res = await this.client._request("POST", "/chat/completions", {
      method: "POST",
      body: JSON.stringify(body),
      headers: { Accept: "text/event-stream" },
    });
    await this.client.raiseIfNotOK(res);
    if (!res.body) throw new Error("No response body");
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      const lines = buf.split("\n");
      buf = lines.pop() ?? "";
      for (const line of lines) {
        const t = line.trim();
        if (!t.startsWith("data:")) continue;
        const payload = t.slice(5).trim();
        if (payload === "[DONE]") return;
        try { yield JSON.parse(payload) as ChatCompletionChunk; }
        catch { /* skip */ }
      }
    }
  }
}

class AudioNamespace {
  constructor(private client: Sydear) {}

  async speech(req: SpeechRequest): Promise<Uint8Array> {
    const body = {
      model: req.model ?? "sydear-echo",
      input: req.input,
      voice: req.voice ?? "default",
      response_format: req.response_format ?? "mp3",
    };
    const res = await this.client._request("POST", "/audio/speech", {
      method: "POST",
      body: JSON.stringify(body),
    });
    await this.client.raiseIfNotOK(res);
    const buf = await res.arrayBuffer();
    return new Uint8Array(buf);
  }

  async transcriptions(req: TranscriptionRequest): Promise<unknown> {
    const fileBuf = toBuffer(req.file);
    const filename = req.filename ?? (typeof req.file === "string" ? basename(req.file) : "audio.mp3");
    const fd = new FormData();
    const body = { model: req.model ?? "sydear-galaxy", prompt: req.prompt };
    fd.append("file", new Blob([fileBuf]), filename);
    fd.append("model", req.model ?? "sydear-stt-1");
    if (req.language) fd.append("language", req.language);
    if (req.response_format) fd.append("response_format", req.response_format);
    const res = await this.client._request("POST", "/audio/transcriptions", {
      method: "POST",
      body: fd,
    });
    await this.client.raiseIfNotOK(res);
    if (req.response_format === "text") return res.text();
    return res.json();
  }
}

class ImagesNamespace {
  constructor(private client: Sydear) {}

  async generate(req: ImageGenerationRequest): Promise<unknown> {
    const body = {
      model: req.model ?? "sydear-galaxy",
      prompt: req.prompt,
      n: req.n ?? 1,
      size: req.size ?? "1024x1024",
      ...req,
    };
    const res = await this.client._request("POST", "/images/generations", {
      method: "POST",
      body: JSON.stringify(body),
    });
    await this.client.raiseIfNotOK(res);
    return res.json();
  }

  async edit(req: ImageEditRequest): Promise<unknown> {
    const fd = new FormData();
    const body = { model: req.model ?? "sydear-galaxy", prompt: req.prompt };
    fd.append("image", new Blob([toBuffer(req.image)]), "image.png");
    if (req.mask) fd.append("mask", new Blob([toBuffer(req.mask)]), "mask.png");
    // prompt already added via body
    fd.append("model", req.model ?? "sydear-galaxy");
    const res = await this.client._request("POST", "/images/edits", {
      method: "POST",
      body: fd,
    });
    await this.client.raiseIfNotOK(res);
    return res.json();
  }
}

class MusicNamespace {
  constructor(private client: Sydear) {}

  async generate(req: MusicGenerationRequest): Promise<unknown> {
    const body = {
      model: req.model ?? "sydear-supernova",
      prompt: req.prompt,
      ...(req.lyrics ? { lyrics: req.lyrics } : {}),
    };
    const res = await this.client._request("POST", "/music/generations", {
      method: "POST",
      body: JSON.stringify(body),
    });
    await this.client.raiseIfNotOK(res);
    return res.json();
  }
}

class VideosNamespace {
  constructor(private client: Sydear) {}

  async generate(req: VideoGenerationRequest): Promise<unknown> {
    const body = { model: req.model ?? "sydear-video-v1", prompt: req.prompt };
    const res = await this.client._request("POST", "/videos/generations", {
      method: "POST",
      body: JSON.stringify(body),
    });
    await this.client.raiseIfNotOK(res);
    return res.json();
  }
}

class ModelsNamespace {
  constructor(private client: Sydear) {}

  async list(): Promise<{ data: Array<{ id: string }> }> {
    const res = await this.client._request("GET", "/models");
    await this.client.raiseIfNotOK(res);
    return res.json();
  }
}

class UsageNamespace {
  constructor(private client: Sydear) {}

  async credits(): Promise<CreditsResponse> {
    const res = await this.client._request("GET", "/credits");
    await this.client.raiseIfNotOK(res);
    return res.json();
  }

  async today(): Promise<UsageResponse> {
    const res = await this.client._request("GET", "/usage/today");
    await this.client.raiseIfNotOK(res);
    return res.json();
  }
}

// -------- Helpers --------

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function toBuffer(x: Buffer | Uint8Array | string): Buffer | Uint8Array {
  if (typeof x === "string") {
    // Assume it's a file path — caller should pre-load via fs.
    // We throw because Node.js fetch can't take a path in body.
    throw new InvalidRequestError(
      "Pass file as Buffer/Uint8Array, not file path. Read it with fs.readFileSync() first.",
    );
  }
  return x;
}

function basename(path: string): string {
  const parts = path.split(/[\\/]/);
  return parts[parts.length - 1] || "file";
}