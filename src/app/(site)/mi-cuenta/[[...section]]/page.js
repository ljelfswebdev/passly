import { accountMailReady } from "@/lib/mail";
import { notFound, redirect } from "next/navigation";
import Link from "@/components/SiteLink";
import { session, studyHistory, publicCatalogue } from "@/lib/auth";
import { Dashboard, History, Errors } from "@/components/account/Dashboard";
import Campus from "@/components/account/Campus";
import Billing from "@/components/account/Billing";
import { Form, Profile } from "@/components/account/Forms";
import { Catalog } from "@/components/learning/Catalogue";
import { Tag, Section } from "@/components/ui/Shared";
import Icon from "@/components/ui/Icon";
import { getAdminPath } from "@/lib/admin-path";
import MyClasses from "@/components/classroom/MyClasses";
import Memberships from "@/components/account/Memberships";
import {
  teacherAccount,
  hasPlus,
  membership,
  planName,
  hasSubscription,
  tierOverride,
} from "@/lib/billing/access";
import { personalMenu, sectionLink } from "@/lib/learning/constants";
export const metadata = { title: "Mi cuenta", robots: { index: false, follow: false } };
const icons = ["home", "bars", "pencil", "paper", "repeat", "bookmark", "card", "user"];
export default async function Page({ params, searchParams }) {
  const { section = [] } = await params;
  const key = section[0] || "";
  if (section.length > 1 || (key !== "clases" && !Object.hasOwn(personalMenu, key))) notFound();
  const [{ user }, query, history, data] = await Promise.all([
    session(),
    searchParams,
    ["perfil", "suscripcion"].includes(key) ? [] : studyHistory(),
    publicCatalogue(),
  ]);
  if (!user) redirect("/login?next=" + sectionLink(key));
  const c = data.settings.classroom;
  const skills = data.settings.listings.mocks;
  if (key === "clases" && !c) notFound();
  const accountPage = key === "clases" ? c.myClasses : personalMenu[key];
  const teacher = teacherAccount(user);
  const active = membership(user);
  const changing = hasSubscription(user);
  const juniors = data.settings.juniors;
  const choosePlan =
    juniors &&
    tierOverride(user) === "auto" &&
    !user.billing?.pending &&
    (!changing
      ? active === "free"
      : active !== "free" &&
        user.billing.status === "active" &&
        !user.billing.ending &&
        !user.billing.nextPlan);
  const props = { history, data, user, params: query };
  const { name, email, zone, route, preference, examDate, goal } = user;
  const nav = (
    <nav aria-label="Mi cuenta" className="campus-nav">
      {Object.entries(personalMenu).map(([id, label], i) => (
        <Link key={id} href={sectionLink(id)} aria-current={id === key ? "page" : undefined}>
          <Icon name={icons[i]} size={17} />
          {label}
        </Link>
      ))}
      {c && (
        <Link
          href={teacher ? "/profesores" : "/mi-cuenta/clases"}
          aria-current={key === "clases" ? "page" : undefined}
        >
          <Icon name="cap" size={17} />
          {c.myClasses}
        </Link>
      )}
      {user.role !== "student" && (
        <Link href={"/" + getAdminPath()}>
          <Icon name="target" size={17} />
          Administración
        </Link>
      )}
    </nav>
  );
  return (
    <Section spacing="small" layout="grid grid-cols-1 items-start gap-5">
      <div className="panel hidden p-2 lg:block">{nav}</div>
      <details key={key} className="panel px-3 py-1.5 lg:hidden">
        <summary className="flex min-h-11 items-center gap-2 text-sm font-bold">
          <span className="grid size-8 place-content-center rounded-full bg-navy text-white">
            {name.slice(0, 1).toUpperCase()}
          </span>
          <span className="grow">Mi cuenta · {accountPage}</span>
          <Tag tone={hasPlus(user) ? "gold" : "blue"}>{planName(active) || "Gratis"}</Tag>
          <Icon name="down" size={18} />
        </summary>
        {nav}
      </details>
      <div
        className={
          key
            ? "mx-auto grid w-full max-w-[1040px] min-w-0 grid-cols-1 gap-6"
            : "grid min-w-0 grid-cols-1 gap-5"
        }
      >
        {key ? <h1 className="h2">{accountPage}</h1> : <Campus {...props} />}
        {key === "progreso" && <Dashboard {...props} details />}
        {["ejercicios", "simulacros"].includes(key) && <History {...props} section={key} />}
        {key === "errores" && <Errors {...props} />}
        {key === "guardados" && <Catalog data={data} user={user} history={history} bookmarks />}
        {key === "clases" && <MyClasses user={user} copy={c} />}
        {key === "suscripcion" && choosePlan && (
          <Memberships
            active={active}
            changing={changing}
            currentTerm={changing ? user.billing.agreement?.term : undefined}
            initial={
              ["juniors", "plus", "teacher"].includes(query.plan)
                ? query.plan
                : changing
                  ? active
                  : teacher
                    ? "teacher"
                    : "plus"
            }
            enabled={data.salesOpen}
            verified={!!user.verifiedAt}
            price={data.price}
            pricing={data.settings.pricing}
            copy={juniors}
            classroom={c}
            eligibility={data.settings.account.register.teacherEligibility}
          />
        )}
        {key === "suscripcion" && (
          <Billing
            user={user}
            copy={juniors}
            pricing={
              teacher
                ? { ...data.settings.pricing, plusTitle: c.teacherPlan }
                : data.settings.pricing
            }
            salesOpen={data.salesOpen}
            price={data.price}
          />
        )}
        {key === "perfil" && (
          <Profile
            deletionWarning={c?.deletionWarning}
            profile={{
              name,
              email,
              zone,
              route,
              preference,
              examDate,
              goal,
              verified: !!user.verifiedAt,
              budgetLabel: data.settings.studio?.time,
              studyMinutes: user.studyMinutes || 15,
              studySkill: user.studySkill || "",
              skillLabel: skills.skillLabel,
              skills: data.settings.studio && {
                "": skills.skillAll,
                listening: skills.skillListening,
                reading: skills.skillReading,
                writing: skills.skillWriting,
                speaking: skills.skillSpeaking,
                "use-of-english": skills.skillUse,
                vocabulary: data.settings.studio.vocabulary,
              },
            }}
            profiles={data.profiles}
            mailReady={accountMailReady(user.email)}
          />
        )}
        <div className="mt-2 justify-self-end">
          <Form path="auth/logout" label="Cerrar sesión" variant="outline" />
        </div>
      </div>
    </Section>
  );
}
