import { respond } from "../respond";
import { listTeams } from "@/services/stats";

export const dynamic = "force-dynamic";

export const GET = () => respond(listTeams);
