"use client";
import { createContext, useContext } from "react";

export const InterfaceLanguage = createContext({ lang: "es", t: (label) => label });
export function useLanguage() {
  return useContext(InterfaceLanguage);
}
