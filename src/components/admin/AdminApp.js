"use client";
import { useLanguage } from "../ui/Language";
function Loading() {
  const { t } = useLanguage();
  return <p role="status">{t("Cargando editor…")}</p>;
}
import dynamic from "next/dynamic";
const Editor = dynamic(() => import("./Editor"), {
  loading: Loading,
});
export default function AdminApp(props) {
  return <Editor {...props} />;
}
