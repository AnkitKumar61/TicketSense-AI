import { Input } from "./components/ui/input";
import { useState, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { Toaster, toast } from "sonner";
import {
  Inbox,
  LogOut,
  ChartColumn,
  Network,
  Users,
  BrainCircuit,
  ArrowRight,
  ArrowUpRight,
} from "lucide-react";
import { Button, Avatar, api, useAction, Loading, title } from "./ui";
import { Queue } from "./Queue";
import { lazy, Suspense } from "react";
const Admin = lazy(() => import("./Admin").then((m) => ({ default: m.Admin })));
import "@fontsource-variable/inter";
import "./style.css";

function Login({ enter }) {
  const [register, set] = useState(false);
  const [busy, run] = useAction();
  return (
    <main className="login">
      <section className="welcome">
        <div className="brand">
          <img src="/mark.svg" alt="" />
          TicketSense AI
        </div>
        <div>
          <h1>
            Every ticket in
            <br />
            the right hands.
          </h1>
          <p>
            Bring customer conversations, automatic routing and human review
            into one inbox.
          </p>
        </div>
        <div className="route-example" aria-label="Example ticket routing">
          <div>
            <Inbox />
            Missing invoice for November
          </div>
          <span />
          <div>
            <Network />
            Billing <ArrowUpRight className="ml-auto" />
          </div>
        </div>
      </section>
      <section className="grid place-items-center p-7">
        <form
          className="stack w-full max-w-[360px]"
          onSubmit={(e) => {
            e.preventDefault();
            const data = Object.fromEntries(new FormData(e.currentTarget));
            run(async () =>
              enter(await api(register ? "register" : "login", "POST", data)),
            );
          }}
        >
          <h1>{register ? "Create an account" : "Welcome back"}</h1>
          <p className="muted mb-3">
            {register
              ? "Register as a customer to get support."
              : "Sign in to your TicketSense workspace."}
          </p>
          {register && (
            <label>
              Full name
              <Input
                required
                name="name"
                autoComplete="name"
                minLength={2}
                maxLength={60}
              />
            </label>
          )}
          <label>
            Email address
            <Input
              required
              type="email"
              name="email"
              autoComplete="email"
              placeholder="you@company.com"
            />
          </label>
          <label>
            Password
            <Input
              required
              type="password"
              name="password"
              minLength={10}
              maxLength={72}
              autoComplete={register ? "new-password" : "current-password"}
              placeholder="At least 10 characters"
            />
          </label>
          <Button disabled={busy} className="mt-2">
            {busy ? "Please wait…" : register ? "Create account" : "Sign in"}
            <ArrowRight />
          </Button>
          <p className="text-center muted">
            {register ? "Already registered?" : "New customer?"}{" "}
            <button
              type="button"
              className="link"
              onClick={() => set(!register)}
            >
              {register ? "Sign in" : "Create account"}
            </button>
          </p>
        </form>
      </section>
    </main>
  );
}
const nav = {
  Inbox,
  Analytics: ChartColumn,
  People: Users,
  Departments: Network,
  Model: BrainCircuit,
};
function Workspace({ user, exit }) {
  const [page, setPage] = useState("Inbox");
  const [config, configure] = useState({ categories: [], departments: [] });
  const load = async () => configure(await api("departments"));
  useEffect(() => {
    if (user.role !== "customer") load().catch((e) => toast.error(e.message));
  }, []);
  return (
    <div className="workspace">
      <aside className="rail">
        <img src="/mark.svg" alt="TicketSense AI" />
        {Object.entries(nav).map(
          ([label, Icon]) =>
            (user.role === "admin" || label === "Inbox") && (
              <button
                key={label}
                onClick={() => setPage(label)}
                title={label}
                aria-label={label}
                aria-current={page === label ? "page" : undefined}
              >
                <Icon />
              </button>
            ),
        )}
        <button
          title="Sign out"
          aria-label="Sign out"
          className="signout"
          onClick={async () => {
            try {
              await api("logout", "POST", {});
              exit();
            } catch (e) {
              toast.error(e.message);
            }
          }}
        >
          <LogOut />
        </button>
      </aside>
      <header className="top row">
        <div className="brand">
          TicketSense <span>AI</span>
          <small>{title(user.role)} workspace</small>
        </div>
        <div className="flex gap-2.5 items-center font-medium">
          <Avatar name={user.name} />
          {user.name}
        </div>
      </header>
      {page === "Inbox" ? (
        <Queue user={user} config={config} />
      ) : (
        <Suspense fallback={<Loading />}>
          <Admin
            key={page}
            page={page}
            user={user}
            config={config}
            reload={load}
          />
        </Suspense>
      )}
    </div>
  );
}
function App() {
  const [user, set] = useState(undefined);
  useEffect(() => {
    const exit = () => set(null);
    window.addEventListener("signedout", exit);
    api("me")
      .then(set)
      .catch((e) => {
        if (e.message !== "Sign in to continue") toast.error(e.message);
        exit();
      });
    return () => window.removeEventListener("signedout", exit);
  }, []);
  return (
    <>
      {user === undefined ? (
        <Loading />
      ) : user ? (
        <Workspace user={user} exit={() => set(null)} />
      ) : (
        <Login enter={set} />
      )}
      <Toaster richColors position="bottom-center" />
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
