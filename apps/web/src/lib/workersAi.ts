/*
 * Cloudflare Workers AI (free plan), for reading typed requests and answering questions.
 * Server only: the token is a secret. Answers are JSON that the model is told to match
 * `schema`; callers still check them, because a model can be wrong.
 */

const MODEL = "@cf/google/gemma-4-26b-a4b-it";
const TIMEOUT_MS = 25_000;

export class AiUnavailable extends Error {}

export const aiReady = () =>
  process.env.AI_FAKE === "1" ||
  Boolean(process.env.CLOUDFLARE_ACCOUNT_ID && process.env.CLOUDFLARE_AI_TOKEN);

export async function callWorkersAi(request: {
  system: string;
  user: string;
  schemaName: string;
  schema: object;
  maxTokens: number;
}): Promise<unknown> {
  const account = process.env.CLOUDFLARE_ACCOUNT_ID;
  const res = await fetch(
    `https://api.cloudflare.com/client/v4/accounts/${account}/ai/v1/chat/completions`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.CLOUDFLARE_AI_TOKEN}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: MODEL,
        messages: [
          { role: "system", content: request.system },
          { role: "user", content: request.user },
        ],
        response_format: {
          type: "json_schema",
          json_schema: { name: request.schemaName, schema: request.schema, strict: true },
        },
        // Hidden thinking doubles the time and cost, and these answers don't need it.
        chat_template_kwargs: { enable_thinking: false },
        max_tokens: request.maxTokens,
        temperature: 0,
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    },
  );
  if (!res.ok) throw new AiUnavailable(`Workers AI answered ${res.status}`);
  const reply = (await res.json()) as {
    choices?: { message?: { content?: string | null }; finish_reason?: string }[];
  };
  const choice = reply.choices?.[0];
  const content = choice?.message?.content ?? "";
  const json = content.slice(content.indexOf("{"), content.lastIndexOf("}") + 1);
  if (!json)
    throw new AiUnavailable(`Workers AI sent no JSON (${choice?.finish_reason ?? "no reason"})`);
  return JSON.parse(json);
}
