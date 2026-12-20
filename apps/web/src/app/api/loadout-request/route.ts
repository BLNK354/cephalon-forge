import { handleLoadoutRequest } from "@/lib/buildRequest/loadoutRequest";

// The AI can be slow on the free plan: up to three tries of up to 25 seconds each, none started after 30.
export const maxDuration = 60;

export function POST(request: Request) {
  return handleLoadoutRequest(request);
}
