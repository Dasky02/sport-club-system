import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { audiences, type Chapter } from "../chapters";

export const dynamic = "force-dynamic";

const text = (value: unknown) => typeof value === "string" && value.trim().length > 0;

function markdownChapter(source: string): Omit<Chapter, "id"> {
  const parsed = source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n")
    .match(/^---\n([\s\S]+?)\n---\n\s*# ([^\n]+)\n([\s\S]+)$/);
  if (!parsed) throw new Error("Missing chapter metadata or heading");
  const [, metadata, title, body] = parsed;
  const order = metadata.match(/^order: ([0-9]+)$/m);
  const audience = metadata.match(/^audience: ([a-z, ]+)$/m);
  const section = metadata.match(/^section: (.+)$/m);
  if (!order || !audience || !text(body)) throw new Error("Invalid chapter metadata");
  return {
    title: title.trim(),
    order: Number(order[1]),
    audience: audience[1].split(",").map((group) => group.trim()) as Chapter["audience"],
    section: section?.[1].trim(),
    steps: [],
    markdown: body.trim(),
  };
}

export async function GET() {
  const directory = process.env.HELP_DIR || join(/* turbopackIgnore: true */ process.cwd(), "help");
  const files = await readdir(/* turbopackIgnore: true */ directory, { withFileTypes: true }).catch(() => []);
  const chapters = new Map<string, Chapter>();
  await Promise.all(files.map(async (file) => {
    const name = file.name.match(/^([a-z][a-z0-9-]*)\.(md|json)$/);
    if (!file.isFile() || !name) return;
    const [, id, extension] = name;
    try {
      const source = await readFile(/* turbopackIgnore: true */ join(directory, file.name), "utf8");
      const { title, order, audience, steps, faq, markdown, section }: Omit<Chapter, "id"> = extension === "md"
        ? markdownChapter(source) : JSON.parse(source);
      if (!text(title) || !Number.isSafeInteger(order) || !Array.isArray(audience) || !audience.length
        || !audience.every((group) => audiences.includes(group)) || !Array.isArray(steps) || !steps.every(text)
        || (faq !== undefined && (!Array.isArray(faq) || !faq.every((item) => text(item.question) && text(item.answer))))
        || (!steps.length && !faq?.length && !(extension === "md" && text(markdown)))) throw new Error("Invalid chapter");
      // Prefer valid Markdown regardless of the order in which disk reads finish.
      if (extension === "json" && chapters.has(id)) return;
      chapters.set(id, { id, title, order, audience, steps, faq,
        section: text(section) ? section : undefined, markdown: extension === "md" ? markdown : undefined });
    } catch {
      console.warn("Vynechána neplatná kapitola nápovědy", file.name);
    }
  }));
  const ordered = [...chapters.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  return Response.json(ordered, { headers: { "Cache-Control": "no-store" }, status: ordered.length ? 200 : 503 });
}
