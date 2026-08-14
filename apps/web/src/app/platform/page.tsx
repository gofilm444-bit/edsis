import { AppShell } from "@/components/app-shell";
import { RolePreviewPanel } from "@/components/role-preview-panel";
import { PageHeader } from "@edsis/ui";

export default function PlatformDashboardPage() {
  return (
    <AppShell area="platform">
      <PageHeader title="Dashboard Platform" description="Pusat kendali institusi yang menggunakan EDSIS." />
      <div className="card-grid">
        <article className="card"><span>Institusi</span><div className="stat">Terpusat</div><p>Kelola pengajuan dan status institusi.</p></article>
        <article className="card"><span>Keamanan</span><div className="stat">RBAC</div><p>Permission menjadi dasar setiap akses.</p></article>
        <article className="card"><span>Aktivitas</span><div className="stat">Audit</div><p>Tindakan penting tercatat secara terstruktur.</p></article>
      </div>
      <RolePreviewPanel />
    </AppShell>
  );
}
