# sydear (JavaScript / TypeScript SDK)

Official Node.js + TypeScript SDK for the [Sydear API](https://docs.sydear.space).

Chat, audio (TTS / STT), image generation, music, video — wrapped in a
clean async/await interface. Zero runtime dependencies, native `fetch`
(Node 18+).

## Install

```bash
npm install sydear
```

## Quick start

```typescript
import { Sydear } from "sydear";

const client = new Sydear(); // uses SYDEAR_API_KEY env var

// Chat
const resp = await client.chat.create({
  model: "sydear-auto",
  messages: [{ role: "user", content: "Hello!" }],
});
console.log(resp.choices[0].message.content);

// Streaming
for await (const chunk of client.chat.stream({
  model: "sydear-auto",
  messages: [{ role: "user", content: "Tell me a story" }],
})) {
  process.stdout.write(chunk.choices[0].delta.content ?? "");
}

// Text-to-Speech
const audio = await client.audio.speech({ input: "Hello world" });
await fs.writeFile("hello.mp3", audio);

// Speech-to-Text
const result = await client.audio.transcriptions({
  file: fs.readFileSync("recording.mp3"),
  filename: "recording.mp3",
  language: "th",
});
console.log(result);

// Image
const img = await client.images.generate({ prompt: "a cute cat" });
console.log(img.data[0].url);

// Music
const track = await client.music.generate({ prompt: "indie pop", lyrics: "..." });

// Video
const clip = await client.videos.generate({ prompt: "a cat playing piano" });

// Usage
console.log(await client.usage.credits());
console.log(await client.usage.today());

// Models
for (const m of (await client.models.list()).data) console.log(m.id);
```

## Aliases

| Alias | Purpose |
|---|---|
| `sydear-auto` | Smart router (recommended) |
| `sydear-singularity` | Flagship reasoning |
| `sydear-quasar` | High-performance balanced |
| `sydear-orbit` | Economy tier |
| `sydear-comet` | Ultra-fast |
| `sydear-galaxy` | Image generation |
| `sydear-echo` | Text-to-Speech |
| `sydear-supernova` | Music |
| `sydear-video-v1` | Video |
| `sydear-stt-1` | Speech-to-Text |

## Errors

All errors extend `SydearError`:

```typescript
import { RateLimitError } from "sydear";

try {
  await client.chat.create({ model: "sydear-auto", messages: [...] });
} catch (e) {
  if (e instanceof RateLimitError) {
    await new Promise((r) => setTimeout(r, (e.retryAfter ?? 1) * 1000));
    // retry...
  }
}
```

| Error | HTTP |
|---|---|
| `AuthenticationError` | 401/403 |
| `InvalidRequestError` | 400 |
| `InsufficientSPUError` | 402 |
| `RateLimitError` | 429 (has `.retryAfter`) |
| `APIError` | other 4xx/5xx (has `.status`, `.body`) |

## Requirements

- Node.js 18+ (uses native `fetch`)
- TypeScript 5+ for type defs

## Links

- Docs: https://docs.sydear.space
- Status: https://status.sydear.space
- Repo: https://github.com/Techfrontiers/sydear-js
- Issues: https://github.com/Techfrontiers/sydear-js/issues

## License

MIT