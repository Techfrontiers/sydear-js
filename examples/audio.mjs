// Text-to-Speech example
import { Sydear } from "sydear";
import { writeFile } from "fs/promises";

const client = new Sydear();

const audio = await client.audio.speech({
  input: "สวัสดีครับ นี่คือ Sydear",
  model: "sydear-echo",
});

await writeFile("hello.mp3", audio);
console.log(`Wrote hello.mp3 (${audio.length} bytes)`);