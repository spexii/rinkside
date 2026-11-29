import { respondById } from "../../respond";
import { getTournament } from "@/services/tournaments";

export const dynamic = "force-dynamic";

export const GET = (_request: Request, { params }: { params: Promise<{ id: string }> }) => respondById(params, getTournament);
