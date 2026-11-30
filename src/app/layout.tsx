import type { Metadata } from "next";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import "./globals.css";

// The language comes from the settings in the database, so nothing is made at build time
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Rinkside",
  description: "Self-hostable hockey tournament manager",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang={await getLocale()} className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <NextIntlClientProvider>{children}</NextIntlClientProvider>
      </body>
    </html>
  );
}
