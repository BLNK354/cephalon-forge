import { sendCode } from "@/lib/emailCode";

export function POST(request: Request) {
  return sendCode(request);
}
