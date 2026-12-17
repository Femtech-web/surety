import { DocsNav } from "@/components/docs/DocsNav";

export default function DocsLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="wrap grid gap-10 pb-10 pt-10 lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside>
        <DocsNav />
      </aside>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
