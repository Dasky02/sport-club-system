"use client";

import { clubZone } from "@/components/events/clubTime";
import { phoneError } from "../phone";

import Dialog from "@mui/material/Dialog";
import { useState, type FormEvent } from "react";
import { activateChildAccount, createAccount, declineAccountPersonLink, getAccounts, linkAccountPerson, resetAccountPassword, setAccountEnabled, setAccountRole, setAccountType, type AdminAccount } from "@/api/accounts";
import { allPages, createPerson, getPersons } from "@/api/teams";
import type { AccountType, PersonResponse, UserRole } from "@/api/types";
import { mapFieldErrors } from "@/api/errorMapper";
import { useAuth } from "@/context/AuthContext";
import { AccessGate } from "../AccessGate";
import { useSaveNotice } from "../SaveNotice";
import { AdminPageHeader } from "./AdminPageHeader";
import { DataTable } from "./DataTable";
import { FormField } from "../FormField";
import { passwordLengthError, passwordLengthHint } from "../passwordLength";
import { FormError, PersonFields, personFromForm, ReasonField, SelectField } from "./Fields";
import { ResourceView, useResource } from "./Resource";

function NewPerson({ saved, close }: { saved: (person: PersonResponse) => void; close: () => void }) {
  const [pending, setPending] = useState(false); const [error, setError] = useState<unknown>(null); const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = event.currentTarget; const body = personFromForm(new FormData(form));
    setPending(true); setError(null); setErrors({});
    try {
      const invalidPhone = phoneError(body.phone);
      if (invalidPhone) { setErrors({ phone: invalidPhone }); return; }
      const person = await createPerson(body); form.reset(); saved(person); }
    catch (caught) { setError(caught); setErrors(mapFieldErrors(caught, ["firstName", "lastName", "birthDate", "email", "phone"])); }
    finally { setPending(false); }
  };
  return <form className="detail-card club-form" aria-label="Nová osoba pro účet" onSubmit={submit} aria-busy={pending}><PersonFields disabled={pending} errors={errors} /><FormError error={error} fieldErrors={errors} /><button className="button" disabled={pending}>{pending ? "Ukládám…" : "Vytvořit osobu"}</button><button type="button" className="text-button" disabled={pending} data-drawer-cancel onClick={close}>Zrušit</button></form>;
}

function NewAccount({ persons, saved, close }: { persons: PersonResponse[]; saved: (account: AdminAccount) => void; close: () => void }) {
  const [pending, setPending] = useState(false); const [error, setError] = useState<unknown>(null); const [errors, setErrors] = useState<Record<string, string>>({});
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = event.currentTarget; const data = new FormData(form); const password = String(data.get("password") ?? "");
    const message = passwordLengthError(password);
    if (message) { setError(null); setErrors({ password: message }); return; }
    const passwordInput = form.elements.namedItem("password"); if (passwordInput instanceof HTMLInputElement) passwordInput.value = "";
    setPending(true); setError(null); setErrors({});
    try { const account = await createAccount({ personId: String(data.get("personId") ?? ""), username: String(data.get("username") ?? "").trim(), password, accountType: String(data.get("accountType")) as AccountType }); form.reset(); saved(account); }
    catch (caught) { setError(caught); setErrors(mapFieldErrors(caught, ["personId", "username", "password", "accountType"])); }
    finally { const input = form.elements.namedItem("password"); if (input instanceof HTMLInputElement) input.value = ""; setPending(false); }
  };
  return <form className="detail-card club-form" aria-label="Nový přístupový účet" onSubmit={submit} aria-busy={pending}><SelectField name="personId" label="Ověřená osoba" defaultValue="" required disabled={pending} error={errors.personId}><option value="">Vyberte osobu bez účtu</option>{persons.map(person => <option key={person.id} value={person.id}>{person.firstName} {person.lastName}{person.birthDate ? ` · ${person.birthDate}` : ""}</option>)}</SelectField><FormField name="username" label="Uživatelské jméno" autoComplete="off" minLength={3} maxLength={50} required disabled={pending} error={errors.username} /><FormField name="password" label="První heslo" type="password" autoComplete="new-password" minLength={6} required disabled={pending} error={errors.password} hint={`${passwordLengthHint} Heslo předejte soukromě oprávněné osobě nebo ověřenému rodiči.`} /><SelectField name="accountType" label="Typ nového účtu" defaultValue="STANDARD" disabled={pending} error={errors.accountType} hint="Dětský účet vzniká zakázaný. Aktivujte jej po vytvoření hráčského profilu a schválení aktivního rodiče."><option value="STANDARD">Běžný účet</option><option value="CHILD">Dětský účet</option></SelectField><FormError error={error} fieldErrors={errors} /><button className="button" disabled={pending}>{pending ? "Ukládám…" : "Vytvořit přístupový účet"}</button><button type="button" className="text-button" disabled={pending} data-drawer-cancel onClick={close}>Zrušit</button></form>;
}

