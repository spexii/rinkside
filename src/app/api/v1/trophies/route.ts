import { respond } from "../respond";
import { getTrophies } from "@/services/stats";

export const dynamic = "force-dynamic";

export const GET = () => respond(getTrophies);
