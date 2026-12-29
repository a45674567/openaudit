import { createRoot } from "react-dom/client";
import { useState } from "react";
import { Frame, Action } from "./controls";
import "./risk.css";

const risks = [
  [
    "R01",
    "Sales recorded before delivery",
    "Cut-off",
    "Compare June sales with dispatch records.",
    true,
  ],
  [
    "R02",
    "Inventory held after expiry",
    "Valuation",
    "Inspect the synthetic ageing report.",
    false,
  ],
  [
    "R03",
    "Service invoices missing at year end",
    "Completeness",
    "Check July payments against accruals.",
    true,
  ],
];

function Register() {
  const [openOnly, filter] = useState(false);
  const [active, inspect] = useState(null);
  const rows = risks.filter((row) => !openOnly || row[4]);
  return (
    <Frame>
      <main>
        <header>OpenAudit · Synthetic exercise · FY 2026</header>
        <h1>Risk register</h1>
        <section>
          <strong aria-live="polite">{rows.length} risks</strong>
          <Action
            label={openOnly ? "Show all risks" : "Show open risks"}
            onClick={() => {
              filter(!openOnly);
              inspect(null);
            }}
          />
        </section>
        <table>
          <thead>
            <tr>
              <th>Risk</th>
              <th>Assertion</th>
              <th>Status</th>
              <th>Response</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row[0]}>
                <th scope="row">{row[1]}</th>
                <td>{row[2]}</td>
                <td>{row[4] ? "Open" : "Reviewed"}</td>
                <td>
                  <Action
                    label={"View " + row[0]}
                    onClick={() => inspect(row)}
                  />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p role="status">
          {active && (
            <>
              <strong>{active[0]} · Suggested response</strong>
              <br />
              {active[3]}
            </>
          )}
        </p>
      </main>
    </Frame>
  );
}
createRoot(document.getElementById("root")).render(<Register />);
