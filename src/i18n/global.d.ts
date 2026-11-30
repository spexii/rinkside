import type messages from "../../messages/en.json";

// The keys of the messages are checked by the compiler: `t("nope")` does not build.
declare module "next-intl" {
  interface AppConfig {
    Messages: typeof messages;
  }
}
