import {
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import { join } from "node:path";
import { json } from "node:stream/consumers";
import type { Plugin, PreviewServer, ViteDevServer } from "vite";

import type {
  ReviewCatalog,
  ReviewProgress,
  ReviewStatus,
  ReviewUpdate,
} from "../../src/types/reviewTodo.ts";

function isLocalRequest(request: IncomingMessage): boolean {
  const { host, origin } = request.headers;
  const address = request.socket.remoteAddress;
  if (!address || !["127.0.0.1", "::ffff:127.0.0.1", "::1"].includes(address))
    return false;
  if (!host || !/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host))
    return false;
  return (
    (!origin && request.method === "GET") ||
    origin === `http://${host}` ||
    origin === `https://${host}`
  );
}

function isStatus(value: unknown): value is ReviewStatus {
  return value === "done" || value === "skipped" || value === "pending";
}

function readProgress(file: string): ReviewProgress {
  if (!existsSync(file)) return {};
  const stored: unknown = JSON.parse(readFileSync(file, "utf8"));
  if (
    !stored ||
    typeof stored !== "object" ||
    Array.isArray(stored) ||
    !Object.values(stored).every(isStatus)
  ) {
    throw new Error("进度文件格式错误");
  }
  return stored as ReviewProgress;
}

async function readUpdate(
  request: IncomingMessage,
  catalog: ReviewCatalog,
): Promise<ReviewUpdate | undefined> {
  const length = Number(request.headers["content-length"]);
  if (
    request.headers["content-type"] !== "application/json" ||
    !Number.isInteger(length) ||
    length < 1 ||
    length > 512
  )
    return;
  const update = (await json(request).catch(
    () => null,
  )) as Partial<ReviewUpdate> | null;
  if (
    !update ||
    typeof update.id !== "string" ||
    !isStatus(update.previous) ||
    !isStatus(update.status) ||
    ![...catalog.issues, ...catalog.checks].some((group) =>
      group.items.some((task) => task.id === update.id),
    )
  )
    return;
  return { id: update.id, previous: update.previous, status: update.status };
}

function respond(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(body));
}

function registerReviewApi(server: ViteDevServer | PreviewServer) {
  const { root, base } = server.config;
  const directory = join(root, ".local");
  const progressFile = join(directory, "review-todo.json");
  server.middlewares.use(
    `${base}api/review-todo`,
    async (request, response) => {
      if (!isLocalRequest(request)) return respond(response, 403, null);
      if (request.method !== "GET" && request.method !== "PATCH")
        return respond(response, 405, null);
      try {
        const catalog: ReviewCatalog = JSON.parse(
          readFileSync(join(root, "docs", "review-todo.json"), "utf8"),
        );
        if (request.method === "GET") {
          return respond(response, 200, {
            catalog,
            progress: readProgress(progressFile),
          });
        }
        const update = await readUpdate(request, catalog);
        if (!update) return respond(response, 400, null);

        const progress = readProgress(progressFile);
        if ((progress[update.id] ?? "pending") !== update.previous)
          return respond(response, 409, progress);
        if (update.status === "pending") delete progress[update.id];
        else progress[update.id] = update.status;

        mkdirSync(directory, { recursive: true });
        const temporary = `${progressFile}.${process.pid}.tmp`;
        writeFileSync(temporary, JSON.stringify(progress, null, 2) + "\n");
        renameSync(temporary, progressFile);
        respond(response, 200, progress);
      } catch {
        respond(response, 500, null);
      }
    },
  );
}

export function reviewTodoPlugin(): Plugin {
  return {
    name: "riic-review-todo",
    configureServer: registerReviewApi,
    configurePreviewServer: registerReviewApi,
  };
}
