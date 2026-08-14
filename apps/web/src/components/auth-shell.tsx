import Link from "next/link";

export function AuthShell({ children }: { children: React.ReactNode }) {
  return (
    <main className="auth-shell">
      <aside className="auth-aside">
        <Link href="/" className="brand">EDSIS</Link>
        <div>
          <p className="eyebrow">Ruang kerja pendidikan</p>
          <h1>Kelola akses. Jaga fokus. Bangun pembelajaran.</h1>
        </div>
        <small>© 2026 EDSIS</small>
      </aside>
      <section className="auth-main">{children}</section>
    </main>
  );
}
