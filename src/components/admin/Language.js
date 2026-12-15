"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { adminText, languageCookie } from "@/lib/admin/messages";
import { InterfaceLanguage, useLanguage } from "../ui/Language";
import SelectField from "@/components/ui/SelectField";

export function AdminLanguage({ lang, children }) {
  return (
    <InterfaceLanguage.Provider value={{ lang, t: adminText(lang) }}>
      <div className="admin-interface" lang={lang}>
        {children}
      </div>
    </InterfaceLanguage.Provider>
  );
}

export function LanguagePicker() {
  const { lang } = useLanguage();
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <div className="admin-language" aria-busy={pending}>
      <SelectField
        label={lang === "en" ? "Admin language" : "Idioma del panel"}
        value={lang}
        choices={{ en: "English", es: "Español" }}
        disabled={pending}
        onChange={(value) => {
          if (value === lang) return;
          document.cookie =
            languageCookie + "=" + value + "; Max-Age=31536000; Path=/; SameSite=Lax";
          start(() => router.refresh());
        }}
      />
    </div>
  );
}