function AccountEditor({ account, persons, saved }: { account: AdminAccount; persons: PersonResponse[]; saved: (account: AdminAccount) => void }) {
  const [pending, setPending] = useState(false); const [error, setError] = useState<unknown>(null);
  const [resetOpen, setResetOpen] = useState(false);
  const [reveal, setReveal] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [confirmation, setConfirmation] = useState<{ title: string; description: string; action: () => Promise<AdminAccount | void> } | null>(null);
  const run = async (action: () => Promise<AdminAccount | void>) => { setPending(true); setError(null); setConfirmation(null); try { saved((await action()) ?? account); } catch (caught) { setError(caught); } finally { setPending(false); } };
  const submit = (event: FormEvent<HTMLFormElement>, action: (data: FormData) => Promise<AdminAccount>) => { event.preventDefault(); const data = new FormData(event.currentTarget); void run(() => action(data)); };
  const confirmType = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const data = new FormData(event.currentTarget); const type = String(data.get("accountType")) as AccountType; const reason = String(data.get("reason") ?? "").trim();
    setConfirmation({ title: "Potvrdit změnu typu účtu", description: "Změna typu odvolá dosavadní přihlášení. Účet zůstane zakázaný a jeho přístup bude nutné samostatně povolit nebo aktivovat. Historie hráče zůstane zachována.", action: () => setAccountType(account.id, type, reason) });
  };
  const changeAccess = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const reason = String(new FormData(event.currentTarget).get("reason") ?? "").trim();
    if (account.enabled) setConfirmation({ title: "Potvrdit zákaz účtu", description: "Zákaz odvolá přihlášení tohoto účtu. Pokud jde o posledního aktivního rodiče dítěte, zakáže také jeho dětský účet. Osoby a sportovní historie zůstanou zachovány.", action: () => setAccountEnabled(account.id, false, reason) });
    else void run(() => account.accountType === "CHILD" ? activateChildAccount(account.id, reason) : setAccountEnabled(account.id, true, reason));
  };
  function closeReset() {
    if (pending) return;
    setResetOpen(false);
    setPasswordError("");
    setReveal(false);
    setError(null);
  }
  function resetPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const password = String(values.get("newPassword") ?? "");
    const message = password.trim() ? passwordLengthError(password) : "Zadejte neprázdné heslo.";
    setPasswordError(message ?? "");
    setError(null);
    if (message) return;
    const input = form.elements.namedItem("newPassword");
    if (input instanceof HTMLInputElement) input.value = "";
    void run(() => resetAccountPassword(account.id, password, String(values.get("reason") ?? "").trim()));
  }

  return <article className="detail-card club-stack" aria-label={account.username} aria-busy={pending}>
    {account.personLinkRequestState === "REQUESTED" && <p>Čeká na ověření žádosti o propojení.</p>}
    {account.personLinkRequestState === "DECLINED" && <p>Žádost o propojení byla zamítnuta.</p>}
    <div className="account-security">
      <div><strong>Heslo účtu</strong><p>Pro člena, který se nemůže přihlásit.</p></div>
      <button type="button" className="button button-secondary button-small" disabled={pending} aria-haspopup="dialog"
        onClick={() => { setError(null); setResetOpen(true); }}>Obnovit heslo</button>
    </div>
    <div className="account-operations">
    {!account.personId && <form className="club-form" aria-label={`Propojení osoby ${account.username}`} onSubmit={event => submit(event, data => linkAccountPerson(account.id, String(data.get("personId") ?? ""), String(data.get("reason") ?? "").trim()))}>
      <SelectField name="personId" label="Osoba pro propojení" defaultValue="" required disabled={pending} hint="Propojení vyžaduje ověření identity a je trvalé."><option value="">Vyberte ověřenou osobu bez účtu</option>{persons.map(person => <option key={person.id} value={person.id}>{person.firstName} {person.lastName}</option>)}</SelectField><ReasonField label="Odůvodnění propojení" disabled={pending} /><button className="button button-small" disabled={pending}>Propojit ověřenou osobu</button>
    </form>}
    {account.personLinkRequestState === "REQUESTED" && <form className="club-form" aria-label="Zamítnutí žádosti o propojení"
      onSubmit={(event) => submit(event, (data) => declineAccountPersonLink(account.id, String(data.get("reason") ?? "").trim()))}>
      <ReasonField label="Odůvodnění zamítnutí žádosti" disabled={pending} />
      <button className="button button-secondary button-small" disabled={pending}>Zamítnout žádost</button>
    </form>}
    <form className="club-form" aria-label={`Role účtu ${account.username}`} onSubmit={event => submit(event, data => setAccountRole(account.id, String(data.get("role")) as UserRole, String(data.get("reason") ?? "").trim()))}>
      <SelectField name="role" label="Systémová role" defaultValue={account.role} disabled={pending || account.accountType === "CHILD"}><option value="USER">USER – běžný uživatel</option><option value="ADMIN">ADMIN – administrátor</option></SelectField><ReasonField label="Odůvodnění změny role" disabled={pending || account.accountType === "CHILD"} /><button className="button button-secondary button-small" disabled={pending || account.accountType === "CHILD"}>Uložit roli</button>
    </form>
    <form className="club-form" aria-label={`Typ účtu ${account.username}`} onSubmit={confirmType}>
      <SelectField name="accountType" label="Typ účtu" defaultValue={account.accountType} disabled={pending}><option value="STANDARD">Běžný účet</option><option value="CHILD">Dětský účet</option></SelectField><ReasonField label="Odůvodnění změny typu" disabled={pending} /><button className="button button-secondary button-small" disabled={pending}>Uložit typ účtu</button>
    </form>
    <form className="club-form" aria-label={`Přístup účtu ${account.username}`} onSubmit={changeAccess}>
      <ReasonField label="Odůvodnění změny přístupu" disabled={pending} /><button className="button button-secondary button-small" disabled={pending}>{account.enabled ? "Zakázat účet" : account.accountType === "CHILD" ? "Aktivovat dětský účet" : "Povolit účet"}</button>
    </form>
    </div>
    <Dialog open={resetOpen} onClose={closeReset} aria-labelledby="password-title" fullWidth maxWidth="xs">
      <form className="account-reset" onSubmit={resetPassword} aria-busy={pending}>
        <header><h2 id="password-title">Obnovit heslo</h2>
          <p>{account.username}{account.firstName && ` · ${account.firstName} ${account.lastName}`}</p>
        </header>
        <div className="password-entry">
          <FormField name="newPassword" label="Nové heslo" type={reveal ? "text" : "password"} autoComplete="new-password" minLength={6} required disabled={pending} error={passwordError} hint={passwordLengthHint} />
          <button type="button" className="text-button" aria-pressed={reveal} onClick={() => setReveal(!reveal)}>
            {reveal ? "Skrýt heslo" : "Zobrazit heslo"}
          </button>
        </div>
        <ReasonField label="Odůvodnění obnovy hesla" disabled={pending} />
        <p className="operation-warning">Obnova ukončí všechna přihlášení tohoto účtu. Nové heslo předejte soukromě po ověření totožnosti.</p>
        <FormError error={error} />
        <div className="actions">
          <button className="button button-secondary" type="button" onClick={closeReset} disabled={pending}>Zrušit</button>
          <button className="button" disabled={pending}>{pending ? "Ukládám…" : "Nastavit nové heslo"}</button>
        </div>
      </form>
    </Dialog>
    {confirmation && <section className="message" aria-label="Potvrzení změny účtu"><h4>{confirmation.title}</h4><p>{confirmation.description}</p><div className="actions"><button className="button button-small" disabled={pending} onClick={() => void run(confirmation.action)}>{confirmation.title}</button><button className="text-button" disabled={pending} onClick={() => setConfirmation(null)}>Zrušit změnu</button></div></section>}
    {!resetOpen && <FormError error={error} />}
  </article>;
}

