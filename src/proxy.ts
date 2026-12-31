import { NextResponse, type NextRequest } from "next/server";

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, content-type",
  "access-control-max-age": "86400",
};

/** Answers CORS preflight for the API (Bearer-token clients such as the mobile app's web preview). */
export function proxy(req: NextRequest) {
  if (req.method === "OPTIONS") return new NextResponse(null, { status: 204, headers: CORS });
  return NextResponse.next();
}

export const config = { matcher: "/api/:path*" };
