import { checkCode } from "@/lib/emailCode";

export function POST(request: Request) {
  return checkCode(request);
}
