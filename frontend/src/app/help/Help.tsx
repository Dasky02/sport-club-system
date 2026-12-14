"use client";

import Link from "next/link";
import { useCallback } from "react";
import { getAccountContext, getClubSetupStatus } from "@/api/club";
import { ResourceView, useResource } from "@/components/club/Resource";
import { useAuth } from "@/context/AuthContext";
import { groups, type Chapter } from "./chapters";

// Render plain text, emphasis and local links only. No raw HTML or remote URLs.
function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\(\/[a-z0-9/-]*\))/gi).map((part, i) => {
    if (i % 2 === 0) return part;
    if (part.startsWith("**")) return <strong key={i}>{part.slice(2, -2)}</strong>;
    const [label, href] = part.slice(1, -1).split("](");
    return href.startsWith("//") ? label : <Link key={i} href={href}>{label}</Link>;
  });
}

async function loadChapters(): Promise<Chapter[]> {
  const response = await fetch("/help/content", { cache: "no-store" });
  if (!response.ok) throw new Error("Nápověda není dostupná.");
  return response.json();
}

export function Help() {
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
  return <section className="club-page help-page">
    <h1>Nápověda</h1>
    {!ready ? <p role="status">{sessionError || "Ověřuji účet…"}</p> :
      <ResourceView {...result}>{(chapters) => chapters.length ? <div className="help-layout">
        <nav className="detail-card help-contents" aria-label="Obsah nápovědy">
          <h2>Obsah</h2>
          <ul>{chapters.map(({ id, title }) => <li key={id}><a href={"#" + id}>{title}</a></li>)}</ul>
        </nav>
        <div className="club-stack">
          {chapters.map(({ id, title, steps, faq }) =>
            <section key={id} className="detail-card help-chapter" id={id} aria-labelledby={"help-" + id}>
              <h2 id={"help-" + id}>{title}</h2>
              {!!steps.length && <ol>{steps.map((step, index) => <li key={index}>{inline(step)}</li>)}</ol>}
              {faq?.map(({ question, answer }, index) =>
                <details key={index}><summary>{question}</summary><p>{inline(answer)}</p></details>)}
            </section>)}
        </div>
      </div> : <p>Pro tento účet zatím chybí návod.</p>}</ResourceView>}
  </section>;
}
