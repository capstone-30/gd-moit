import "server-only";
import { mkdir, writeFile } from "node:fs/promises";
import nodemailer from "nodemailer";
import { ApiError } from "../kernel/errors";
import { demoEnabled } from "../modules/campus/api";
import { logError } from "./log";

// SMTP 오류 문구에는 수신 주소가 들어갈 수 있으므로 오류 분류 코드만 기록한다.
function mailErrorCode(error: unknown) {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === "string" && /^E[A-Z]+$/.test(code)
    ? `MAIL_UNAVAILABLE_${code}`
    : "MAIL_UNAVAILABLE";
}
export async function sendOtp(challenge: {
  id: string;
  code: string;
  email: string;
}) {
  if (demoEnabled(process.env)) return;
  try {
    if (process.env.NODE_ENV !== "production" && process.env.TEST_MAIL_DIR) {
      await mkdir(process.env.TEST_MAIL_DIR, { recursive: true, mode: 0o700 });
      await writeFile(
        `${process.env.TEST_MAIL_DIR}/${challenge.id}.json`,
        JSON.stringify({
          to: { address: challenge.email, name: "" },
          code: challenge.code,
        }),
        { mode: 0o600 },
      );
    } else {
      const transport = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: Number(process.env.SMTP_PORT ?? 587),
        requireTLS: true,
        secure: Number(process.env.SMTP_PORT) === 465,
        auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASSWORD },
      });
      await transport.sendMail({
        from: process.env.SMTP_FROM,
        to: { address: challenge.email, name: "" },
        subject: "모잇 인증번호",
        text: `인증번호: ${challenge.code}\n10분 이내에 입력해주세요.`,
      });
    }
  } catch (error) {
    logError(mailErrorCode(error));
    throw new ApiError(503, "MAIL_UNAVAILABLE");
  }
}
