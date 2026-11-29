import { respond } from "../respond";
import { getRanking } from "@/services/rankings";

export const dynamic = "force-dynamic";

export const GET = () => respond(getRanking);
