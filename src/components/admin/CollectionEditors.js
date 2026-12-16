"use client";
import { useState, useCallback } from "react";
import Link from "next/link";
import { orderItems } from "@/lib/admin/definitions";
import SelectField from "@/components/ui/SelectField";
import Icon from "../ui/Icon";
import PublicForm, { FormSuccess } from "../PublicForm";

const makeId = (prefix) => prefix + "-" + crypto.randomUUID();
function Field({ label, value, change, long, type = "text", placeholder = "" }) {
  const Input = long ? "textarea" : "input";
  return (
    <label className="field">
      {label}
      <Input
        value={value}
        {...(long ? { rows: 3 } : { type })}
        placeholder={placeholder}
        onChange={(e) => change(e.target.value)}
      />
    </label>
  );
}
function RowButtons({ en, rows, index, change, canRemove = true }) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      {[-1, 1].map((dir) => {
        const title = dir < 0 ? (en ? "Move up" : "Subir") : en ? "Move down" : "Bajar";
        const position = index + dir;
        return (
          <button
            type="button"
            key={dir}
            title={title}
            aria-label={title + " · " + (index + 1)}
            disabled={position < 0 || position >= rows.length}
            onClick={() => change(orderItems(rows, index, position))}
            className="grid size-11 place-items-center rounded-lg border border-line hover:bg-tint disabled:opacity-35"
          >
            <Icon name="down" size={18} className={dir === -1 ? "rotate-180" : ""} />
          </button>
        );
      })}
      {canRemove && (
        <button
          type="button"
          className="min-h-11 px-2 text-sm font-bold text-error"
          onClick={() => change(rows.filter((_, i) => i !== index))}
        >
          {en ? "Remove" : "Quitar"}
        </button>
      )}
    </div>
  );
}

