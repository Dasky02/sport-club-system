"use client";

import { LoginNotice } from "@/components/LoginNotice";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { authRegister } from "@/api/api";
import { mapErrorToMessage, mapFieldErrors } from "@/api/errorMapper";
import { useAuth } from "@/context/AuthContext";
import { loginDestination } from "./loginDestination";
import { passwordLengthError, passwordLengthHint } from "./passwordLength";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const isRegister = mode === "register";
  const { login, user, initialized, sessionError } = useAuth();
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [registered, setRegistered] = useState(false);
  const [showPasswords, setShowPasswords] = useState(false);
  const errorSummary = useRef<HTMLDivElement>(null);
  const formId = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (error) errorSummary.current?.focus();
  }, [error, fieldErrors]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!initialized || pending) return;
    const data = new FormData(event.currentTarget);
    const username = String(data.get("username") ?? "").trim();
    const password = String(data.get("password") ?? "");
    const passwordConfirmation = String(data.get("passwordConfirmation") ?? "");
    if (isRegister && password !== passwordConfirmation) {
      setError("Hesla se neshodují.");
      setFieldErrors({ passwordConfirmation: "Hesla se neshodují." });
      return;
    }
    const message = passwordLengthError(password, isRegister);
    if (message) {
      setError(message);
      setFieldErrors({ password: message });
      return;
    }
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      if (isRegister) {
        await authRegister({ username, password });
        setRegistered(true);
      } else {
        await login({ username, password });
        const next = new URLSearchParams(window.location.search).get("next");
        router.replace(loginDestination(next, window.location.origin));
      }
    } catch (caught: unknown) {
      setError(mapErrorToMessage(caught));
      setFieldErrors(mapFieldErrors(caught, ["username", "password"]));
    } finally {
      setPending(false);
    }
  };

  if (initialized && user && !sessionError) {
    return <section className="state-card"><h1>Jste přihlášeni jako {user.username}.</h1><Link className="button" href="/dashboard">Otevřít přehled</Link></section>;
  }

  if (registered) {
    return <section className="state-card"><h1>Účet je připravený.</h1><p role="status">Přihlaste se a doplňte osobní údaje.</p><Link className="button" href="/login">Přejít k přihlášení</Link></section>;
  }

  const fields = [
    { name: "username", label: "Uživatelské jméno", type: "text", autocomplete: "username", min: 3, max: 50, hint: isRegister ? "3–50 znaků" : "" },
    { name: "password", label: "Heslo", type: "password", autocomplete: isRegister ? "new-password" : "current-password", min: 6, max: undefined, hint: isRegister ? passwordLengthHint : "" },
  ];
  if (isRegister) fields.push({ name: "passwordConfirmation", label: "Heslo znovu", type: "password", autocomplete: "new-password", min: 6, max: undefined, hint: "" });

  return (
    <section className="auth-card">
        <h1>{isRegister ? "Vytvořit účet" : "Přihlášení"}</h1>
        {!isRegister && <LoginNotice />}
        <form ref={formId} method="post" onSubmit={submit} aria-busy={!initialized || pending}>
          {error && (
            <div className="message message-error form-error" role="alert" ref={errorSummary} tabIndex={-1}>
              {Object.keys(fieldErrors).length ? (
                <ul>
                  {Object.entries(fieldErrors).map(([field, message]) => (
                    <li key={field}><a href={`#${field}`} onClick={(event) => {
                      event.preventDefault();
                      (formId.current?.elements.namedItem(field) as HTMLInputElement | null)?.focus();
                    }}>{message}</a></li>
                  ))}
                </ul>
              ) : error}
            </div>
          )}
          <fieldset className="auth-fields" disabled={!initialized || pending}>
          {fields.map(({ name, label, type, autocomplete, min, max, hint }) => (
            <div className="field" key={name}>
              <div className="auth-field-caption">
                <label htmlFor={name}>{label}</label>
                {name === "password" && <button className="text-button" type="button" aria-controls={isRegister ? "password passwordConfirmation" : "password"}
                  onClick={() => setShowPasswords((show) => !show)}>{showPasswords ? "Skrýt heslo" : "Zobrazit heslo"}</button>}
              </div>
              <input id={name} name={name} type={type === "password" && showPasswords ? "text" : type}
                autoComplete={autocomplete} minLength={min} maxLength={max}
                spellCheck={false} autoCapitalize="none" required
                aria-invalid={!!fieldErrors[name]}
                aria-describedby={[hint && `${name}-hint`, fieldErrors[name] && `${name}-error`].filter(Boolean).join(" ") || undefined} />
              {hint && <span id={`${name}-hint`} className="field-hint">{hint}</span>}
              {fieldErrors[name] && <span id={`${name}-error`} className="field-error">{fieldErrors[name]}</span>}
            </div>
          ))}
          <button className="button full-width" type="submit">{pending ? "Odesílám…" : isRegister ? "Vytvořit účet" : "Přihlásit se"}</button>
          </fieldset>
        </form>
        <noscript><p className="message message-error">Pro přihlášení nebo registraci zapněte JavaScript.</p></noscript>
        <div className="auth-links">
          {!isRegister && <Link href="/help/obnova-hesla">Zapomněli jste heslo?</Link>}
          <p>{isRegister ? "Už máte účet? " : "Ještě nemáte účet? "}<Link href={isRegister ? "/login" : "/register"}>{isRegister ? "Přihlásit se" : "Zaregistrovat se"}</Link></p>
        </div>
    </section>
  );
}
