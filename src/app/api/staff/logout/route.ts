import { NextResponse } from "next/server";
import { STAFF_COOKIE_NAME } from "@/lib/auth";

export async function POST() {
  const response = NextResponse.json({ loggedOut: true });
  response.cookies.delete(STAFF_COOKIE_NAME);
  return response;
}
