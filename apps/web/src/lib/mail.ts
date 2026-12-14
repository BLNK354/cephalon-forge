import { createTransport } from "nodemailer";

/** Any mailbox that allows SMTP. Defaults to Gmail, which needs an app password. */
export function mailReady(): boolean {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

export type CodeKind = "verification" | "password reset";

export async function sendCodeEmail(
  to: string,
  code: string,
  minutes: number,
  kind: CodeKind,
): Promise<void> {
  const user = process.env.SMTP_USER!;
  const port = Number(process.env.SMTP_PORT ?? 465);
  const transport = createTransport({
    host: process.env.SMTP_HOST ?? "smtp.gmail.com",
    port,
    secure: port === 465,
    requireTLS: true,
    auth: { user, pass: process.env.SMTP_PASS },
    connectionTimeout: 8_000,
    greetingTimeout: 8_000,
    socketTimeout: 8_000,
  });
  const note = `It works for ${minutes} minutes. If you didn't ask for it, ignore this email.`;
  await transport.sendMail({
    from: { name: "Cephalon Forge", address: process.env.MAIL_FROM ?? user },
    to: { name: "", address: to },
    subject: `${code} is your Cephalon Forge ${kind} code`,
    text: `Your Cephalon Forge ${kind} code is ${code}.\n\n${note}`,
    html: `<div style="font-family:sans-serif;font-size:16px">
<p>Your Cephalon Forge ${kind} code is</p>
<p style="font-size:32px;font-weight:bold;letter-spacing:6px">${code}</p>
<p>${note}</p></div>`,
  });
}
