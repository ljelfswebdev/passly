import { trialSettings, trialAllowed } from "@/lib/trial";
import { Form } from "@/components/account/Forms";
import CookiePreferences from "@/components/CookiePreferences";
import { publicMenus } from "@/lib/admin/structure";
import { siteFields } from "@/lib/admin/site";
import { TimerProvider } from "@/components/account/StudyTimer";
import Header from "@/components/Header";
import Link, { NavigationProvider } from "@/components/SiteLink";
import { Brand } from "@/components/ui/Shared";
import { teacherAccount } from "@/lib/billing/access";
import { session } from "@/lib/auth";
export default async function Site({ children }) {
  const [{ user }, { general, menus, cookieBanner, classroom, account }, trial] = await Promise.all(
    [session(), siteFields(), trialSettings()],
  );
  const { header, mobile, footer } = publicMenus(general, menus);
  return (
    <TimerProvider>
      <NavigationProvider>
        <div className="site-frame flex flex-col">
          <Header
            descriptor={general.descriptor}
            signedIn={!!user}
            teacherLabel={teacherAccount(user) ? classroom?.myClasses : null}
            nav={header}
            mobileLinks={mobile}
          />
          {trial.limited && account.register.trialTitle && (
            <div className="border-b border-line bg-tint text-sm font-bold">
              <div className="container flex flex-wrap items-center justify-between gap-3 py-2">
                {(await trialAllowed()) ? (
                  <>
                    <span>{account.register.trialTitle}</span>
                    <Form path="auth/logout" label={classroom.leave} variant="outline" />
                  </>
                ) : (
                  <Link className="text-link" href="/pruebas">
                    {account.register.trialTitle}
                  </Link>
                )}
                <Link className="text-link" href="/privacidad">
                  {account.register.privacyLink}
                </Link>
              </div>
            </div>
          )}
          <main id="contenido" className="grow">
            {children}
          </main>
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
