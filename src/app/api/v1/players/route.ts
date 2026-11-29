import { respond } from "../respond";
import { listPlayers } from "@/services/players";

export const dynamic = "force-dynamic";

export const GET = () => respond(listPlayers);
