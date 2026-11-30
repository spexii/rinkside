import { serveMedia } from "../../../fileResponse";

export const dynamic = "force-dynamic";

export const GET = (_request: Request, { params }: { params: Promise<{ id: string }> }) => serveMedia(params, "thumbnail");
