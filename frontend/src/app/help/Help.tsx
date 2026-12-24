"use client";

import { ImageDialog } from "@/components/ImageDialog";
import { ClubIcon } from "@/components/ClubIcon";
import Image from "next/image";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { getAccountContext, getClubSetupStatus } from "@/api/club";
import { ResourceView, useResource } from "@/components/club/Resource";
import { useAuth } from "@/context/AuthContext";
import { groups, type Chapter } from "./chapters";

// Render text, local links and bundled example screenshots only. No raw HTML or remote URLs.
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\(\/[a-z0-9/#-]*\))/gi).map((part, i) => {
    if (i % 2 === 0) return part;
    if (part.startsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (part.startsWith("`")) return <code key={i}>{part.slice(1, -1)}</code>;
    const [label, href] = part.slice(1, -1).split("](");
    return href.startsWith("//") ? label : <Link key={i} href={href}>{label}</Link>;
  });
}

function HelpImage({ src, caption, screen = false, children }: {
  src: string; caption: string; screen?: boolean; children: ReactNode;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  return <>
    <figure className={screen ? "help-example help-screen" : "help-example"}>
      <button className="help-zoom" type="button" aria-label={`Zvětšit ukázku: ${caption}`}
        onClick={() => dialog.current?.showModal()}>
        {children}
        <span><ClubIcon name="search" /> Zvětšit</span>
      </button>
      <figcaption>{caption}</figcaption>
    </figure>
    <ImageDialog dialog={dialog} title="Ukázka z nápovědy" src={src} alt={caption} />
  </>;
}

function MarkdownArticle({ source }: { source: string }) {
  const blocks = source.split(/\n\s*\n/);
  const headings = new Map<number, { id: string; label: string }>();
  const used = new Set<string>();
  blocks.forEach((block, index) => {
    const label = block.trim().match(/^## (.+)$/)?.[1];
    if (!label) return;
    const slug = label.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase()
      .replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    const id = "krok-" + (used.has(slug) ? slug + "-" + index : slug);
    used.add(slug);
    headings.set(index, { id, label });
  });
  useEffect(() => {
    if (location.hash.startsWith("#krok-")) document.getElementById(location.hash.slice(1))?.scrollIntoView();
  }, [source]);
  return <>
    {headings.size > 1 && <nav aria-label="Na této stránce" className="help-jumps">
      <strong>Na této stránce</strong>
      <ol>{[...headings.values()].map(({ id, label }) => <li key={id}><a href={"#" + id}>{label}</a></li>)}</ol>
    </nav>}
    {blocks.map((block, index) => {
    const lines = block.trim().split("\n");
    const first = lines[0];
    const screen = block.trim().match(/^!\[([^\]\n]+)\]\((\/(?:guides\/[a-z-]+\.png|tour\/[a-z-]+\.webp))\)$/);
    if (screen) {
      const [, caption, src] = screen;
      return <HelpImage src={src} caption={caption} screen key={index}>
        <Image src={src} alt={caption} unoptimized width={1120} height={720} />
      </HelpImage>;
    }
    const diagram = block.trim().match(/^!\[([^\]]+)\]\(\/preview-(lineup|calendar|season|locks)\.svg\)$/);
    if (diagram) return <HelpImage src={`/preview-${diagram[2]}.svg`} caption={diagram[1]} key={index}>
      <Image src={`/preview-${diagram[2]}.svg`} width={440} height={180} unoptimized alt={diagram[1]} />
    </HelpImage>;
    const example = block.trim().match(/^!\[([^\]\n]+)\]\(\/preview-(reply|fees|attendance)\.png\)$/);
    if (example) {
      const [, caption, kind] = example;
      return <HelpImage src={`/preview-${kind}.png`} caption={caption} key={index}>
        <Image src={`/preview-${kind}.png`} width={796} height={kind === "reply" ? 390 : kind === "fees" ? 348 : 482}
          sizes="(max-width: 600px) 90vw, 398px" alt={caption} />
      </HelpImage>;
    }
    if (lines.length === 1 && first.startsWith("## ")) return <h2 key={index} id={headings.get(index)?.id} tabIndex={-1}>{inline(first.slice(3))}</h2>;
    if (lines.length === 1 && first.startsWith("### ")) return <h3 key={index}>{inline(first.slice(4))}</h3>;
    const marker = /^\d+\.\s+/.test(first) ? /^\d+\.\s+/ : /^-\s+/;
    if (lines.every((line) => marker.test(line))) {
      const List = first.startsWith("-") ? "ul" : "ol";
      return <List key={index}>{lines.map((line, item) => <li key={item}>{inline(line.replace(marker, ""))}</li>)}</List>;
    }
    return <p key={index}>{inline(lines.join(" "))}</p>;
  })}
    {headings.size > 1 && <a className="back-link" href="#help-topic-title">↑ Zpět na obsah kapitoly</a>}
  </>;
}

