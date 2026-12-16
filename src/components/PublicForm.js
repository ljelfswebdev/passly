"use client";
import Link from "@/components/SiteLink";
import { useState, useRef, useCallback } from "react";
import Modal from "./ui/Modal";
import SelectField from "@/components/ui/SelectField";
import Icon from "./ui/Icon";
import { request } from "@/lib/client";

function Tick({ type = "checkbox", label, checked, change, required, name, value, consent }) {
  return (
    <label className="form-tick">
      <input
        type={type}
        name={name}
        checked={checked}
        value={value}
        required={required}
        onChange={(e) => change(type === "radio" ? value : e.target.checked)}
      />
      <span className="tick-face" aria-hidden="true">
        {type === "checkbox" && <Icon name="check" size={16} />}
      </span>
      <span>
        {label}
        {consent && (
          <>
            {" "}
            <Link href="/privacidad" target="_blank" className="text-link">
              Privacidad
            </Link>
          </>
        )}
      </span>
    </label>
  );
}
export function FormFields({ form, values, onChange }) {
  return form.fields.map((field) => {
    const { id, type, required, placeholder, options } = field;
    const label = field.label + (required ? " *" : "");
    const change = (v) => onChange(id, v);
    const value = values[id] ?? "";
    if (type === "checkbox" || type === "consent")
      return (
        <div key={id} className="grid gap-2">
          {type === "consent" && <p className="text-sm text-muted">{form.notice}</p>}
          <Tick
            name={id}
            label={label}
            checked={value === true}
            required={required}
            consent={type === "consent"}
            change={change}
          />
        </div>
      );
    if (type === "radio")
      return (
        <fieldset key={id} className="grid min-w-0 gap-2.5">
          <legend className="mb-2 text-sm font-bold">{label}</legend>
          {options.map((o, i) => (
            <Tick
              key={i}
              type="radio"
              name={id}
              value={o}
              label={o}
              required={required}
              checked={value === o}
              change={change}
            />
          ))}
        </fieldset>
      );
    if (type === "select")
      return (
        <SelectField
          key={id}
          name={id}
          label={label}
          choices={{
            "": placeholder || "Selecciona una opción",
            ...Object.fromEntries(options.map((o, i) => ["opt-" + i, o])),
          }}
          value={value ? "opt-" + options.indexOf(value) : ""}
          onChange={(v) => change(v ? options[Number(v.slice(4))] : "")}
        />
      );
    const Input = type === "textarea" ? "textarea" : "input";
    return (
      <label className="field" key={id}>
        {label}
        <Input
          name={id}
          value={value}
          onChange={(e) => change(e.target.value)}
          required={required}
          placeholder={placeholder}
          maxLength={type === "email" ? 254 : type === "textarea" ? 4000 : 300}
          {...(type === "textarea"
            ? { rows: 5 }
            : {
                type,
                autoComplete: type === "email" ? "email" : id === "nombre" ? "name" : "off",
              })}
        />
      </label>
    );
  });
}

export default function PublicForm({ form, revision, preview = false }) {
  const [values, set] = useState({}),
    [busy, wait] = useState(false),
    [done, show] = useState(false),
    [error, fail] = useState("");
  const token = useRef(null);
  const close = useCallback(() => show(false), []);
  async function submit(e) {
    e.preventDefault();
    if (busy || preview) return;
    const missing = form.fields.find(
      (f) => f.required && (!values[f.id] || String(values[f.id]).trim() === ""),
    );
    if (missing) {
      fail("Revisa el campo · " + missing.label);
      return;
    }
    const website = new FormData(e.currentTarget).get("politest_website");
    fail("");
    wait(true);
    try {
      token.current ??= crypto.randomUUID();
      await request("forms", { id: token.current, form: form.id, revision, values, website });
      token.current = null;
      set({});
      show(true);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <form onSubmit={submit} className="grid min-w-0 gap-5" aria-busy={busy}>
      <div className="flex items-center gap-3 border-b border-line pb-4">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-tint text-secondary">
          <Icon name="mail" size={24} />
        </span>
        <h2 className="h4 wrap-anywhere">{form.name}</h2>
      </div>
      {form.id === "derechos" && <p className="text-sm text-muted">{form.notice}</p>}
      <label hidden inert>
        Web
        <input type="text" tabIndex={-1} name="politest_website" autoComplete="off" />
      </label>
      <fieldset className="grid min-w-0 gap-5" disabled={busy} inert={busy}>
        <FormFields
          form={form}
          values={values}
          onChange={(k, v) => {
            token.current = null;
            set((prev) => ({ ...prev, [k]: v }));
            fail("");
          }}
        />
      </fieldset>
      <p className="text-xs text-muted">* Campos obligatorios</p>
      {error && (
        <p role="alert" className="text-sm font-bold text-error">
          {error}
        </p>
      )}
      <button type="submit" className="btn btn-primary w-full" disabled={busy || preview}>
        {busy ? "Enviando…" : form.button} <Icon name="arrow" />
      </button>
      <FormSuccess form={form} open={done} close={close} />
    </form>
  );
}

export function FormSuccess({ form, open, close }) {
  return (
    <Modal
      open={open}
      onClose={close}
      className="form-success text-center"
      icon={
        <span
          aria-hidden="true"
          className="success-tick grid size-14 place-items-center justify-self-center rounded-full bg-success/10 text-success"
        >
          <Icon name="circle" size={32} />
        </span>
      }
      title={form.successTitle}
    >
      <p className="text-balance">{form.successText}</p>
      <button type="button" className="btn btn-primary" onClick={close}>
        Cerrar
      </button>
    </Modal>
  );
}
