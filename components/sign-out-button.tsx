"use client";

import { signOut } from "next-auth/react";

export function SignOutButton() {
  return (
    <button
      className="secondary"
      onClick={() => {
        void signOut({ callbackUrl: "/sign-in" });
      }}
      type="button"
    >
      登出
    </button>
  );
}
