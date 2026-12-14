import { sendResetCode } from "@/lib/passwordReset";

export function POST(request: Request) {
  return sendResetCode(request);
}
