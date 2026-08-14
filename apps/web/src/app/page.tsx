import Link from "next/link";

export default function LandingPage() {
  return (
    <main className="landing">
      <nav className="nav">
        <Link href="/" className="brand">EDSIS</Link>
        <div className="nav-links">
          <Link href="/register">Daftarkan Institusi</Link>
          <Link className="button" href="/login">Masuk</Link>
        </div>
      </nav>
      <section className="hero">
        <div>
          <p className="eyebrow">Platform Pendidikan Multi-Institusi</p>
          <h1>Satu fondasi untuk pembelajaran digital yang lebih tertata.</h1>
          <p className="hero-copy">
            EDSIS membantu sekolah, perguruan tinggi, dan lembaga pelatihan
            mengelola institusi, pengguna, peran, dan perjalanan pembelajaran
            dalam satu ruang kerja yang aman.
          </p>
          <div className="hero-actions">
            <Link className="button" href="/register">Mulai Pendaftaran</Link>
            <Link className="button button-secondary" href="/login">Masuk ke EDSIS</Link>
          </div>
        </div>
        <aside className="hero-panel">
          <p className="eyebrow">Fondasi EDSIS</p>
          <h2>Siap tumbuh bersama institusi Anda.</h2>
          <div className="feature-list">
            <div className="feature"><strong>Multi-institusi</strong><br />Data dan akses terisolasi per tenant.</div>
            <div className="feature"><strong>Kontrol akses</strong><br />Role dan permission yang fleksibel.</div>
            <div className="feature"><strong>Terukur</strong><br />Audit aktivitas penting sejak hari pertama.</div>
          </div>
        </aside>
      </section>
    </main>
  );
}
