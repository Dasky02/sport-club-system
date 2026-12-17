"use client";

import { createSport, getSports, updateSport } from "@/api/club";
import { allPages } from "@/api/teams";
import type { SportResponse } from "@/api/types";
import { AccessGate } from "./AccessGate";
import { useSaveNotice } from "./SaveNotice";
import { useAuth } from "@/context/AuthContext";
import { AdminPageHeader } from "./club/AdminPageHeader";
import { DataTable, GridValidationError, type GridValues } from "./club/DataTable";
import { ResourceView, useResource } from "./club/Resource";

const loadSports = () => allPages(getSports);
const sportStatus = (active: boolean) => active ? "Aktivní" : "Neaktivní";

function SportStatus({ active }: { active: boolean }) {
  return <span className={active ? "pill" : "pill pill-inactive"}>{sportStatus(active)}</span>;
}

function SportsContent() {
  const { context } = useAuth();
  const notify = useSaveNotice();
  const { resource, reload } = useResource(loadSports, null, true);

  async function save(values: GridValues, sport: SportResponse | null) {
    const name = values.name.trim();
    const code = values.code?.trim().toUpperCase() ?? "";
    const errors: Record<string, string> = {};
    if (!name) errors.name = "Vyplňte název sportu.";
    if (!sport && !/^[A-Z][A-Z0-9_]{0,39}$/.test(code)) {
      errors.code = "Začněte písmenem A–Z. Použijte písmena bez diakritiky, číslice nebo podtržítko.";
    }
    if (Object.keys(errors).length) throw new GridValidationError(errors);

    if (sport) {
      const active = values.active === "true";
      if (sport.name !== name) await updateSport(sport.id, { name, ...(sport.active !== active && { active }) });
      else if (sport.active !== active) await updateSport(sport.id, { active });
      notify("Změna sportu byla uložena.");
    } else {
      const created = await createSport({ name, code });
      notify("Sport byl přidán.", context?.capabilities.includes("MANAGE_TEAMS") ? {
        label: `Vytvořit tým pro ${created.name}`,
        href: { pathname: "/admin/teams", query: { sport: created.id }, hash: "novy-tym" },
      } : undefined);
    }
    reload();
  }

  return <section className="club-page">
    <AdminPageHeader title="Sporty" />
    <ResourceView resource={resource} reload={reload}>{(rows) => <DataTable
      title="Evidované sporty" hideTitle rows={rows} empty="Zatím nejsou evidované žádné sporty."
      create={{ id: "novy-sport", label: "Přidat sport" }}
      columns={[
        { id: "name", label: "Název sportu", value: (sport) => sport.name, minWidth: 105,
          edit: { label: "Název sportu", initial: (sport) => sport?.name ?? "", maxLength: 100 } },
        { id: "code", label: "Kód sportu", value: (sport) => sport.code, cell: (sport) => <code>{sport.code}</code>, minWidth: 94,
          edit: { label: "Kód sportu", initial: (sport) => sport?.code ?? "", when: (sport) => !sport, maxLength: 40,
            hint: "Až 40 znaků. Kód se uloží velkými písmeny a je trvalý." } },
        { id: "active", label: "Stav", value: (sport) => sportStatus(sport.active), cell: (sport) => <SportStatus active={sport.active} />, minWidth: 87,
          edit: { label: "Stav sportu", initial: (sport) => String(sport?.active ?? true), when: (sport) => sport !== null,
            options: () => [{ value: "true", label: "Aktivní" }, { value: "false", label: "Neaktivní" }] } },
      ]}
      edit={{ save, addLabel: "Přidat sport" }}
    />}</ResourceView>
  </section>;
}

export function SportsManager() {
  return <AccessGate completeProfile capability="MANAGE_SPORTS"><SportsContent /></AccessGate>;
}
