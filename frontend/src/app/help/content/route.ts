import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { audiences, type Chapter } from "../chapters";

export const dynamic = "force-dynamic";

const text = (value: unknown) => typeof value === "string" && value.trim().length > 0;

export async function GET() {
  const directory = process.env.HELP_DIR || join(process.cwd(), "help");
  const files = await readdir(directory, { withFileTypes: true }).catch(() => []);
  const chapters: Chapter[] = [];
  for (const file of files) {
    if (!file.isFile() || !/^[a-z][a-z0-9-]*\.json$/.test(file.name)) continue;
    try {
      const { title, order, audience, steps, faq }: Chapter = JSON.parse(await readFile(join(directory, file.name), "utf8"));
      if (!text(title) || !Number.isSafeInteger(order) || !Array.isArray(audience) || !audience.length
        || !audience.every((group) => audiences.includes(group)) || !Array.isArray(steps) || !steps.every(text)
        || (faq !== undefined && (!Array.isArray(faq) || !faq.every((item) => text(item.question) && text(item.answer))))
        || (!steps.length && !faq?.length)) throw new Error("Invalid chapter");
      chapters.push({ id: file.name.slice(0, -5), title, order, audience, steps, faq });
    } catch {
      console.warn("Vynechána neplatná kapitola nápovědy", file.name);
    }
  }
  chapters.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  return Response.json(chapters, { headers: { "Cache-Control": "no-store" }, status: chapters.length ? 200 : 503 });
}
