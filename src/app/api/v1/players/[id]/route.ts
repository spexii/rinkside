import { respondById } from "../../respond";
import { getPlayer } from "@/services/players";

export const dynamic = "force-dynamic";

export const GET = (_request: Request, { params }: { params: Promise<{ id: string }> }) => respondById(params, getPlayer);
