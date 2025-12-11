import { serve } from "@hono/node-server";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { Hono } from "hono";
import { z } from "zod";
import { readPrompts } from "@/lib/prompt";
import { model } from "@/lib/proxy";
import { fileSchema } from "@/lib/template";

export const app = new Hono();

app.get("/", (c) => c.json({ status: "ok", service: "template-api" }));

app.post("/analyze", async (c) => {
  try {
    const { doc } = await c.req.json();
    if (!doc) {
      return c.json({ error: "doc is required" }, 400);
    }

    const prompts = await readPrompts();

    const { files } = await model()
      .withStructuredOutput(z.object({ files: z.array(fileSchema) }))
      .invoke([
        new SystemMessage(prompts),
        new SystemMessage("---Begin of the document---"),
        new HumanMessage(doc),
      ]);

    return c.json(files);
  } catch (error) {
    console.error("Error in /analyze endpoint:", error);
    return c.json({ error: "An internal error occurred" }, 500);
  }
});

const port = 9527;
console.log(`Server is running on port ${port}`);

serve({
  fetch: app.fetch,
  port,
});
