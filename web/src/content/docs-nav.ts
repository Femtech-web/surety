export const DOCS_NAV: { title: string; pages: { href: string; label: string }[] }[] = [
  { title: "Get started", pages: [
    { href: "/docs/", label: "Introduction" },
    { href: "/docs/quickstart/", label: "Quickstart" },
  ] },
  { title: "Using Surety", pages: [
    { href: "/docs/investigations/", label: "Investigations and documents" },
    { href: "/docs/results/", label: "Understanding results" },
    { href: "/docs/review/", label: "Review and reports" },
  ] },
  { title: "API", pages: [
    { href: "/docs/api/", label: "API reference" },
    { href: "/docs/streaming/", label: "Streaming, cancel and resume" },
    { href: "/docs/limits/", label: "Limits, budgets and privacy" },
    { href: "/docs/cli/", label: "CLI and Python" },
    { href: "/docs/receipts/", label: "Receipts and signatures" },
  ] },
  { title: "Under the hood", pages: [
    { href: "/docs/design/", label: "Design decisions" },
    { href: "/docs/architecture/", label: "Architecture and policy" },
    { href: "/docs/evaluation/", label: "Evaluation" },
    { href: "/docs/benchmarks/", label: "Records and benchmarks" },
    { href: "/docs/security/", label: "Security and limitations" },
  ] },
];