async function loadChapters(): Promise<Chapter[]> {
  const response = await fetch("/help/content", { cache: "no-store" });
  if (!response.ok) throw new Error("Nápověda není dostupná.");
  return response.json();
}

function HelpContents({ chapters, topic }: { chapters: Chapter[]; topic?: string }) {
  const [query, setQuery] = useState("");
  const normalize = (value: string) => value.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
  const terms = normalize(query).trim().split(/\s+/);
  const bySection = new Map<string, Chapter[]>();
  for (const chapter of chapters) {
    const index = normalize([chapter.title, chapter.section, chapter.markdown, ...chapter.steps,
      ...(chapter.faq ?? []).flatMap(({ question, answer }) => [question, answer])].join(" "));
    if (!terms.every((term) => index.includes(term))) continue;
    const section = chapter.section ?? "Další návody";
    const entries = bySection.get(section);
    if (entries) entries.push(chapter);
    else bySection.set(section, [chapter]);
  }
  return <nav className="help-contents" aria-label="Obsah nápovědy">
    <label className="field help-search">Hledat v nápovědě
      <input type="search" value={query} onChange={(event) => setQuery(event.target.value)} />
    </label>
    {!bySection.size && <p role="status">Žádný návod neodpovídá hledání.</p>}
    {[...bySection].map(([section, entries]) => <div key={section} className="help-section">
      {topic ? <p>{section}</p> : <h2>{section}</h2>}
      <ul>{entries.map(({ id, title }) => <li key={id}>
        <Link href={`/help/${id}`} aria-current={id === topic ? "page" : undefined}>{title}</Link>
      </li>)}</ul>
    </div>)}
  </nav>;
}

export function Help({ topic }: { topic?: string }) {
  const { user, loading, initialized, sessionError } = useAuth();
  const ready = initialized && !loading && !sessionError;
  const load = useCallback(async () => {
    if (!ready) return [];
    const complete = user?.profileState === "COMPLETE";
    const [chapters, context, setup] = await Promise.all([
      loadChapters(),
      complete ? getAccountContext() : null,
      complete && user.accountType === "STANDARD" ? getClubSetupStatus() : null,
    ]);
    const visible = groups(user, context, !!setup?.available && !setup.completed);
    return chapters.filter((chapter) => chapter.audience.some((group) => visible.has(group)));
  }, [ready, user]);
  const result = useResource(load, user?.id);
  useEffect(() => {
    if (!topic && result.resource.state === "ready" && location.hash) {
      const legacyTopic = location.hash.slice(1);
      if (result.resource.data.some(({ id }) => id === legacyTopic)) location.replace(`/help/${legacyTopic}`);
    }
  }, [result.resource, topic]);
  return <section className="club-page help-page">
    {!topic && <h1>Nápověda</h1>}
    {topic && <Link className="back-link" href="/help">← Nápověda</Link>}
    {!ready ? <p role="status">{sessionError || "Ověřuji účet…"}</p> :
      <ResourceView {...result}>{(chapters) => {
        const selected = chapters.find(({ id }) => id === topic);
        if (topic && !selected) return <><h1>Téma není dostupné</h1><p>Vyberte jiné téma z rozcestníku nápovědy.</p></>;
        if (!chapters.length) return <p>Pro tento účet zatím chybí návod.</p>;
        return <div className={selected ? "help-layout" : "help-index"}>
          <HelpContents chapters={chapters} topic={topic} />
          {selected && <article className="help-chapter" aria-labelledby="help-topic-title">
            <h1 id="help-topic-title">{selected.title}</h1>
            {selected.markdown ? <MarkdownArticle source={selected.markdown} /> : <>
              {!!selected.steps.length && <ol>{selected.steps.map((step, index) => <li key={index}>{inline(step)}</li>)}</ol>}
              {selected.faq?.map(({ question, answer }, index) =>
                <details key={index}><summary>{question}</summary><p>{inline(answer)}</p></details>)}
            </>}
          </article>}
        </div>;
      }}</ResourceView>}
  </section>;
}
