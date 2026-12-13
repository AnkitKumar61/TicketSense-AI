import { useState, useEffect } from "react";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  ResponsiveContainer,
  CartesianGrid,
} from "recharts";
import { Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import {
  api,
  Button,
  Loading,
  Empty,
  Modal,
  title,
  pct,
  useAction,
} from "./ui";

export function Admin({ page, user, config, reload }) {
  const [data, set] = useState(null),
    [error, fail] = useState(""),
    [editor, edit] = useState(null);
  const [busy, run] = useAction();
  async function load() {
    fail("");
    set(null);
    try {
      await reload();
      const path = {
        People: "users",
        Analytics: "analytics",
        Model: "metrics",
      }[page];
      set(path ? await api("admin/" + path) : true);
    } catch (e) {
      fail(e.message);
    }
  }
  useEffect(() => {
    load();
  }, []);
  const people = page === "People";
  const rows = people ? data : config.departments;
  return (
    <main className="admin">
      <div className="max-w-6xl mx-auto">
        <div className="row mb-7">
          <h1>{page === "Model" ? "Model evaluation" : page}</h1>
          <div className="flex gap-2">
            <Button
              variant="outline"
              size="icon"
              aria-label="Refresh"
              onClick={load}
            >
              <RefreshCw />
            </Button>
            {page === "Departments" && (
              <Button onClick={() => edit({ name: "", categories: [] })}>
                <Plus />
                Department
              </Button>
            )}
          </div>
        </div>
        {error ? (
          <Empty>{error}</Empty>
        ) : !data ? (
          <Loading />
        ) : page === "Analytics" ? (
          <Analytics data={data} config={config} />
        ) : page === "Model" ? (
          <Metrics report={data} />
        ) : (
          <>
            <p className="muted mb-4">
              {people
                ? "Customers register first. Edit access to appoint agents or administrators."
                : "Mapping changes affect future routing. Remove a category from its current team before reassigning it."}
            </p>
            <div className="paper">
              <table>
                <thead>
                  <tr>
                    {(people
                      ? ["Name", "Email", "Role", "Team", "Status", "Access"]
                      : ["Department", "Routing categories", "Action"]
                    ).map((s) => (
                      <th key={s}>{s}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r._id}>
                      <td>
                        <b>{r.name}</b>
                      </td>
                      {people ? (
                        <>
                          <td>{r.email}</td>
                          <td>{title(r.role)}</td>
                          <td>
                            {config.departments.find(
                              (d) => d._id === r.department,
                            )?.name || "—"}
                          </td>
                          <td>{r.active ? "Active" : "Disabled"}</td>
                        </>
                      ) : (
                        <td>
                          {r.categories.map(title).join(", ") ||
                            "No categories"}
                        </td>
                      )}
                      <td>
                        {user._id === r._id ? (
                          "You"
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => edit(r)}
                          >
                            Edit
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        {editor && (
          <Modal
            label={
              people
                ? editor.name
                : editor._id
                  ? "Edit department"
                  : "New department"
            }
            close={() => edit(null)}
          >
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                run(async () => {
                  const { role, active, department, name, categories, _id } =
                    editor;
                  const path =
                    "admin/" +
                    (people ? "users" : "departments") +
                    (_id ? "/" + _id : "");
                  await api(
                    path,
                    _id ? "PATCH" : "POST",
                    people
                      ? {
                          role,
                          active,
                          department: role === "agent" ? department : null,
                        }
                      : { name, categories },
                  );
                  edit(null);
                  toast.success("Saved changes");
                  await load();
                });
              }}
            >
              {people ? (
                <>
                  <label>
                    Role
                    <select
                      value={editor.role}
                      onChange={(e) =>
                        edit({ ...editor, role: e.target.value })
                      }
                    >
                      {["customer", "agent", "admin"].map((r) => (
                        <option value={r} key={r}>
                          {title(r)}
                        </option>
                      ))}
                    </select>
                  </label>
                  {editor.role === "agent" && (
                    <label>
                      Department
                      <select
                        required
                        value={editor.department || ""}
                        onChange={(e) =>
                          edit({ ...editor, department: e.target.value })
                        }
                      >
                        <option value="">Choose team</option>
                        {config.departments.map((d) => (
                          <option key={d._id} value={d._id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  <label>
                    <input
                      type="checkbox"
                      checked={editor.active}
                      onChange={(e) =>
                        edit({ ...editor, active: e.target.checked })
                      }
                    />{" "}
                    Active account
                  </label>
                </>
              ) : (
                <>
                  <label>
                    Department name
                    <input
                      required
                      minLength={2}
                      maxLength={60}
                      value={editor.name}
                      onChange={(e) =>
                        edit({ ...editor, name: e.target.value })
                      }
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-3">
                    {config.categories.map((c) => (
                      <label key={c}>
                        <input
                          type="checkbox"
                          checked={editor.categories.includes(c)}
                          disabled={config.departments.some(
                            (d) =>
                              d._id !== editor._id && d.categories.includes(c),
                          )}
                          onChange={(e) =>
                            edit({
                              ...editor,
                              categories: e.target.checked
                                ? [...editor.categories, c]
                                : editor.categories.filter((s) => s !== c),
                            })
                          }
                        />{" "}
                        {title(c)}
                      </label>
                    ))}
                  </div>
                </>
              )}
              <Button disabled={busy}>Save changes</Button>
            </form>
          </Modal>
        )}
      </div>
    </main>
  );
}
function Chart({ label, data, color }) {
  return (
    <section className="paper p-6">
      <h2>{label}</h2>
      {data.length ? (
        <ResponsiveContainer
          width="100%"
          height={Math.max(240, 40 * data.length)}
        >
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 20, right: 20 }}
          >
            <CartesianGrid horizontal={false} stroke="#e6e7ef" />
            <XAxis type="number" allowDecimals={false} />
            <YAxis
              width={100}
              type="category"
              dataKey="name"
              tickLine={false}
              axisLine={false}
            />
            <Tooltip cursor={{ fill: "#f6f6fc" }} />
            <Bar
              dataKey="count"
              name="Tickets"
              fill={color}
              radius={[0, 4, 4, 0]}
              maxBarSize={20}
            />
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <Empty>No tickets</Empty>
      )}
    </section>
  );
}
function Analytics({ data, config }) {
  const total = data.status.reduce((sum, item) => sum + item.count, 0);
  const resolved = data.status.find((s) => s._id === "Resolved")?.count || 0;
  return (
    <>
      <div className="stats">
        {Object.entries({
          "All tickets": total,
          "Open workload": total - resolved,
          "Manual review": data.review[0]?.count || 0,
          Resolved: resolved,
          "Resolution rate": total ? pct(resolved / total) : "—",
          "Routing reviews": data.corrections[0]?.count || 0,
        }).map(([k, v]) => (
          <div key={k}>
            {k}
            <b>{v}</b>
          </div>
        ))}
      </div>
      <div className="grid lg:grid-cols-2 gap-5 mt-6">
        <Chart
          label="Tickets by category"
          color="#6554da"
          data={data.categories.map((d) => ({
            name: title(d._id),
            count: d.count,
          }))}
        />
        <Chart
          label="Unresolved by department"
          color="#138579"
          data={data.workload.map((d) => ({
            name:
              config.departments.find((t) => t._id === d._id)?.name || "Review",
            count: d.count,
          }))}
        />
      </div>
    </>
  );
}
function Metrics({ report: r }) {
  const keys = ["accuracy", "precision", "recall", "f1"];
  return (
    <>
      <h2>{r.winner} · held-out test results</h2>
      <p className="muted my-3">
        {r.sizes.test.toLocaleString()} Bitext examples. Precision, recall and
        F1 are macro averages. Live performance may differ.
      </p>
      <div className="stats">
        {keys.map((k) => (
          <div key={k}>
            {title(k)}
            <b>{pct(r.test[k])}</b>
          </div>
        ))}
      </div>
      <h2 className="mt-8 mb-3">Validation comparison</h2>
      <div className="paper">
        <table>
          <thead>
            <tr>
              <th>Model</th>
              {keys.map((k) => (
                <th key={k}>{title(k)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(r.validation).map(([model, s]) => (
              <tr key={model}>
                <th>{model}</th>
                {keys.map((k) => (
                  <td key={k}>{pct(s[k])}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <h2 className="mt-8">Test confusion matrix</h2>
      <p className="muted my-3">
        Rows show actual categories. Columns show predictions.
      </p>
      <div className="paper">
        <table className="matrix">
          <thead>
            <tr>
              <th>Actual</th>
              {r.labels.map((l) => (
                <th key={l}>{title(l)}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {r.test.confusion.map((row, i) => (
              <tr key={i}>
                <th>{title(r.labels[i])}</th>
                {row.map((n, j) => (
                  <td
                    key={j}
                    className={
                      i === j ? "bg-violet-100" : n ? "bg-orange-100" : ""
                    }
                  >
                    {n}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
