"use client";
import {
  createRealtimeClient,
  type SealedLiveQuery,
} from "@neon/realtime/client";
import { request } from "./client";
type Updates = {
  url: string;
  live: SealedLiveQuery<{ id: string; updated_at: Date }> | null;
};
export function watchProjects(refresh: () => void) {
  let stopped = false,
    close = () => {},
    timer: ReturnType<typeof setTimeout>;
  const issue = () => request<Updates>("/api/workspaces/live", "POST");
  async function connect() {
    const info = await issue();
    if (stopped || !info.live) return;
    const client = createRealtimeClient({ url: info.url }),
      sub = client.subscribe(info.live);
    close = () => {
      sub.unsubscribe();
      client.close();
    };
    let version: string | undefined;
    sub.onChange((snapshot) => {
      if (stopped || snapshot.status !== "live" || !snapshot.data) return;
      const next = JSON.stringify(snapshot.data);
      if (next !== version) {
        version = next;
        refresh();
      }
    });
    function renew(expires: number) {
      timer = setTimeout(
        async () => {
          try {
            const update = await issue();
            if (stopped || !update.live) return;
            await sub.renew(update.live);
            renew(update.live.expiresAt);
          } catch {
            close();
          }
        },
        Math.max(1000, expires - Date.now() - 30000),
      );
    }
    renew(info.live.expiresAt);
  }
  void connect().catch(() => {});
  window.addEventListener("focus", refresh);
  return () => {
    stopped = true;
    clearTimeout(timer);
    close();
    window.removeEventListener("focus", refresh);
  };
}
