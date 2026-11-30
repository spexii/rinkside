"use server";

import { revalidatePath } from "next/cache";
import { getTranslations } from "next-intl/server";
import { attempt, field, type FormState } from "@/app/formState";
import { isLocale } from "@/i18n/locales";
import { requestContext } from "@/app/serviceContext";
import { getAuth } from "@/auth/server";
import { isRole } from "@/policy/roles";
import { createAccount, saveRankingPoints, saveSiteSettings, setUserPassword, updateUserAccount } from "@/services/admin";
import { InvalidInput } from "@/services/errors";

/** A list of numbers written with commas or spaces, such as "1, 0.75, 0.5". */
function list(text: string, what: string): number[] {
  const parts = text.split(/[\s,;]+/).filter(Boolean);
  const numbers = parts.map(Number);
  if (numbers.some((n) => !Number.isFinite(n))) throw new InvalidInput("listNumbers", { what });
  return numbers;
}

const playerOf = (form: FormData): number | null => {
  const v = field(form, "playerId").trim();
  return v === "" ? null : Number(v);
};

export async function addUser(_state: FormState, form: FormData): Promise<FormState> {
  const role = field(form, "role");
  const state = await attempt(async () => {
    if (!isRole(role)) throw new InvalidInput("unknownRole");
    await createAccount(await requestContext(), getAuth(), {
      name: field(form, "name"),
      email: field(form, "email"),
      username: field(form, "username"),
      password: field(form, "password"),
      role,
      playerId: playerOf(form),
    });
  });
  if (!state.error) revalidatePath("/admin/users");
  return state.error ? state : { message: (await getTranslations("admin"))("accountMade") };
}

/** The intent is "save" (role, player and ban) or "password". */
export async function changeUser(_state: FormState, form: FormData): Promise<FormState> {
  const id = field(form, "userId");
  const intent = field(form, "intent");
  let message = "";
  const state = await attempt(async () => {
    const context = await requestContext();
    if (intent === "password") {
      await setUserPassword(context, getAuth(), id, field(form, "password"));
      message = (await getTranslations("admin"))("passwordChanged");
    } else {
      const role = field(form, "role");
      if (!isRole(role)) throw new InvalidInput("unknownRole");
      await updateUserAccount(context, id, {
        role,
        playerId: playerOf(form),
        banned: form.get("banned") === "on",
        banReason: field(form, "banReason"),
      });
      message = (await getTranslations("common"))("saved");
    }
  });
  revalidatePath("/admin/users");
  return state.error ? state : { message };
}

export async function saveSettings(_state: FormState, form: FormData): Promise<FormState> {
  const readAccess = field(form, "readAccess");
  const language = field(form, "language");
  const e = await getTranslations("errors");
  const state = await attempt(async () => {
    const context = await requestContext();
    if (readAccess !== "members" && readAccess !== "public") throw new InvalidInput("unknownReadAccess");
    if (!isLocale(language)) throw new InvalidInput("unknownLanguage");
    await saveSiteSettings(context, {
      siteName: field(form, "siteName"),
      language,
      readAccess,
      rankingWeights: list(field(form, "rankingWeights"), e("whatRankingWeights")),
      compensationPoints: Number(field(form, "compensationPoints")),
      lotteryWeights: list(field(form, "lotteryWeights"), e("whatLotteryWeights")),
      aboutText: { en: field(form, "aboutEn"), fi: field(form, "aboutFi") },
    });
    await saveRankingPoints(context, list(field(form, "rankingPoints"), e("whatRankingPoints")));
  });
  revalidatePath("/", "layout");
  return state.error ? state : { message: (await getTranslations("common"))("saved") };
}
