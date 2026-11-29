import type { Category, Urgency } from "./types";

export interface Route {
  kind: "call" | "link" | "portal";
  label: string;
  detail: string;
  href: string;
  tone: "danger" | "warn" | "primary";
}

/** Which helplines / channels a case should go to, most urgent first. */
export function routesFor(category: Category, urgency: Urgency): Route[] {
  const routes: Route[] = [];
  if (urgency === "immediate_danger") {
    routes.push({
      kind: "call",
      label: "Call 112 now",
      detail: "You may be in danger right now. 112 is the all-India emergency number (police, ambulance, fire).",
      href: "tel:112",
      tone: "danger",
    });
  }
  if (category === "cyber_fraud") {
    routes.push(
      {
        kind: "call",
        label: "Call 1930 — Cyber fraud helpline",
        detail: "Call immediately. The sooner you report, the better the chance your bank can freeze the money.",
        href: "tel:1930",
        tone: "danger",
      },
      {
        kind: "link",
        label: "Report on cybercrime.gov.in",
        detail: "National Cyber Crime Reporting Portal (Govt. of India).",
        href: "https://cybercrime.gov.in",
        tone: "warn",
      }
    );
  }
  if (category === "harassment_women" || category === "stalking" || category === "domestic_violence") {
    routes.push({
      kind: "call",
      label: "Call 181 — Women helpline",
      detail: "24×7 support for women facing violence or harassment.",
      href: "tel:181",
      tone: "warn",
    });
    if (urgency !== "immediate_danger")
      routes.push({ kind: "call", label: "Call 112", detail: "Emergency response.", href: "tel:112", tone: "warn" });
  }
  if (category === "missing_person" || category === "kidnapping") {
    routes.push({
      kind: "call",
      label: "Call 112 immediately",
      detail: "For a missing person, do not wait 24 hours. Police must register the complaint right away.",
      href: "tel:112",
      tone: "danger",
    });
  }
  routes.push({
    kind: "portal",
    label: "File on the e-FIR portal",
    detail: "Bayaan submits your complaint electronically. You get an acknowledgement number and live status updates.",
    href: "#file",
    tone: "primary",
  });
  return routes;
}
