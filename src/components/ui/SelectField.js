"use client";

import { useLanguage } from "./Language";
import { useId } from "react";
import ReactSelect from "react-select";

/**
 * @param {{label:string,choices:Record<string,string>,name?:string,
 * value?:string,defaultValue?:string,disabled?:boolean,
 * onChange?:(value:string)=>void}} props
 */
export default function SelectField({
  label,
  choices,
  name,
  value,
  defaultValue,
  disabled = false,
  onChange,
}) {
  const en = useLanguage().lang === "en";
  const id = "politest-" + useId().replace(/[^a-z0-9_-]/gi, "");
  const options = Object.entries(choices).map(([value, label]) => ({ value, label }));
  const selected =
    options.find((item) => item.value === String(value ?? defaultValue ?? "")) ??
    options[0] ??
    null;
  const controlled = value !== undefined;
  return (
    <div className="field select-field">
      <label htmlFor={id}>{label}</label>
      <ReactSelect
        key={controlled ? "controlled" : String(defaultValue ?? "")}
        inputId={id}
        instanceId={id}
        name={name}
        className="politest-select"
        classNamePrefix="politest-select"
        unstyled
        options={options}
        isDisabled={disabled}
        isSearchable={options.length > 8}
        isClearable={false}
        menuPlacement="auto"
        maxMenuHeight={288}
        placeholder={en ? "Choose an option" : "Elige una opción"}
        noOptionsMessage={() => (en ? "No results" : "Sin resultados")}
        screenReaderStatus={
          en
            ? undefined
            : ({ count }) =>
                count === 1 ? "Una opción disponible." : `${count} opciones disponibles.`
        }
        ariaLiveMessages={
          en
            ? undefined
            : {
                guidance: ({ context }) =>
                  context === "menu"
                    ? "Usa las flechas para recorrer las opciones y pulsa Intro para elegir."
                    : "Pulsa la flecha hacia abajo para mostrar las opciones.",
                onChange: ({ label }) => (label ? `Has elegido ${label}.` : ""),
                onFocus: ({ label, isSelected }) =>
                  label ? `${label}${isSelected ? ", seleccionado" : ""}.` : "",
                onFilter: ({ inputValue, resultsMessage }) =>
                  inputValue ? `${resultsMessage} Búsqueda de ${inputValue}.` : resultsMessage,
              }
        }
        value={controlled ? selected : undefined}
        defaultValue={controlled ? undefined : selected}
        onChange={(item) => {
          if (item) onChange?.(item.value);
        }}
      />
    </div>
  );
}