async function loadAccounts() {
  const [accounts, persons] = await Promise.all([allPages(getAccounts), allPages(getPersons)]);
  const used = new Set(accounts.map((account) => account.personId));
  return { accounts, persons: persons.filter((person) => !used.has(person.id)) };
}

const accessStatus = (enabled: boolean) => enabled ? "Povolený" : "Zakázaný";
const createdDate = new Intl.DateTimeFormat("cs-CZ", { dateStyle: "medium", timeZone: clubZone });

function AccountsContent() {
  const { user, context, refreshUser } = useAuth();
  const notify = useSaveNotice();
  const { resource, reload, update } = useResource(loadAccounts, context, true);

  function saveAccount(account: AdminAccount) {
    update((data) => ({
      accounts: data.accounts.some(({ id }) => id === account.id)
        ? data.accounts.map((row) => row.id === account.id ? account : row)
        : [...data.accounts, account],
      persons: data.persons.filter(({ id }) => id !== account.personId),
    }));
    notify("Účet byl uložen.");
    if (account.id === user?.id) void refreshUser();
    else reload();
  }

  function savePerson(person: PersonResponse) {
    update((data) => ({ ...data, persons: [...data.persons, person] }));
    notify("Osoba byla vytvořena.");
  }
  return <section className="club-page">
    <AdminPageHeader title="Správa přístupových účtů" />
    <ResourceView resource={resource} reload={reload}>{({ accounts, persons }) => <div className="club-stack">
      <DataTable title="Evidované účty" rows={accounts} empty="Nejsou evidované žádné účty."
        create={{ id: "novy-ucet", label: "Přidat účet", disabled: !persons.length }}
        columns={[
          { id: "username", label: "Uživatelské jméno", value: (account) => account.username },
          { id: "person", label: "Osoba", value: (account) => account.firstName && account.lastName ? `${account.firstName} ${account.lastName}` : "Čeká na propojení" },
          { id: "role", label: "Role", value: (account) => account.role === "ADMIN" ? "Správce" : "Člen" },
          { id: "type", label: "Typ", value: (account) => account.accountType === "CHILD" ? "Dětský" : "Běžný" },
          { id: "state", label: "Stav", value: (account) => accessStatus(account.enabled),
            cell: (account) => <span className={account.enabled ? "pill" : "pill pill-inactive"}>{accessStatus(account.enabled)}</span> },
          { id: "profile", label: "Profil", value: (account) => account.profileState === "COMPLETE" ? "Dokončený" : "Nedokončený" },
          { id: "personLink", label: "Žádost o propojení", minWidth: 155, value: (account) => {
            if (account.personLinkRequestState === "REQUESTED") return "K ověření";
            if (account.personLinkRequestState === "DECLINED") return "Zamítnutá";
            return "—";
          } },
          { id: "createdAt", label: "Založeno", minWidth: 120, value: (account) => createdDate.format(new Date(account.createdAt)), sortValue: (account) => account.createdAt },
        ]}
        detail={{ panelTitle: (account) => account ? `Přístupový účet · ${account.username}` : "Nový přístupový účet",
          canOpen: (_account, field) => field === "username", render: (account, close) => account ?
          <AccountEditor account={account} persons={persons} saved={(updated) => { close(); saveAccount(updated); }} /> :
          <NewAccount persons={persons} saved={(created) => { close(); saveAccount(created); }} close={close} /> }}
      />
      <DataTable title="Osoby bez účtu" rows={persons} empty="Před přidáním účtu založte nebo vyberte ověřenou osobu."
        create={{ id: "nova-osoba", label: "Přidat osobu" }}
        columns={[
          { id: "person", label: "Osoba", value: (person) => `${person.firstName} ${person.lastName}` },
          { id: "birthDate", label: "Datum narození", value: (person) => person.birthDate ?? "—" },
        ]}
        detail={{ panelTitle: () => "Nová osoba pro účet", render: (_person, close) => <NewPerson saved={(created) => { close(); savePerson(created); }} close={close} /> }}
      />
    </div>}</ResourceView>
  </section>;
}
export function AccountsManager() { return <AccessGate completeProfile capability="MANAGE_ACCOUNTS"><AccountsContent /></AccessGate>; }
