/**
 * Makes REVIEW_LOGIN_PASSWORD_HASH for the App Review sign-in (reviewLogin.ts), on the owner's own
 * terminal:
 *
 *   npm run review-login-hash --workspace server
 *
 * The password is typed twice with nothing shown (not even stars), must be at least 16 characters,
 * and is never printed, written or passed as an argument. Only the hash is printed (standard
 * output), with the command that puts it on the server; the questions go to standard error.
 */
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { hashReviewPassword } from "./reviewLogin.js";

const MIN_LENGTH = 16;

/** Read one line from the terminal with echo off. Ctrl-C stops without an answer. */
function readHidden(question: string): Promise<string> {
  const stdin = process.stdin;
  process.stderr.write(question);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding("utf8");
  return new Promise((resolveLine, reject) => {
    let text = "";
    const finish = (err?: Error) => {
      stdin.off("data", onData);
      stdin.setRawMode(false);
      stdin.pause();
      process.stderr.write("\n");
      if (err) reject(err);
      else resolveLine(text);
    };
    const onData = (chunk: string) => {
      for (const ch of chunk) {
        if (ch === "\r" || ch === "\n" || ch === "\u0004") return finish();
        if (ch === "\u0003") return finish(new Error("Stopped. Nothing was made."));
        if (ch === "\u007f" || ch === "\b") { text = [...text].slice(0, -1).join(""); continue; }
        text += ch;
      }
    };
    stdin.on("data", onData);
  });
}

export async function runReviewLoginHash(): Promise<number> {
  if (!process.stdin.isTTY) {
    process.stderr.write("Run this in a terminal and type the password: it cannot be piped in or passed as an argument.\n");
    return 2;
  }
  const first = await readHidden(`App Review password (at least ${MIN_LENGTH} characters, not shown): `);
  if ([...first].length < MIN_LENGTH) {
    process.stderr.write(`Too short: at least ${MIN_LENGTH} characters. Nothing was made.\n`);
    return 1;
  }
  const again = await readHidden("The same password again: ");
  if (again !== first) {
    process.stderr.write("The two did not match. Nothing was made.\n");
    return 1;
  }
  process.stdout.write(`${hashReviewPassword(first)}\n`);
  process.stdout.write("Set it with: bash deploy/set-env.sh REVIEW_LOGIN_PASSWORD_HASH\n");
  return 0;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  runReviewLoginHash()
    .then((code) => { process.exitCode = code; })
    .catch((err: Error) => { process.stderr.write(`${err.message}\n`); process.exitCode = 1; });
}
