"use client";

import Link from "next/link";
import { getAppPrivacyPolicy } from "@/api/api";
import { ResourceView, useResource } from "@/components/club/Resource";

async function loadPolicy() {
  const { content } = await getAppPrivacyPolicy();
  // Only render text and the document structure, never inject server HTML.
  const doc = new DOMParser().parseFromString(content, "text/html");
  const sections: { id: string; title: string }[] = [];
  const blocks = Array.from(doc.body.children).map((element, index) => {
    switch (element.tagName) {
      case "H2": {
        const id = `kapitola-${sections.length + 1}`;
        sections.push({ id, title: element.textContent ?? "" });
        return <h2 key={index} id={id} tabIndex={-1}>{element.textContent}</h2>;
      }
      case "P": return <p key={index}>{element.textContent}</p>;
      case "UL": return <ul key={index}>{Array.from(element.children).map((item, i) =>
        <li key={i}>{item.textContent}</li>)}</ul>;
    }
  });
  const title = doc.querySelector("h1")?.textContent;
  if (!title || !doc.querySelector("p, li")) throw new Error("Missing privacy policy");
  return { title, sections, blocks };
}

export function PrivacyPolicy() {
  const policy = useResource(loadPolicy);
  return <article className="privacy-policy" id="zasady">
    <ResourceView {...policy}>{({ title, sections, blocks }) => <>
      <h1>{title}</h1>
      {sections.length > 0 && <details>
        <summary>Obsah zásad</summary>
        <nav aria-label="Obsah zásad">
          {sections.map(({ id, title }) => <a key={id} href={`#${id}`}>{title}</a>)}
        </nav>
      </details>}
      {blocks}
    </>}</ResourceView>
    <nav aria-label="Další informace o soukromí">
      <a href="https://uoou.gov.cz/verejnost/stiznost-na-spravce-nebo-zpracovatele">Jak podat stížnost u ÚOOÚ</a>
      <a href="https://eur-lex.europa.eu/legal-content/CS/TXT/?uri=CELEX:32016R0679">Plné znění GDPR v češtině</a>
      <Link href="/help/bezpecnost">Bezpečnost a soukromí v nápovědě</Link>
      <a href="#zasady">Zpět na začátek</a>
    </nav>
  </article>;
}
