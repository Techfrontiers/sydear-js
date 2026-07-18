// Streaming chat example
import { Sydear } from "sydear";

const client = new Sydear();

console.log("Streaming response:");
console.log("---");
for await (const chunk of client.chat.stream({
  model: "sydear-auto",
  messages: [{ role: "user", content: "Write a short poem about Node.js" }],
})) {
  const delta = chunk.choices[0]?.delta?.content ?? "";
  process.stdout.write(delta);
}
console.log("\n---");