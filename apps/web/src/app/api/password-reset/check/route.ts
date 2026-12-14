import { resetPassword } from "@/lib/passwordReset";

export function POST(request: Request) {
  return resetPassword(request);
}
