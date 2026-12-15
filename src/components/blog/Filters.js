"use client";

import SearchForm from "next/form";
import { useState } from "react";
import { categories, certificates } from "@/lib/blog/shared";
import SelectField from "@/components/ui/SelectField";
import Icon from "@/components/ui/Icon";

export default function Filters({ q, tema, examen, orden }) {
  const [expanded, toggle] = useState(false);
  const count = [tema, examen, orden !== "recientes"].filter(Boolean).length;
  return (
    <SearchForm action="/blog" className="blog-filters panel" role="search">
      <label className="field">
        Buscar artículos
        <input
          type="search"
          name="q"
          defaultValue={q}
          maxLength={100}
          placeholder="Ej. present perfect, speaking…"
          className="leading-6"
        />
      </label>
      <button
        className="blog-filters__toggle"
        aria-expanded={expanded}
        type="button"
        aria-controls="filtros-blog"
        onClick={() => toggle(!expanded)}
      >
        Filtros{count ? " (" + count + ")" : ""}
        <Icon name="down" size={18} />
      </button>
      <div id="filtros-blog" className="blog-filters__fields">
        <SelectField
          name="tema"
          label="Categoría"
          choices={{ "": "Todas", ...categories }}
          defaultValue={tema}
        />
        <SelectField
          name="examen"
          label="Certificado"
          choices={{ "": "Todos", ...certificates }}
          defaultValue={examen}
        />
        <SelectField
          name="orden"
          label="Orden"
          choices={{ recientes: "Más recientes", antiguos: "Más antiguos" }}
          defaultValue={orden}
        />
      </div>
      <button type="submit" className="btn btn-primary">
        <Icon name="search" size={18} />
        Buscar
      </button>
    </SearchForm>
  );
}
