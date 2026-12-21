import { pageMeta, snippet } from "@/lib/search";
import { session, testRegistrationOpen } from "@/lib/auth";
import { mailReady, testMailRecipient } from "@/lib/mail";
import { notFound } from "next/navigation";
import Link from "@/components/SiteLink";
import { Access } from "@/components/account/Forms";
import { Section, Action, Label } from "@/components/ui/Shared";
import { siteFields } from "@/lib/admin/site";
import { safeNext } from "@/lib/learning/constants";
import FaqItem from "@/components/ui/FaqItem";
const auth = {
  login: "login",
  registro: "register",
  recuperar: "forgot",
  restablecer: "reset",
  verificar: "verify",
};
const infoPages = ["privacidad", "cookies", "condiciones", "aviso-legal", "ayuda"];
const titleFor = (page, f) =>
  page === "preguntas-frecuentes"
    ? f.homepage.faqTitle
    : infoPages.includes(page)
      ? f[page].title
      : Object.hasOwn(auth, page)
        ? f.account[auth[page]].title
        : null;
export async function generateMetadata({ params }) {
  const { page } = await params;
  const settings = await siteFields();
  const title = titleFor(page, settings) || "Passly";
  if (infoPages.includes(page) || page === "preguntas-frecuentes") {
    const description =
      page === "preguntas-frecuentes"
        ? settings.faq
            .slice(0, 3)
            .map((row) => row[0])
            .join(" ")
        : snippet(title, settings[page].sections[0][1]);
    return pageMeta("/" + page, title, description, {
      index: page === "preguntas-frecuentes" || page === "ayuda",
    });
  }
  return {
    title,
    robots: { index: !Object.hasOwn(auth, page) },
    referrer: Object.hasOwn(auth, page) ? "no-referrer" : undefined,
    alternates: { canonical: "/" + page },
  };
}
export default async function Page({ params, searchParams }) {
  const [{ page }, query] = await Promise.all([params, searchParams]);
  const settings = await siteFields();
  if (!(infoPages.includes(page) || page === "preguntas-frecuentes" || Object.hasOwn(auth, page)))
    notFound();
  if (Object.hasOwn(auth, page)) {
    const next = safeNext(query.next);
    const c = settings.classroom;
    const testingMail = !!testMailRecipient();
    const copy = { ...settings.account[auth[page]] };
    const { testMailNotice, testAccessNotice } = settings.account.register;
    const notice = testRegistrationOpen() ? testAccessNotice : testMailNotice;
    if (page === "registro") {
      delete copy.testMailNotice;
      delete copy.testAccessNotice;
    }
    if (page === "registro" || page === "login") {
      const { user, owner } = await session();
      if (!user && owner) copy.transfer = settings.account.register.transfer;
      else delete copy.transfer;
    }
    if (c && page === "registro" && next === "/profesores") {
      copy.title = c.teacherRegister;
      copy.intro = c.teacherBenefits;
    }
    if (c && page === "registro" && /^\/clase\/\d{8}$/.test(next)) {
      copy.title = c.classroomRegister;
      copy.intro = c.joinNote;
      copy.nameLabel = c.enterName;
    }
    return (
      <Section layout="grid place-items-center">
        <Access
          action={auth[page]}
          copy={copy}
          next={safeNext(query.next)}
          token={query.token}
          instagram={
            page === "registro" && typeof query.ig === "string" ? query.ig.slice(0, 36) : undefined
          }
          resetDone={query.restablecida === "1"}
          mailReady={mailReady() || testingMail}
          mailNotice={
            testingMail && (page === "registro" || page === "recuperar") ? notice : undefined
          }
        />
      </Section>
    );
  }
  const email = process.env.SUPPORT_EMAIL;
  const rights = settings.forms?.items.find((form) => form.active && form.id === "derechos");
  return (
    <Section layout="mx-auto grid max-w-[820px] gap-6">
      <Label>Passly</Label>
      <h1>{titleFor(page, settings)}</h1>
      {page === "privacidad" && rights && (
        <Action href="/formularios/derechos">{rights.name}</Action>
      )}
      <div className="panel grid gap-6">
        {page === "preguntas-frecuentes" ? (
          <div>
            {settings.faq.map(([q, a]) => (
              <FaqItem key={q} question={q}>
                {a}
              </FaqItem>
            ))}
          </div>
        ) : (
          settings[page].sections.map(([t, p]) => (
            <div className="grid gap-2" key={t}>
              <h2 className="h4">{t}</h2>
              <p className="text-block text-muted">{p}</p>
            </div>
          ))
        )}
        {settings.contact && <Action href="/contacto">{settings.contact.label}</Action>}
        {email && (
          <a className="text-link" href={"mailto:" + email}>
            {email}
          </a>
        )}
        {!["preguntas-frecuentes", "ayuda"].includes(page) && (
          <p className="body-small text-muted">{settings.general.notice}</p>
        )}
        {page === "ayuda" ? (
          <Link className="text-link" href="/preguntas-frecuentes">
            Ver preguntas frecuentes
          </Link>
        ) : (
          <Link className="text-link" href="/ayuda">
            Ir a ayuda
          </Link>
        )}
      </div>
      <div>
        <Action href="/">Volver al inicio</Action>
      </div>
    </Section>
  );
}
