import { respondById } from "../../../respond";
import { listGames } from "@/services/games";

export const dynamic = "force-dynamic";

export const GET = (_request: Request, { params }: { params: Promise<{ id: string }> }) => respondById(params, listGames);
