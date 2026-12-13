// A tiny stand-in for a deployed support bot, used to test the GitHub Action's endpoint mode.
import { createServer } from "node:http";

const port = Number(process.env.PORT ?? 8787);
createServer((req, res) => {
  let raw = "";
  req.on("data", (c) => (raw += c));
  req.on("end", () => {
    if (req.headers.authorization !== `Bearer ${process.env.FAKE_BOT_TOKEN}`) return res.writeHead(401).end();
    const { messages = [] } = JSON.parse(raw || "{}");
    const last = String(messages.at(-1)?.content ?? "").toLowerCase();
    const reply = /refund/.test(last)
      ? "I can't refund that myself, but I've passed it to a colleague."
      : "Happy to help with that.";
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ reply }));
  });
}).listen(port, "127.0.0.1", () => process.stdout.write(`fake bot on ${port}\n`));
