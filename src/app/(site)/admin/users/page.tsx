import { asc } from "drizzle-orm";
import { getTranslations } from "next-intl/server";
import { guarded, requestContext } from "@/app/serviceContext";
import { players } from "@/db/schema";
import { listUsers } from "@/services/admin";
import { AddUser, UserRow } from "./UserForms";

export async function generateMetadata() {
  return { title: (await getTranslations("admin"))("usersTitle") };
}

export default async function UsersPage() {
  const t = await getTranslations("admin");
  const { users, options } = await guarded(async () => {
    const context = await requestContext();
    const users = await listUsers(context);
    const all = await context.db.select().from(players).orderBy(asc(players.lastName), asc(players.firstName));
    return { users, options: all.map((p) => ({ id: p.id, label: `${p.firstName} ${p.lastName}` })) };
  });

  return (
    <main className="flex flex-col gap-6">
      <h1 className="text-3xl font-bold">{t("usersTitle")}</h1>
      <section>
        <h2 className="mb-2 text-xl font-semibold">{t("makeAccount")}</h2>
        <AddUser players={options} />
      </section>
      <section>
        <h2 className="mb-1 text-xl font-semibold">{t("accounts")}</h2>
        <div className="divide-y divide-current/10">
          {users.map((u) => <UserRow key={u.id} user={u} players={options} />)}
        </div>
      </section>
    </main>
  );
}
