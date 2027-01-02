"use client";

import { useEffect, useState } from "react";
import { apiClient, mutateWithCsrf } from "@/api/api";
import { AdminPageHeader } from "./club/AdminPageHeader";
import { ClubIcon } from "./ClubIcon";

function Bulletin({ text }: { text: string }) {
  const [first, ...rest] = text.trim().split("\n");
  const heading = rest.length > 0 && first.length <= 80;
  return <aside className="club-bulletin" aria-label="Oznámení klubu">
    <div><ClubIcon name="bell" /> Oznámení klubu</div>
    {heading && <strong>{first}</strong>}
    <p>{heading ? rest.join("\n").trim() : text}</p>
  </aside>;
}

type Notice = { text: string };

export function LoginNotice({ edit = false }: { edit?: boolean }) {
  const [saved, setSaved] = useState<string>();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  useEffect(() => {
    const controller = new AbortController();
    apiClient.get<Notice>("/info/login-notice", { signal: controller.signal }).then(({ data }) => {
      setSaved(data.text);
      setText(data.text);
    }).catch(() => { if (!controller.signal.aborted) setStatus("Oznámení se nepodařilo načíst."); });
    return () => controller.abort();
  }, []);

  async function publish(value: string) {
    setBusy(true);
    try {
      const result = await mutateWithCsrf<Notice, Notice>("POST", "/admin/login-notice", { text: value });
      setSaved(result.text);
      if (value || text.trim() === saved) setText(result.text);
      setStatus(result.text ? "Oznámení je zveřejněné." : "Oznámení bylo staženo.");
    } catch { setStatus("Změnu se nepodařilo uložit."); }
    finally { setBusy(false); }
  }

  if (!edit) return saved ? <Bulletin text={saved} /> : null;
  const draft = text.trim();
  const changed = saved !== undefined && draft !== saved;
  return <section className="club-page bulletin-editor">
    <AdminPageHeader title="Oznámení při přihlášení"
      subtitle="Zprávu uvidí i nepřihlášení návštěvníci. Vynechte osobní údaje."
      action={<span className="bulletin-state" data-live={!!saved}>
        {saved === undefined ? (status ? "Nedostupné" : "Načítám…") : saved ? "Zveřejněno" : "Skryto"}
      </span>} />
    <div className="bulletin-content">
      <div>
        <label htmlFor="club-bulletin">Veřejné oznámení</label>
        <p id="bulletin-hint">Chcete přidat nadpis? Napište ho na první řádek (do 80 znaků) a text začněte na dalším.</p>
        <textarea id="club-bulletin" aria-describedby="bulletin-hint" rows={8} maxLength={500} value={text}
          placeholder={"Odstávka portálu\nV sobotu od 8 do 10 hodin nebude možné se přihlásit."}
          disabled={busy || saved === undefined} onChange={event => { setText(event.target.value); setStatus(""); }} />
        <div className="bulletin-meta"><span>{changed ? "Nezveřejněné změny" : ""}</span>{text.length} / 500</div>
      </div>
      <div>
        <strong>Náhled při přihlášení</strong>
        {draft ? <Bulletin text={draft} /> : <p>Jakmile začnete psát, uvidíte zde náhled.</p>}
        {changed && saved && <details><summary>Co je teď zveřejněné</summary><Bulletin text={saved} /></details>}
      </div>
      <div className="bulletin-actions">
        <button className="button" disabled={busy || !draft || !changed}
          onClick={() => void publish(draft)}>{saved ? "Zveřejnit změny" : "Zveřejnit"}</button>
        {changed && <button className="button button-secondary" disabled={busy}
          onClick={() => { setText(saved ?? ""); setStatus(""); }}>Zahodit změny</button>}
        {saved && <button className="button button-secondary" disabled={busy}
          onClick={() => void publish("")}>Stáhnout oznámení</button>}
      </div>
      {status && <p role="status">{status}</p>}
    </div>
  </section>;
}
