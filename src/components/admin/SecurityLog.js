import { store } from "@/lib/db";
import { can } from "@/lib/admin/definitions";

export default async function SecurityLog({ user, lang }) {
  if (!can(user, "settings")) return null;
  const rows = await store().list("securityEvents", {}, "created", 50);
  const english = lang === "en";
  const labels = english
    ? ["Time (UTC)", "Event", "Account ID", "Target ID", "HTTP status"]
    : ["Hora (UTC)", "Evento", "ID de cuenta", "ID de destino", "Estado HTTP"];
  return (
    <details className="panel min-w-0">
      <summary className="cursor-pointer font-semibold">
        {english ? "Security log · Last 50 events" : "Registro de seguridad · Últimos 50 eventos"}
      </summary>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full text-left text-sm whitespace-nowrap">
          <thead>
            <tr>
              {labels.map((label) => (
                <th key={label} scope="col" className="p-2">
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row._id} className="border-t border-line">
                <td className="p-2">
                  {new Date(row.created).toISOString().slice(0, 19).replace("T", " ")}
                </td>
                <td className="p-2">{row.event}</td>
                <td className="p-2">{row.actor?.slice(0, 8) || "—"}</td>
                <td className="p-2">{row.target?.slice(0, 8) || "—"}</td>
                <td className={row.status >= 400 ? "p-2 text-error" : "p-2"}>{row.status}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
