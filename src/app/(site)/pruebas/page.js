import { redirect } from "next/navigation";
import { safeNext } from "@/lib/learning/constants";

// Preserve destinations from previously shared links.
export default async function LegacyLink({ searchParams }) {
  const path = safeNext((await searchParams).next, "/");
  redirect(path.startsWith("/pruebas") || path.startsWith("/api/") ? "/" : path);
}
