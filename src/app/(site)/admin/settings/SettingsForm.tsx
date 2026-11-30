"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { LOCALES, NAMES } from "@/i18n/locales";
import type { FormState } from "@/app/formState";
import { MAX_ABOUT_LENGTH } from "@/settings/limits";
import { saveSettings } from "../actions";

const input = "rounded border border-current/30 bg-transparent p-2 text-base";
const label = "flex flex-col gap-1 text-sm";

export interface SettingsValues {
  siteName: string;
  language: string;
  readAccess: string;
  rankingWeights: string;
  compensationPoints: number;
  lotteryWeights: string;
  rankingPoints: string;
  aboutEn: string;
  aboutFi: string;
}

export function SettingsForm({ values }: { values: SettingsValues }) {
  const t = useTranslations("admin");
  const [state, action, pending] = useActionState<FormState, FormData>(saveSettings, {});
  return (
    <form action={action} className="flex max-w-xl flex-col gap-4">
      <label className={label}>{t("siteName")}<input name="siteName" defaultValue={values.siteName} required maxLength={100} className={input} /></label>
      <label className={label}>{t("language")}
        <select name="language" defaultValue={values.language} className={input}>
          {LOCALES.map((l) => <option key={l} value={l}>{NAMES[l]}</option>)}
        </select>
      </label>
      <label className={label}>
        {t("readAccess")}
        <select name="readAccess" defaultValue={values.readAccess} className={input}>
          <option value="members">{t("readMembers")}</option>
          <option value="public">{t("readPublic")}</option>
        </select>
      </label>
      <h2 className="mt-2 font-semibold">{t("rankingHeading")}</h2>
      <label className={label}>{t("rankingWeights")}<input name="rankingWeights" defaultValue={values.rankingWeights} className={input} /></label>
      <label className={label}>{t("compensation")}<input name="compensationPoints" type="number" min={0} defaultValue={values.compensationPoints} className={input} /></label>
      <label className={label}>{t("rankingPoints")}<textarea name="rankingPoints" defaultValue={values.rankingPoints} rows={3} className={input} /></label>
      <h2 className="mt-2 font-semibold">{t("lotteryHeading")}</h2>
      <label className={label}>{t("lotteryWeights")}<textarea name="lotteryWeights" defaultValue={values.lotteryWeights} rows={2} className={input} /></label>
      <h2 className="mt-2 font-semibold">{t("aboutHeading")}</h2>
      <p className="text-sm opacity-70">{t("aboutHelp")}</p>
      <label className={label}>{t("aboutEn")}<textarea name="aboutEn" defaultValue={values.aboutEn} rows={6} maxLength={MAX_ABOUT_LENGTH} className={input} /></label>
      <label className={label}>{t("aboutFi")}<textarea name="aboutFi" defaultValue={values.aboutFi} rows={6} maxLength={MAX_ABOUT_LENGTH} className={input} /></label>
      {state.message && <p role="status" className="text-sm">{state.message}</p>}
      {state.error && <p role="alert" className="text-sm text-red-600">{state.error}</p>}
      <button disabled={pending} className="rounded bg-foreground p-2 text-background disabled:opacity-60">{useTranslations("common")("save")}</button>
    </form>
  );
}
