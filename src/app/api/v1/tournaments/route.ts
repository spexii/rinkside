import { respond } from "../respond";
import { listTournaments } from "@/services/tournaments";

export const dynamic = "force-dynamic";

export const GET = () => respond(listTournaments);