export function MenuEditor({ value, change, en }) {
  const { items, locations } = value;
  const [id, choose] = useState(locations.header);
  const menu = items.find((m) => m.id === id);
  const isSubmenu = items.some((m) => m.links.some((link) => link.submenu === id));
  const submenus = Object.fromEntries(
    items
      .filter((item) => item.id !== id && !item.links.some((link) => link.submenu))
      .map((item) => [item.id, item.name]),
  );
  const choices = Object.fromEntries(items.map((m) => [m.id, m.name || "—"]));
  function update(patch) {
    change({ ...value, items: items.map((m) => (m.id === id ? { ...m, ...patch } : m)) });
  }
  function links(rows) {
    update({ links: rows });
  }
  function add() {
    const next = { id: makeId("menu"), name: "", links: [{ label: "", link: "/" }] };
    change({ ...value, items: [...items, next] });
    choose(next.id);
  }
  return (
    <div className="grid min-w-0 gap-6">
      <div className="grid min-w-0 gap-4 rounded-xl bg-background p-4">
        <h2 className="h5">{en ? "Menu locations" : "Ubicaciones"}</h2>
        <div className="grid min-w-0 gap-4 md:grid-cols-3">
          {Object.entries({
            header: en ? "Desktop header" : "Cabecera",
            mobile: en ? "Mobile menu" : "Menú móvil",
            footer: en ? "Footer" : "Pie de página",
          }).map(([area, label]) => (
            <SelectField
              key={area}
              label={label}
              choices={choices}
              value={locations[area]}
              onChange={(v) => change({ ...value, locations: { ...locations, [area]: v } })}
            />
          ))}
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <Field
            label={en ? "Mobile back button" : "Botón de volver en móvil"}
            value={value.backLabel ?? ""}
            change={(backLabel) => change({ ...value, backLabel })}
          />
          <Field
            label={en ? "Mobile overview link" : "Enlace a la página principal del submenú"}
            value={value.allLabel ?? ""}
            change={(allLabel) => change({ ...value, allLabel })}
          />
        </div>
      </div>
      <div className="grid min-w-0 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <SelectField
          label={en ? "Menu to edit" : "Menú que quieres editar"}
          choices={choices}
          value={id}
          onChange={choose}
        />
        <button
          className="btn btn-primary-outline"
          type="button"
          disabled={items.length >= 20 || id === "derechos"}
          onClick={add}
        >
          <Icon name="plus" size={18} />
          {en ? "New menu" : "Nuevo menú"}
        </button>
      </div>
      <Field
        label={en ? "Menu name" : "Nombre del menú"}
        value={menu.name}
        change={(name) => update({ name })}
      />
      <p className="text-sm text-muted">
        {en
          ? "Use a page path such as /contacto or a full HTTPS link. Assign a new menu to a location above to display it."
          : "Usa una ruta como /contacto o un enlace HTTPS completo. Asigna el menú a una ubicación para mostrarlo."}
      </p>
      <div className="grid min-w-0 gap-3">
        {menu.links.map((row, i) => {
          const edit = (patch) =>
            links(menu.links.map((l, j) => (i === j ? { ...l, ...patch } : l)));
          return (
            <div
              key={id + i}
              className="grid min-w-0 items-end gap-3 rounded-xl border border-line p-4 sm:grid-cols-2 xl:grid-cols-[1fr_1.3fr_1fr_auto]"
            >
              <Field
                label={(en ? "Label" : "Etiqueta") + " " + (i + 1)}
                value={row.label}
                change={(label) => edit({ label })}
              />
              <Field
                label={en ? "Destination" : "Destino"}
                value={row.link}
                change={(link) => edit({ link })}
              />
              {!isSubmenu && locations.footer !== id && (
                <SelectField
                  label={en ? "Submenu" : "Submenú"}
                  choices={{ "": en ? "No submenu" : "Sin submenú", ...submenus }}
                  value={row.submenu || ""}
                  onChange={(v) => edit({ submenu: v || undefined })}
                />
              )}
              <RowButtons
                rows={menu.links}
                index={i}
                en={en}
                change={links}
                canRemove={menu.links.length > 1}
              />
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap justify-between gap-3">
        <button
          className="btn btn-primary-outline"
          type="button"
          disabled={menu.links.length >= 30}
          onClick={() => links([...menu.links, { label: "", link: "" }])}
        >
          <Icon name="plus" size={17} />
          {en ? "Add link" : "Añadir enlace"}
        </button>
        {!isSubmenu && !Object.values(locations).includes(id) && (
          <button
            type="button"
            className="text-sm font-bold text-error"
            onClick={() => {
              change({ ...value, items: items.filter((m) => m.id !== id) });
              choose(locations.header);
            }}
          >
            {en ? "Remove menu" : "Eliminar menú"}
          </button>
        )}
      </div>
    </div>
  );
}

export function FormsEditor({ value, change, en }) {
  const { items, contact } = value;
  const [id, choose] = useState(contact);
  const [show, toggle] = useState(false);
  const [confirmation, previewConfirmation] = useState(false);
  const close = useCallback(() => previewConfirmation(false), []);
  const form = items.find((f) => f.id === id);
  const options = (rows) => Object.fromEntries(rows.map((f) => [f.id, f.name || "—"]));
  const types = {
    text: en ? "Text" : "Texto",
    email: en ? "Email" : "Correo electrónico",
    textarea: en ? "Text area" : "Área de texto",
    select: en ? "Select menu" : "Desplegable",
    checkbox: en ? "Checkbox" : "Casilla de verificación",
    radio: en ? "Radio buttons" : "Botones de opción",
  };
  function update(patch) {
    change({ ...value, items: items.map((f) => (f.id === id ? { ...f, ...patch } : f)) });
  }
  function fields(rows) {
    update({ fields: rows });
  }
  function add() {
    const next = { ...structuredClone(form), id: makeId("form"), name: "", active: false };
    change({ ...value, items: [...items, next] });
    choose(next.id);
    toggle(false);
  }
  return (
    <div className="grid min-w-0 gap-6">
      <div className="grid min-w-0 gap-3 rounded-xl bg-background p-4">
        <SelectField
          label={en ? "Form on the contact page" : "Formulario de la página de contacto"}
          choices={options(items.filter((f) => f.active && f.id !== "derechos"))}
          value={contact}
          onChange={(v) => {
            change({ ...value, contact: v });
            choose(v);
          }}
        />
        <Link className="text-link w-fit" target="_blank" href="/contacto">
          {en ? "View contact page" : "Ver contacto"}
        </Link>
      </div>
      <div className="grid min-w-0 items-end gap-3 sm:grid-cols-[minmax(0,1fr)_auto]">
        <SelectField
          label={en ? "Form to edit" : "Formulario que quieres editar"}
          choices={options(items)}
          value={id}
          onChange={(v) => {
            choose(v);
            toggle(false);
          }}
        />
        <button
          type="button"
          className="btn btn-primary-outline"
          disabled={items.length >= 20}
          onClick={add}
        >
          <Icon name="plus" size={17} />
          {en ? "New form from copy" : "Duplicar formulario"}
        </button>
      </div>
      <div className="grid min-w-0 gap-4 sm:grid-cols-2">
        <Field
          label={en ? "Form title" : "Título del formulario"}
          value={form.name}
          change={(name) => update({ name })}
        />
        <Field
          type="email"
          label={en ? "Notification email" : "Correo de notificaciones"}
          value={form.recipient}
          change={(recipient) => update({ recipient })}
        />
      </div>
      <p className="text-sm text-muted">
        {en
          ? "This private inbox receives a link to each new submission. Visitors never see the address."
          : "Este correo privado recibe un enlace a cada envío. Los visitantes no ven la dirección."}
      </p>
      {id !== contact && id !== "derechos" && (
        <div className="grid gap-2">
          <label className="flex items-center gap-3 font-bold">
            <input
              type="checkbox"
              checked={form.active}
              onChange={(e) => update({ active: e.target.checked })}
            />
            {en ? "Enable this form" : "Activar este formulario"}
          </label>
          {form.active && (
            <Link className="text-link wrap-anywhere" target="_blank" href={"/formularios/" + id}>
              /formularios/{id}
            </Link>
          )}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="h4">{en ? "Form fields" : "Campos del formulario"}</h2>
        <button
          type="button"
          className="btn btn-primary-outline btn-small"
          aria-pressed={show}
          onClick={() => toggle(!show)}
        >
          {show ? (en ? "Edit fields" : "Editar campos") : en ? "Preview form" : "Vista previa"}
        </button>
      </div>
      {show ? (
        <div className="panel" lang="es">
          <PublicForm key={id} preview form={form} />
        </div>
      ) : (
        <div className="grid min-w-0 gap-3">
          {form.fields.map((field, index) => {
            const patch = (data) =>
              fields(form.fields.map((f) => (f.id === field.id ? { ...f, ...data } : f)));
            const consent = field.type === "consent";
            return (
              <div
                key={id + field.id}
                className="grid min-w-0 gap-4 rounded-xl border border-line p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <strong className="wrap-anywhere">
                    {index + 1} ·{" "}
                    {consent ? (en ? "Privacy consent" : "Consentimiento") : types[field.type]}
                  </strong>
                  <RowButtons
                    en={en}
                    rows={form.fields}
                    index={index}
                    change={fields}
                    canRemove={!consent && id !== "derechos"}
                  />
                </div>
                <div
                  className={"grid min-w-0 gap-3 " + (consent ? "" : "md:grid-cols-[.8fr_1.2fr]")}
                >
                  {!consent && id !== "derechos" && (
                    <SelectField
                      label={en ? "Field type" : "Tipo de campo"}
                      choices={types}
                      value={field.type}
                      onChange={(type) => patch({ type })}
                    />
                  )}
                  <Field
                    long={consent}
                    label={en ? "Field label" : "Etiqueta"}
                    value={field.label}
                    change={(label) => patch({ label })}
                  />
                </div>
                {["text", "email", "textarea", "select"].includes(field.type) && (
                  <Field
                    label={en ? "Placeholder" : "Texto de ejemplo"}
                    value={field.placeholder}
                    change={(placeholder) => patch({ placeholder })}
                  />
                )}
                {["select", "radio"].includes(field.type) && (
                  <Field
                    long
                    label={
                      en
                        ? "Options · at least two, one per line"
                        : "Opciones · al menos dos, una por línea"
                    }
                    value={field.options.join("\n")}
                    change={(s) => patch({ options: s.split("\n") })}
                  />
                )}
                {!consent && id !== "derechos" && (
                  <label className="flex items-center gap-2 text-sm font-bold">
                    <input
                      type="checkbox"
                      checked={field.required}
                      onChange={(e) => patch({ required: e.target.checked })}
                    />
                    {en ? "Required" : "Obligatorio"}
                  </label>
                )}
              </div>
            );
          })}
          <button
            type="button"
            className="btn btn-primary-outline justify-self-start"
            disabled={form.fields.length >= 30 || id === "derechos"}
            onClick={() => {
              const next = [...form.fields];
              next.splice(
                next.findIndex((f) => f.type === "consent"),
                0,
                {
                  id: makeId("field"),
                  type: "text",
                  required: false,
                  label: "",
                  placeholder: "",
                  options: [],
                },
              );
              fields(next);
            }}
          >
            <Icon name="plus" size={17} />
            {en ? "Add field" : "Añadir campo"}
          </button>
        </div>
      )}
      <Field
        long
        label={en ? "Privacy information" : "Información de privacidad"}
        value={form.notice}
        change={(notice) => update({ notice })}
      />
      <Field
        label={en ? "Submit button" : "Botón de envío"}
        value={form.button}
        change={(button) => update({ button })}
      />
      <Field
        label={en ? "Success popup title" : "Título de confirmación"}
        value={form.successTitle}
        change={(successTitle) => update({ successTitle })}
      />
      <Field
        long
        label={en ? "Success message" : "Mensaje de confirmación"}
        value={form.successText}
        change={(successText) => update({ successText })}
      />
      <button
        type="button"
        className="btn btn-primary-outline justify-self-start"
        onClick={() => previewConfirmation(true)}
      >
        {en ? "Preview success popup" : "Vista previa de confirmación"}
      </button>
      <div lang="es">
        <FormSuccess form={form} open={confirmation} close={close} />
      </div>
    </div>
  );
}
