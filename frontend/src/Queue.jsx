import { Input } from "./components/ui/input";
import { useEffect, useState, useRef } from "react";
import { toast } from "sonner";
import {
  RefreshCw,
  ChevronLeft,
  Search,
  Plus,
  PanelRight,
  Send,
  CornerUpLeft,
  ScanLine,
  Building2,
  UserRound,
  Flag,
  Check,
  TriangleAlert,
} from "lucide-react";
import {
  Avatar,
  Button,
  Empty,
  Loading,
  Modal,
  api,
  date,
  title,
  useAction,
} from "./ui";

function age(time) {
  const min = Math.max(0, Math.floor((Date.now() - Date.parse(time)) / 60000));
  return min < 1
    ? "Now"
    : min < 60
      ? min + "m"
      : min < 1440
        ? Math.floor(min / 60) + "h"
        : Math.floor(min / 1440) + "d";
}
function NewTicket({ close, created }) {
  const [busy, run] = useAction();
  return (
    <Modal label="New ticket" close={close}>
      <form
        className="stack"
        onSubmit={(e) => {
          e.preventDefault();
          const data = Object.fromEntries(new FormData(e.currentTarget));
          run(async () => {
            const t = await api("tickets", "POST", data);
            toast.success("Ticket submitted");
            created(t._id);
          });
        }}
      >
        <label>
          Subject
          <Input
            name="subject"
            required
            minLength={3}
            maxLength={140}
            placeholder="Briefly summarize the issue"
          />
        </label>
        <label>
          Description
          <textarea
            name="description"
            required
            rows={6}
            minLength={8}
            maxLength={5000}
            placeholder="What happened? Leave out passwords and card numbers."
          />
        </label>
        <Button disabled={busy}>
          {busy ? "Submitting…" : "Submit ticket"}
        </Button>
      </form>
    </Modal>
  );
}
function Priority({ value }) {
  return (
    <span className={"priority " + value}>
      <Flag size={12} fill="currentColor" />
      {value}
    </span>
  );
}
export function Queue({ user, config }) {
  const customer = user.role === "customer";
  const [items, set] = useState(null),
    [id, select] = useState(null),
    [filter, tab] = useState("Active"),
    [query, search] = useState("");
  const [newTicket, create] = useState(false),
    [mobile, open] = useState(false),
    [revision, bump] = useState(0);
  const [busy, run] = useAction();
  async function reload(preferred) {
    const rows = await api("tickets");
    set(rows);
    if (preferred) {
      tab("Active");
      search("");
      select(preferred);
      open(true);
    }
    bump((n) => n + 1);
  }
  useEffect(() => {
    run(() => reload());
  }, []);
  const filtered = (items || []).filter(
    (t) =>
      ({
        Active: t.status !== "Resolved",
        Mine: t.assignee?._id === user._id && t.status !== "Resolved",
        Review: t.review,
        Resolved: t.status === "Resolved",
      })[filter] &&
      [t.subject, t.code, t.customer.name, t.category]
        .join(" ")
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  );
  const current = filtered.find((t) => t._id === id) || filtered[0];
  return (
    <main className={"inbox " + (mobile && current ? "show-ticket" : "")}>
      <section className="queue">
        <div className="queue-head">
          <div className="row">
            <h1>
              {customer ? "My tickets" : "Inbox"}{" "}
              <span className="total">{filtered.length}</span>
            </h1>
            <div className="flex gap-1">
              <Button
                size="icon"
                variant="ghost"
                disabled={busy}
                onClick={() => run(() => reload())}
                title="Refresh tickets"
                aria-label="Refresh tickets"
              >
                <RefreshCw className={busy ? "animate-spin" : ""} />
              </Button>
              {customer && (
                <Button size="sm" onClick={() => create(true)}>
                  <Plus />
                  New ticket
                </Button>
              )}
            </div>
          </div>
          <div className="search">
            <Search size={16} />
            <Input
              type="search"
              placeholder="Search tickets…"
              aria-label="Search tickets"
              value={query}
              onChange={(e) => search(e.target.value)}
            />
          </div>
          <div className="tabs">
            {(customer || user.role === "admin"
              ? customer
                ? ["Active", "Resolved"]
                : ["Active", "Review", "Resolved"]
              : ["Active", "Mine", "Review", "Resolved"]
            ).map((f) => (
              <button
                key={f}
                aria-pressed={filter === f}
                onClick={() => {
                  tab(f);
                  select(null);
                  open(false);
                }}
              >
                {f}
                {f === "Review" && items?.some((t) => t.review) && <i />}
              </button>
            ))}
          </div>
        </div>
        <div className="ticket-list">
          {!items && busy ? (
            <Loading />
          ) : filtered.length === 0 ? (
            <Empty>{items ? "No matching tickets" : "Refresh to retry"}</Empty>
          ) : (
            filtered.map((t) => (
              <button
                key={t._id}
                className="ticket"
                aria-current={current === t ? "true" : undefined}
                onClick={() => {
                  select(t._id);
                  open(true);
                }}
              >
                <div className="row">
                  <span className="flex items-center gap-2 truncate">
                    <Avatar name={t.customer.name} />
                    {customer ? "#" + t.code : t.customer.name}
                  </span>
                  <time>{age(t.updatedAt)}</time>
                </div>
                <strong className="block truncate">{t.subject}</strong>
                <div className="meta">
                  <Priority value={t.priority} />
                  <span>{t.review ? "Needs review" : title(t.category)}</span>
                  <span className={"ml-auto dot " + t.status.split(" ")[0]}>
                    {t.status}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>
      </section>
      {current ? (
        <Conversation
          key={current._id}
          {...{ user, config, revision, reload }}
          id={current._id}
          back={() => open(false)}
        />
      ) : (
        <div className="blank">
          <Empty>
            {customer
              ? "Create a ticket to start a conversation"
              : "Choose a ticket to see the conversation"}
          </Empty>
        </div>
      )}
      {newTicket && (
        <NewTicket
          close={() => create(false)}
          created={(id) => {
            create(false);
            return reload(id);
          }}
        />
      )}
    </main>
  );
}
function Conversation({ user, id, back, revision, reload, config }) {
  const [ticket, set] = useState(null),
    [error, fail] = useState(""),
    [details, toggle] = useState(false);
  const [busy, run] = useAction(),
    [draft, write] = useState("");
  const thread = useRef(null);
  const path = "tickets/" + id;
  useEffect(() => {
    let live = true;
    api(path)
      .then((t) => {
        if (live) {
          set(t);
          fail("");
        }
      })
      .catch((e) => {
        if (live) fail(e.message);
      });
    return () => {
      live = false;
    };
  }, [revision, id]);
  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [ticket?.messages.length]);
  if (error)
    return (
      <div>
        <Button onClick={back} variant="ghost">
          Back
        </Button>
        <Empty>{error}</Empty>
      </div>
    );
  if (!ticket) return <Loading />;
  const {
    subject,
    customer,
    code,
    description,
    createdAt,
    status,
    assignee,
    messages,
  } = ticket;
  const mustClaim = user.role === "agent" && !assignee;
  const update = (data) =>
    run(async () => {
      await api(path, "PATCH", data);
      await reload();
      toast.success(
        data.category
          ? "Category confirmed and routed"
          : data.claim
            ? "Ticket assigned to you"
            : "Status updated",
      );
      toggle(false);
    });
  const info = <Details {...{ ticket, config, busy, update, mustClaim }} />;
  return (
    <>
      <section className="conversation">
        <div className="subject">
          <div className="row">
            <div className="flex gap-2 items-center muted">
              <Button
                className="back"
                size="icon"
                variant="ghost"
                aria-label="Back to tickets"
                onClick={back}
              >
                <ChevronLeft />
              </Button>
              #{code}
              {user.role === "customer" ? (
                <span className={"dot " + status.split(" ")[0]}>{status}</span>
              ) : (
                <select
                  className="status"
                  aria-label="Ticket status"
                  disabled={busy || mustClaim}
                  value={status}
                  onChange={(e) => update({ status: e.target.value })}
                >
                  {["Open", "In progress", "Resolved"].map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              )}
            </div>
            {user.role !== "customer" && (
              <Button
                className="details-toggle"
                variant="outline"
                size="sm"
                onClick={() => toggle(true)}
              >
                <PanelRight />
                Details
              </Button>
            )}
          </div>
          <h2>{subject}</h2>
        </div>
        <div className="thread" ref={thread}>
          {[
            {
              name: customer.name,
              text: description,
              at: createdAt,
              role: "customer",
            },
            ...messages,
          ].map((m, i) => (
            <article key={m._id || id}>
              <Avatar name={m.name} large />
              <div className="min-w-0 flex-1">
                <div className="row flex-wrap gap-1">
                  <b>
                    {m.name} <span className="role">{title(m.role)}</span>
                  </b>
                  <time>{date(m.at)}</time>
                </div>
                <p>{m.text}</p>
              </div>
            </article>
          ))}
        </div>
        {mustClaim ? (
          <div className="claim">
            <Button disabled={busy} onClick={() => update({ claim: true })}>
              Assign to me
            </Button>
            <span>Claim to review or reply</span>
          </div>
        ) : (
          <form
            className="composer"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                await api(path + "/messages", "POST", { text: draft });
                write("");
                toast.success("Reply sent");
                await reload();
              });
            }}
          >
            <label htmlFor="reply">
              <CornerUpLeft size={15} />
              Reply to {user.role === "customer" ? "support" : customer.name}
            </label>
            <textarea
              id="reply"
              placeholder="Write a reply…"
              required
              maxLength={5000}
              value={draft}
              onChange={(e) => write(e.target.value)}
            />
            <div className="flex justify-end">
              <Button disabled={busy || !draft.trim()} size="sm">
                <Send />
                Send reply
              </Button>
            </div>
          </form>
        )}
      </section>
      {user.role !== "customer" && (
        <>
          <aside className="details">{info}</aside>
          {details && (
            <Modal label="Ticket details" close={() => toggle(false)}>
              {info}
            </Modal>
          )}
        </>
      )}
    </>
  );
}
function Details({ ticket: t, config, busy, update, mustClaim }) {
  const [choice, choose] = useState("");
  const p = t.prediction,
    score = p?.confidence;
  const category = choice || t.category || p?.category || "";
  const dept = config.departments.find((d) => d._id === t.department);
  return (
    <>
      <section>
        <h3>
          <ScanLine size={18} />
          Classification
        </h3>
        <div className="row mt-5">
          <b>{title(p?.category)}</b>
          <span className="muted">
            {score != null ? (score * 100).toFixed(1) + "%" : "—"}
          </span>
        </div>
        <div className="meter">
          <span style={{ width: (score || 0) * 100 + "%" }} />
        </div>
        <p className="muted text-xs">
          {score != null ? "Prediction confidence" : "No prediction available"}
        </p>
        {t.review && (
          <div className="review">
            <TriangleAlert size={16} />
            Manual review needed
          </div>
        )}
        <label className="block mt-6">
          Routing category
          <select
            value={category}
            onChange={(e) => choose(e.target.value)}
            disabled={mustClaim || busy}
          >
            <option value="" disabled>
              Select category
            </option>
            {config.categories.map((c) => (
              <option key={c} value={c}>
                {title(c)}
              </option>
            ))}
          </select>
        </label>
        <Button
          className="w-full mt-3"
          size="sm"
          variant={t.review || choice ? "default" : "outline"}
          disabled={
            busy ||
            mustClaim ||
            !category ||
            (!t.review && category === t.category)
          }
          onClick={() => update({ category })}
        >
          <Check />
          {t.review ? "Confirm & route" : "Save correction"}
        </Button>
        {t.corrections.length > 0 && (
          <p className="muted mt-3 text-xs">
            Last reviewed {date(t.corrections.at(-1).at)}
          </p>
        )}
      </section>
      <section>
        <h3>Ticket details</h3>
        <dl>
          {[
            [Building2, "Department", dept?.name || "Manual review"],
            [UserRound, "Assigned to", t.assignee?.name || "Unassigned"],
            [Flag, "Priority", <Priority value={t.priority} />],
          ].map(([Icon, key, value]) => (
            <div key={key}>
              <dt>
                <Icon size={15} />
                {key}
              </dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </section>
      <section>
        <h3>Customer</h3>
        <div className="flex items-center gap-3 mt-4">
          <Avatar name={t.customer.name} large />
          <div className="min-w-0">
            <b>{t.customer.name}</b>
            <p className="muted break-all text-xs">{t.customer.email}</p>
          </div>
        </div>
      </section>
    </>
  );
}
