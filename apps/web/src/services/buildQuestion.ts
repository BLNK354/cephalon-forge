import type { User } from "firebase/auth";
import type { BuildConfiguration } from "@cephalon-forge/shared";
import type { BuildQuestionReply } from "@/lib/buildQuestion/handle";

/* The browser's side of questions about a build. The server calculates the build itself. */

export class QuestionError extends Error {}

export async function askAboutBuild(
  user: User,
  question: string,
  warframeId: string,
  configuration: BuildConfiguration,
): Promise<{ answer: string; answerable: boolean; left: number }> {
  let res: Response;
  try {
    res = await fetch("/api/build-question", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${await user.getIdToken()}`,
      },
      body: JSON.stringify({ question, warframeId, configuration }),
    });
  } catch {
    throw new QuestionError("Couldn't reach the site. Check your connection and try again.");
  }
  const reply = (await res.json().catch(() => ({}))) as BuildQuestionReply;
  if ("error" in reply || !res.ok) {
    throw new QuestionError(
      ("error" in reply && reply.error) || "Something went wrong. Please try again.",
    );
  }
  return reply;
}
