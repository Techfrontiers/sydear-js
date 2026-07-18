// Basic chat example
import { Sydear } from "sydear";

const client = new Sydear(); // SYDEAR_API_KEY env var

const resp = await client.chat.create({
  model: "sydear-auto",
  messages: [{ role: "user", content: "What is the capital of Thailand?" }],
});

console.log(resp.choices[0].message.content);
console.log("Usage:", resp.usage);