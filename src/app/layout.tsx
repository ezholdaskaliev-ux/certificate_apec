import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "APEC Certificates — Портал сертификатов",
  description: "Получите свой сертификат APEC по номеру ИИН",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru">
      <body>
        <header className="site-header">
          <div className="header-inner">
            <div className="header-logo">
              <span className="logo-icon"><img src="/white_logo.svg" alt="" /></span>
              <span className="logo-text">APEC Certificates</span>
            </div>
          </div>
        </header>

        <main className="main-content">
          {children}
        </main>

        <footer className="site-footer">
          <div className="footer-inner">
            <p className="footer-text">
              © {new Date().getFullYear()} APEC Certificates. Все права защищены.
            </p>
            <p className="footer-sub">
              Портал сертификации APEC
            </p>
          </div>
        </footer>
      </body>
    </html>
  );
}
