import { initializeApp, getApps } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut } from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";
import type { AuthMeResponse } from "../types";

const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
export const firebaseAuth = getAuth(app);

export interface GoogleLoginResult {
  ok: boolean;
  authMe?: AuthMeResponse;
  error?: string;
  needsStandaloneBrowser?: boolean;
}

export async function signInWithGoogleFirebase(): Promise<GoogleLoginResult> {
  // Normalize 127.0.0.1 to localhost so Firebase Auth authorized domain matches
  const standaloneUrl = new URL(window.location.href);
  if (standaloneUrl.hostname === "127.0.0.1") {
    standaloneUrl.hostname = "localhost";
    window.location.replace(standaloneUrl.toString());
    return { ok: false };
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const credential = await signInWithPopup(firebaseAuth, provider);
    const idToken = await credential.user.getIdToken(true);

    const res = await fetch("/api/auth/firebase", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
    const data = (await res.json()) as AuthMeResponse & { error?: string };
    if (!res.ok || !data.authenticated) {
      return {
        ok: false,
        error: data.error || "Googleアカウント認証の確認に失敗しました。",
      };
    }
    return { ok: true, authMe: data };
  } catch (err: unknown) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";

    if (
      code === "auth/popup-blocked" ||
      code === "auth/popup-closed-by-user" ||
      code === "auth/cancelled-popup-request" ||
      code === "auth/unauthorized-domain"
    ) {
      if (code === "auth/popup-closed-by-user") {
        return {
          ok: false,
          error: "Googleアカウントのログイン画面が閉じられました。もう一度お試しください。",
          needsStandaloneBrowser: window.self !== window.top,
        };
      }
      return {
        ok: false,
        error:
          "ブラウザのポップアップがブロックされたか、埋め込み画面から認証を開始できませんでした。新しいタブで開いて再度ログインしてください。",
        needsStandaloneBrowser: true,
      };
    }

    return {
      ok: false,
      error: "Googleアカウントでのログイン処理に失敗しました。通信環境をご確認のうえ再度お試しください。",
    };
  }
}

export interface GoogleReauthResult {
  ok: boolean;
  reauthExpiresAt?: string;
  error?: string;
}

export async function reauthenticateWithGoogleFirebase(): Promise<GoogleReauthResult> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const credential = await signInWithPopup(firebaseAuth, provider);
    const idToken = await credential.user.getIdToken(true);

    const res = await fetch("/api/auth/reauth", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken }),
    });
    const data = (await res.json()) as {
      ok?: boolean;
      reauthExpiresAt?: string;
      error?: string;
    };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        error: data.error || "Google再認証の確認に失敗しました。ログイン中と同一のGoogleアカウントをご選択ください。",
      };
    }
    return { ok: true, reauthExpiresAt: data.reauthExpiresAt };
  } catch (err: unknown) {
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (code === "auth/popup-closed-by-user") {
      return { ok: false, error: "Google再認証の画面が閉じられました。もう一度お試しください。" };
    }
    if (code === "auth/popup-blocked") {
      return { ok: false, error: "ポップアップがブロックされました。ブラウザ設定でポップアップを許可してください。" };
    }
    return {
      ok: false,
      error: "Google再認証に失敗しました。通信環境をご確認のうえ再度お試しください。",
    };
  }
}

export async function signOutGoogleFirebase(): Promise<void> {
  try {
    await signOut(firebaseAuth);
  } catch {
    // ignore Firebase client sign-out error and still clear server session
  }
  await fetch("/api/auth/logout", { method: "POST", credentials: "same-origin" }).catch(() => {});
}

export async function signOutAllDevicesFirebase(): Promise<void> {
  try {
    await signOut(firebaseAuth);
  } catch {
    // ignore
  }
  await fetch("/api/auth/logout-all", { method: "POST", credentials: "same-origin" }).catch(() => {});
}
