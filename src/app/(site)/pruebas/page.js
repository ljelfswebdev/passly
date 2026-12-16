import { notFound, redirect } from "next/navigation";
import { siteFields } from "@/lib/admin/site";
import { safeNext } from "@/lib/learning/constants";
import { trialAllowed } from "@/lib/trial";
import { Form } from "@/components/account/Forms";
import { Section } from "@/components/ui/Shared";
import Link from "@/components/SiteLink";

export const metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function Trial({ searchParams }) {
  const path = safeNext((await searchParams).next, "/");
  const next = path.startsWith("/pruebas") || path.startsWith("/api/") ? "/" : path;
  if (await trialAllowed()) redirect(next);
  const { account } = await siteFields();
  const copy = account.register;
  if (!copy.trialTitle) notFound();
  return (
    <Section layout="mx-auto max-w-lg">
      <div className="panel grid gap-5">
        <h1 className="h3">{copy.trialTitle}</h1>
        <p className="text-muted">{copy.trialIntro}</p>
        <Form path="trial" label={copy.trialSubmit} data={{ next }}>
          <label className="field">
            {copy.trialCode}
            <input name="code" type="password" autoComplete="off" required maxLength={64} />
          </label>
          <label className="flex items-start gap-3">
            <input
              type="checkbox"
              name="adult"
              value="yes"
              required
              className="mt-1 size-5 shrink-0"
            />
            <span>{copy.trialAdult}</span>
          </label>
        </Form>
        <Link className="text-link" href="/privacidad">
          {copy.privacyLink}
        </Link>
      </div>
    </Section>
  );
}
