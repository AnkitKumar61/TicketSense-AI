import * as Dialog from "@radix-ui/react-dialog";
import { X, LoaderCircle, Inbox } from "lucide-react";
import { toast } from "sonner";
import { useState } from "react";
import { Button } from "./components/ui/button";
export { Button };
export const title = (s) =>
  s ? s[0].toUpperCase() + s.slice(1).toLowerCase() : "Unclassified";
export const pct = (n) => (100 * n).toFixed(2) + "%";
export const date = (d) =>
  new Date(d).toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
export async function api(path, method = "GET", data) {
  const res = await fetch("/api/" + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(data),
  });
  if (res.status === 204) return;
  const body = await res.json().catch(() => null);
  if (!res.ok) {
    if (res.status === 401 && path !== "login")
      window.dispatchEvent(new Event("signedout"));
    throw Error(body?.error || "Cannot reach the API. Please try again.");
  }
  return body;
}
export function useAction() {
  const [busy, set] = useState(false);
  return [
    busy,
    async (fn) => {
      if (busy) return;
      set(true);
      try {
        await fn();
      } catch (e) {
        toast.error(e.message);
      } finally {
        set(false);
      }
    },
  ];
}
export function Avatar({ name = "", large = false }) {
  const colors = ["#fce1cd", "#d1eae4", "#e1dbfb", "#d9e6fa", "#f7dbe6"];
  return (
    <span
      className={"avatar " + (large ? "large" : "")}
      style={{ background: colors[name.charCodeAt(0) % 5] }}
    >
      {name
        .split(" ")
        .slice(0, 2)
        .map((w) => w[0])
        .join("")
        .toUpperCase()}
    </span>
  );
}
export function Loading() {
  return (
    <div className="empty" role="status">
      <LoaderCircle className="animate-spin" />
      Loading…
    </div>
  );
}
export function Empty({ children }) {
  return (
    <div className="empty">
      <Inbox size={26} />
      {children}
    </div>
  );
}
export function Modal({ label, children, close }) {
  return (
    <Dialog.Root open onOpenChange={(open) => !open && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-30 bg-slate-950/40" />
        <Dialog.Content aria-describedby={undefined} className="modal">
          <div className="row mb-5">
            <Dialog.Title className="text-xl font-semibold">
              {label}
            </Dialog.Title>
            <Dialog.Close asChild>
              <Button
                type="button"
                aria-label="Close"
                size="icon"
                variant="ghost"
              >
                <X />
              </Button>
            </Dialog.Close>
          </div>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
