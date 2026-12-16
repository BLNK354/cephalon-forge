import { manifest } from "@cephalon-forge/game-data";
import { BuildConfigurationSchema } from "@cephalon-forge/shared";
import { spendAi } from "../aiLimits";
import { answerQuestion, UncheckedAnswer } from "./answer";
import { buildFacts } from "./facts";

/*
 * POST /api/build-question: a question about the build being edited. The server
 * calculates the build itself (it never trusts numbers from the browser), and the AI
 * answers from those numbers alone. Sign-in and limits are in aiLimits.ts.
 */

export const MAX_QUESTION = 300;

export type BuildQuestionReply =
  | { answer: string; answerable: boolean; left: number }
  | { error: string; wait?: number };

export async function handleBuildQuestion(request: Request): Promise<Response> {
  const reply = (status: number, body: BuildQuestionReply) => Response.json(body, { status });
  try {
    const body = (await request.json().catch(() => null)) as {
      question?: unknown;
      warframeId?: unknown;
      configuration?: unknown;
    } | null;
    const question = typeof body?.question === "string" ? body.question.trim() : "";
    if (!question) return reply(400, { error: "Type a question about this build." });
    if (question.length > MAX_QUESTION) {
      return reply(400, { error: `Keep it under ${MAX_QUESTION} characters.` });
    }
    const configuration = BuildConfigurationSchema.safeParse(body?.configuration);
    const facts =
      configuration.success && typeof body?.warframeId === "string"
        ? buildFacts({
            warframeId: body.warframeId,
            gameDataVersion: manifest.version,
            configuration: configuration.data,
          })
        : null;
    if (!facts) return reply(400, { error: "This build couldn't be read. Reload the page." });

    const spend = await spendAi(request, "question");
    if ("error" in spend) return reply(spend.status, { error: spend.error, wait: spend.wait });

    try {
      const answer = await answerQuestion(facts, question);
      return reply(200, { ...answer, left: spend.left });
    } catch (err) {
      console.error("build question failed", err);
      await spend.giveBack();
      return reply(502, {
        error:
          err instanceof UncheckedAnswer
            ? "The AI's answer used numbers the site couldn't check, so it isn't shown. Try asking another way. This doesn't count toward your limit."
            : "The AI didn't answer in time. This doesn't count toward your limit. Try again.",
      });
    }
  } catch (err) {
    console.error("build question failed", err);
    return reply(500, { error: "Something went wrong. Please try again." });
  }
}
