import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdir } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { NextResponse, type NextRequest } from "next/server";

// Next dev compiles each Go route in a separate process. Keep the SQLite
// connection, queue and workers together for the life of this browser server.
type Service = { address: string; token: string };
const runtime = globalThis as typeof globalThis & { stashService?: Promise<Service> };

async function startService(): Promise<Service> {
  const cwd = process.env.STASH_BROWSER_DATA || path.join(homedir(), ".stashget", "web");
  await mkdir(cwd, { recursive: true, mode: 0o700 });
  const token = randomUUID();
  const child = spawn(path.join(process.cwd(), "desktop-bin", "stash"), [], {
    cwd,
    stdio: ["pipe", "pipe", "inherit"],
    env: {
      ...process.env,
      STASH_BROWSER: "1",
      STASH_DESKTOP_TOKEN: token,
      STASH_MEDIA_DIR: process.env.STASH_MEDIA_DIR || path.join(homedir(), "Downloads", "Stashget"),
    },
  });
  return new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", () => {
      runtime.stashService = undefined;
      reject(new Error("Download service stopped before startup"));
    });
    child.stdout.once("data", (chunk) => {
      const address = chunk.toString().trim();
      if (!/^127\.0\.0\.1:\d+$/.test(address)) {
        child.kill();
        reject(new Error("Invalid service address"));
        return;
      }
      resolve({ address, token });
    });
  });
}

export const config = { matcher: "/api/:path*" };

export async function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const origin = request.headers.get("origin");
  const site = request.headers.get("sec-fetch-site");
  if (!/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
      (origin && origin !== "http://" + host && origin !== "https://" + host) ||
      (site && site !== "same-origin" && site !== "none")) {
    return new NextResponse("Forbidden", { status: 403 });
  }
  try {
    runtime.stashService ??= startService();
    const { address, token } = await runtime.stashService;
    const url = new URL("http://" + address);
    url.pathname = request.nextUrl.pathname;
    url.search = request.nextUrl.search;
    const headers = new Headers(request.headers);
    headers.set("X-Stash-Desktop", token);
    return NextResponse.rewrite(url, { request: { headers } });
  } catch (error) {
    runtime.stashService = undefined;
    console.error(error);
    return new NextResponse("Could not start the download service. Check the server log.", { status: 503 });
  }
}
