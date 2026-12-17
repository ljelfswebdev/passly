import CookiePreferences from "@/components/CookiePreferences";
import { publicMenus } from "@/lib/admin/structure";
import { siteFields } from "@/lib/admin/site";
import { TimerProvider, StudyDock } from "@/components/account/StudyTimer";
import Header from "@/components/Header";
import Link, { NavigationProvider } from "@/components/SiteLink";
import { Brand } from "@/components/ui/Shared";
import { teacherAccount } from "@/lib/billing/access";
import { session } from "@/lib/auth";
export default async function Site({ children }) {
  const [{ user }, { general, menus, cookieBanner, classroom, teacherEnglish }] = await Promise.all(
    [session(), siteFields()],
  );
  const classesLabel =
    user?.teacherLanguage === "en" && teacherEnglish
      ? teacherEnglish.dashboard
      : classroom?.myClasses;
  const { header, mobile, footer } = publicMenus(general, menus);
  return (
    <TimerProvider>
      <NavigationProvider>
        <div className="site-frame flex flex-col">
          <Header
            descriptor={general.descriptor}
            signedIn={!!user}
            teacherLabel={teacherAccount(user) ? classesLabel : null}
            nav={header}
            mobileLinks={mobile}
            backLabel={menus?.backLabel}
            allLabel={menus?.allLabel}
          />
          <main id="contenido" className="grow">
            {children}
          </main>
          <StudyDock />
          <footer className="bg-night py-12 text-white">
            <div className="container">
              <div className="grid gap-8">
                <div className="flex flex-wrap items-center justify-between gap-7">
                  <Brand light descriptor={general.descriptor} />
                  <nav
                    aria-label="Pie de página"
                    className="flex flex-wrap gap-x-7 gap-y-4 text-sm font-semibold"
                  >
                    {classroom && (
                      <>
                        <Link href="/clase" className="hover:underline">
                          {classroom.studentCta}
                        </Link>
                        <Link href="/profesores" className="hover:underline">
                          {teacherAccount(user) ? classroom.dashboard : classroom.teacherCta}
                        </Link>
                      </>
                    )}
                    {footer.map(({ link, label }, i) => (
                      <Link key={link + i} href={link} className="hover:underline">
                        {label}
                      </Link>
                    ))}
                  </nav>
                </div>
                <div className="flex flex-wrap justify-between gap-4 border-t border-white/20 pt-7 text-sm text-cloud">
                  <p>{general.footer}</p>
                  {cookieBanner && <CookiePreferences copy={cookieBanner} />}
                </div>
              </div>
            </div>
          </footer>
        </div>
      </NavigationProvider>
    </TimerProvider>
  );
}

export const dynamic = "force-dynamic";
