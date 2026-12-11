// The Tauri MCP bridge of a development build of OpenIDEA: a WebSocket that runs scripts in the app's window and
// takes native screenshots of it. Shared by the desktop tests and the screenshot script.
import { realpathSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";

export const root = resolve(import.meta.dir, "../..");
export const openidea = realpathSync(resolve(process.env.OPENIDEA_DIR ?? join(root, "../examples/openidea")));

/** The development app's identifier for this checkout, as OpenIDEA's scripts/dev-session.ts makes it. */
export function worktreeId(path: string): string {
  let hash = 0xcbf29ce484222325n;
  for (const byte of Buffer.from(path)) hash = BigInt.asUintN(64, (hash ^ BigInt(byte)) * 0x100000001b3n);
  return `ai.l0ng.openidea.dev.w${hash.toString(16).padStart(16, "0")}`;
}
export const identifier = worktreeId(openidea);

// ---------------------------------------------------------------------------------------------------------------
// The bridge

type Reply = { id: string; success: boolean; data?: unknown; error?: string };

export class Bridge {
  private next = 0;
  private waiting = new Map<string, (r: Reply) => void>();
  constructor(private socket: WebSocket) {
    socket.addEventListener("message", (e) => {
      const r = JSON.parse(String(e.data)) as Reply;
      this.waiting.get(r.id)?.(r);
      this.waiting.delete(r.id);
    });
  }

  call(command: string, args?: unknown, timeout = 30_000): Promise<Reply> {
    const id = `t${++this.next}`;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error(`${command} timed out`)), timeout);
      this.waiting.set(id, (r) => {
        clearTimeout(timer);
        resolve(r);
      });
      this.socket.send(JSON.stringify({ id, command, args }));
    });
  }

  /** Runs `body` (it may `await` and should `return`) in the main window; its result. */
  async js<T = unknown>(body: string, timeout = 30_000): Promise<T> {
    const r = await this.call("execute_js", { script: `return (async () => { ${body} })();` }, timeout);
    if (!r.success) throw new Error(`script failed: ${r.error}\n${body}`);
    const data = r.data;
    if (typeof data === "string") {
      try {
        return JSON.parse(data) as T;
      } catch {
        return data as T;
      }
    }
    return data as T;
  }

  /** Saves a native screenshot of the app window (the window only) as `file`. */
  async screenshot(file: string): Promise<void> {
    const r = await this.call("capture_native_screenshot", { format: "png" }, 60_000);
    if (!r.success) throw new Error(`screenshot: ${r.error}`);
    // A data URL, or an object holding one.
    const found = JSON.stringify(r.data).match(/data:image\/\w+;base64,[A-Za-z0-9+/=]+|[A-Za-z0-9+/=]{1000,}/);
    const base64 = found ? found[0] : "";
    writeFileSync(file, Buffer.from(base64.replace(/^data:image\/\w+;base64,/, ""), "base64"));
  }
}

export async function connect(): Promise<Bridge> {
  const deadline = Date.now() + Number(process.env.DESKTOP_WAIT_MS ?? 60_000);
  while (Date.now() < deadline) {
    for (let port = 9223; port <= 9322; port++) {
      const bridge = await new Promise<Bridge | null>((resolve) => {
        const socket = new WebSocket(`ws://127.0.0.1:${port}`);
        const timer = setTimeout(() => {
          socket.close();
          resolve(null);
        }, 500);
        socket.addEventListener("error", () => {
          clearTimeout(timer);
          resolve(null);
        });
        socket.addEventListener("open", async () => {
          const b = new Bridge(socket);
          const state = await b.call("invoke_tauri", { command: "plugin:mcp-bridge|get_backend_state" }, 2000).catch(() => null);
          clearTimeout(timer);
          const app = (state?.data as { app?: { identifier?: string } } | undefined)?.app;
          if (app?.identifier === identifier) resolve(b);
          else {
            socket.close();
            resolve(null);
          }
        });
      });
      if (bridge) return bridge;
    }
    await Bun.sleep(2000);
  }
  throw new Error(`no development app of ${openidea} is running: start it with pnpm dev:app there`);
}

