import { handleBuildRequest } from "@/lib/buildRequest/handle";

// The AI can be slow on the free plan; two tries of up to 25 seconds each.
export const maxDuration = 60;

export function POST(request: Request) {
  return handleBuildRequest(request);
}
