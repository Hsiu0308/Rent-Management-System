"use client";

import { signIn } from "next-auth/react";

export function SignInButton() {
  return (
    <button
      onClick={() => {
        void signIn("google", { callbackUrl: "/" });
      }}
      type="button"
    >
      使用 Google 登入
    </button>
  );
}
