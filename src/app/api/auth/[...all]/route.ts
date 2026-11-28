import { toNextJsHandler } from "better-auth/next-js";
import { getAuth } from "@/auth/server";

// Sign-in, sign-out, sessions and the admin API of Better Auth, under /api/auth
export const GET = (request: Request) => toNextJsHandler(getAuth()).GET(request);
export const POST = (request: Request) => toNextJsHandler(getAuth()).POST(request);
