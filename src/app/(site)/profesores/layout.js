import { session } from "@/lib/auth";
import { siteFields } from "@/lib/admin/site";
import { isTeacher } from "@/lib/billing/access";
import { dictionary } from "@/lib/classroom/language";
import TeacherLanguage from "@/components/classroom/TeacherLanguage";

export default async function TeacherLayout({ children }) {
  const { user } = await session();
  if (!isTeacher(user)) return children;
  const { teacherEnglish: copy, classroom } = await siteFields();
  if (!copy) return children;
  const lang = user.teacherLanguage === "en" ? "en" : "es";
  return (
    <TeacherLanguage
      lang={lang}
      label={lang === "en" ? copy.language : copy.languageEs}
      accountBack={lang === "en" ? copy.accountBack : classroom?.accountBack}
      messages={dictionary(copy.messages)}
      retryError={copy.retryError}
    >
      {children}
    </TeacherLanguage>
  );
}
