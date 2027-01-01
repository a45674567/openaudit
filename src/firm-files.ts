import { triggers } from "./methodology";
import { weeklyPlan } from "./capacity";
import { decimal } from "./core";
import type Excel from "exceljs";
import { firmState, select, type Entry } from "./firm";
export function fields(d: Entry["data"]) {
  return Object.entries(d).flatMap(([k, v]): [string, string][] => {
    if (k === "kind" || v === null) return [];
    if (k === "rules" && d.kind === "Methodology")
      return d.rules.map((r, i) => [
        "Procedure " + (i + 1),
        [triggers[r.when], r.assertion, r.method, r.procedure].join(" · "),
      ]);
    if (Array.isArray(v)) return v.map((id) => [k, id]);
    if (typeof v === "object")
      return Object.entries(v).map(([field, value]) => [field, String(value)]);
    return [[k, String(v)]];
  });
}
export async function firmBook(
  entries: Entry[],
  today: string,
  first = today,
  limit = "38",
) {
  const b = new (await import("exceljs")).default.Workbook(),
    s = firmState(entries, today);
  function sheet(
    name: string,
    labels: string[],
    widths: number[],
    rows: string[][],
  ) {
    const ws = b.addWorksheet(name, {
      views: [{ state: "frozen", ySplit: 1 }],
    });
    ws.columns = labels.map((header, i) => ({
      header,
      width: widths[i],
      style: { alignment: { vertical: "top", wrapText: true } },
    }));
    ws.addRows(rows);
    ws.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    ws.getRow(1).fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF175A9D" },
    };
    ws.autoFilter = {
      from: { row: 1, column: 1 },
      to: { row: 1, column: labels.length },
    };
  }
  sheet(
    "Firm quality",
    ["As at", "Measure", "Value"],
    [16, 40, 68],
    [
      [today, "Firm", s.system?.data.firm ?? "Unresolved"],
      [
        today,
        "Evaluation",
        s.conflicts.length
          ? "Conflicting revisions"
          : s.stale
            ? "Reassess"
            : (s.evaluation?.data.conclusion ?? "Not recorded"),
      ],
      [today, "Due", s.due ?? ""],
      [today, "Outstanding deficiencies", String(s.open.length)],
      [today, "Overdue actions", String(s.pending.length)],
      [
        today,
        "Scope",
        "Synthetic training records. Check evidence and resolve conflicts before reliance.",
      ],
    ],
  );
  sheet(
    "Independence",
    ["Person", "Status", "Last record", "Anniversary", "Follow up"],
    [30, 26, 18, 18, 18],
    s.independence.map((x) => [
      x.person,
      x.record?.data.status ?? "Missing",
      x.record?.date ?? "",
      x.due ?? "",
      x.needed ? "Yes" : "",
    ]),
  );
  sheet(
    "Inspections",
    ["Partner", "Last inspection", "Due", "Follow up"],
    [30, 22, 18, 18],
    s.inspections.map((x) => [
      x.partner,
      x.last ?? "",
      x.due ?? "",
      x.needed ? "Yes" : "",
    ]),
  );
  sheet(
    "Risks",
    [
      "Area",
      "Objective",
      "Risk",
      "Assessment",
      "Response",
      "Owner",
      "Frequency",
      "Evidence",
      "Revision",
    ],
    [25, 36, 36, 36, 36, 25, 22, 36, 40],
    s.risks.map(({ data: d, id }) => [
      d.area,
      d.objective,
      d.risk,
      d.assessment,
      d.response,
      d.owner,
      d.frequency,
      d.evidence,
      id,
    ]),
  );
  sheet(
    "Monitoring",
    [
      "Date",
      "Activity",
      "Performed by",
      "Evidence",
      "Findings",
      "Effect",
      "Assessment",
      "Communication",
      "Risk revision",
      "Revision",
    ],
    [16, 32, 25, 45, 45, 26, 45, 45, 40, 40],
    s.monitoring.map(({ id, date, data: d }) => [
      date,
      d.activity,
      d.inspector,
      d.procedures,
      d.findings,
      d.impact,
      d.reason,
      d.communication,
      d.riskId,
      id,
    ]),
  );
  sheet(
    "Remediation",
    [
      "Date",
      "Lead",
      "Outcome",
      "Implementation",
      "Testing",
      "Follow-up",
      "Finding revision",
      "Revision",
    ],
    [16, 24, 26, 42, 42, 42, 40, 40],
    select(entries, "Remediation").map(({ date, by, data: d, id }) => [
      date,
      by,
      d.outcome,
      d.implementation,
      d.testing,
      d.next,
      d.finding,
      id,
    ]),
  );
  sheet(
    "Evaluations",
    [
      "As at",
      "Accountable leader",
      "Conclusion",
      "Assessment",
      "Coverage",
      "Action",
      "Communication",
      "Performance",
      "Revision",
    ],
    [16, 24, 40, 46, 46, 46, 46, 46, 40],
    select(entries, "Evaluation").map(({ date, by, data: d, id }) => [
      date,
      by,
      d.conclusion,
      d.assessment,
      d.coverage,
      d.action,
      d.communication,
      d.performance,
      id,
    ]),
  );
  sheet(
    "Open actions",
    ["Due", "Owner", "Finding", "Impact", "Cause", "Action", "Revision"],
    [17, 22, 36, 26, 36, 36, 40],
    s.open.map(({ data: d, id }) => [
      d.remedy!.due,
      d.remedy!.owner,
      d.findings,
      d.impact,
      d.remedy!.cause,
      d.remedy!.action,
      id,
    ]),
  );
  sheet(
    "Revision history",
    [
      "Revision",
      "Record",
      "Status",
      "Date",
      "Author",
      "Recorded",
      "System",
      "Reason",
    ],
    [40, 24, 18, 16, 25, 28, 40, 42],
    entries.map((e) => [
      e.id,
      e.data.kind,
      s.current.includes(e)
        ? s.heads.get(e.target)!.length > 1
          ? "Conflict"
          : "Current"
        : "Superseded",
      e.date,
      e.by,
      e.at,
      e.system ?? "",
      e.change,
    ]),
  );
  sheet(
    "Record details",
    ["Revision", "Field", "Value"],
    [40, 24, 85],
    entries.flatMap((e) =>
      [...e.parents.map((id) => ["parent", id]), ...fields(e.data)].map(
        ([k, v]) => [e.id, k, v],
      ),
    ),
  );
  const editions = select(entries, "Methodology");
  if (editions.length)
    sheet(
      "Methodology",
      [
        "Series",
        "Revision",
        "Edition",
        "Title",
        "Area",
        "State",
        "Actor",
        "Date",
        "Condition",
        "Assertion",
        "Method",
        "Procedure",
        "Reporting period",
        "Period start",
        "Period end",
        "AUASB references",
      ],
      [40, 40, 12, 32, 22, 16, 24, 16, 28, 26, 24, 70, 24, 16, 16, 60],
      editions.flatMap((e) =>
        e.data.rules.map((r) => [
          e.target,
          e.id,
          String(e.data.edition),
          e.data.title,
          e.data.area,
          e.data.status,
          e.by,
          e.date,
          triggers[r.when],
          r.assertion,
          r.method,
          r.procedure,
          e.data.period?.label ?? "Legacy · no period",
          e.data.period?.start ?? "",
          e.data.period?.end ?? "",
          e.data.period?.standards ?? "",
        ]),
      ),
    );
  const { jobs, rows, dates, people, median, conflicts } = weeklyPlan(
    entries,
    today,
    first,
    limit,
  );
  if (rows.length || conflicts) {
    sheet(
      "Planning basis",
      ["Measure", "Value"],
      [40, 50],
      [
        ["Register date", today],
        ["First date", dates[0]],
        ["Last date", dates[6]],
        ["Weekly capacity per person", limit],
        ["Unresolved assignments excluded", String(conflicts)],
        ["All firm conflicts", String(s.conflicts.length)],
        ["Overdue quality actions", String(s.pending.length)],
        [
          "Evaluation",
          s.stale
            ? "Reassess"
            : (s.evaluation?.data.conclusion ?? "Not recorded"),
        ],
        ["Median job hours used (%)", median === null ? "" : decimal(median)],
        [
          "Allocation basis",
          "Proceed and pending. Budget spread across weekdays. Weekend-only hours use first date.",
        ],
      ],
    );
    sheet(
      "Weekly capacity",
      ["Staff", "Proceed", "Pending", "Hours left", ...dates],
      [28, 16, 16, 16, ...dates.map(() => 16)],
      people.map((p) => [
        p.person,
        decimal(p.confirmed),
        decimal(p.pending),
        decimal(p.remaining),
        ...p.days.map(decimal),
      ]),
    );
    sheet(
      "Allocation checks",
      [
        "Revision",
        "Job",
        "Person",
        "Confirmation ID",
        "Confirmation due",
        "Checks",
        ...dates,
      ],
      [42, 24, 24, 42, 16, 52, ...dates.map(() => 16)],
      rows.map(({ e, checks, confirmation, expires, days }) => [
        e.id,
        e.data.reference,
        e.data.person,
        confirmation ?? "",
        expires ?? "",
        checks.join(" · "),
        ...days.map(decimal),
      ]),
    );

    sheet(
      "Job comparison",
      [
        "Reference",
        "Budget hours",
        "Actual hours",
        "Balance hours",
        "Indicative fees AUD",
        "Budget fees AUD",
        "Fees left AUD",
        "Hours used (%)",
      ],
      [30, 18, 18, 18, 24, 24, 24, 20],
      jobs.map((v) => [
        v.reference,
        decimal(v.budget),
        decimal(v.hours),
        decimal(v.budget - v.hours),
        decimal(v.fees),
        decimal(v.budgetFees),
        decimal(v.budgetFees - v.fees),
        decimal(v.usage),
      ]),
    );
    sheet(
      "Allocations",
      [
        "Job",
        "Person",
        "Start",
        "End",
        "Decision",
        "Rotation",
        "Overlap",
        "Revision",
      ],
      [24, 26, 14, 14, 16, 20, 16, 42],
      rows.map(({ e, overlap, rotation }) => [
        e.data.reference,
        e.data.person,
        e.data.start,
        e.data.end,
        e.data.decision,
        rotation,
        overlap ? "Check" : "",
        e.id,
      ]),
    );
  }
  return new Uint8Array(await b.xlsx.writeBuffer());
}
