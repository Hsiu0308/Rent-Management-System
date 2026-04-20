import { getServerSession } from "next-auth";
import type { Session } from "next-auth";
import { NextResponse } from "next/server";

import { authOptions, isOwnerEmail } from "@/lib/auth-options";
import { getE2EMockEmail, isE2EMockMode } from "@/lib/e2e-mock-store";

export async function getOwnerSession() {
  if (isE2EMockMode()) {
    return {
      user: {
        email: getE2EMockEmail(),
      },
      expires: "2099-01-01T00:00:00.000Z",
    } as Session;
  }

  const session = await getServerSession(authOptions);

  if (!session?.user?.email) {
    return null;
  }

  if (!isOwnerEmail(session.user.email)) {
    return null;
  }

  return session;
}

export async function requireOwnerApiSession() {
  const session = await getOwnerSession();

  if (!session) {
    return {
      session: null,
      response: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    };
  }

  return { session, response: null };
}
