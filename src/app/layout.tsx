import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Golos_Text } from "next/font/google";
import "./globals.css";

const golos = Golos_Text({
  subsets: ["latin", "cyrillic"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-golos",
});

export const metadata: Metadata = {
  title: "Проверка сертификатов — APEC PetroTechnic",
  description: "Проверка подлинности сертификатов учебного центра APEC PetroTechnic по ИИН",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ru" className={golos.variable}>
      <body>
        <header className="site-header">
          <div className="site-header-inner">
            <Link href="/" className="brand" aria-label="APEC PetroTechnic — на главную">
              <Image src="/logo.svg" alt="APEC PetroTechnic" width={84} height={44} priority />
              <span className="brand-divider" aria-hidden="true" />
              <span className="brand-name">Проверка сертификатов</span>
            </Link>
          </div>
        </header>

        <main className="site-main">{children}</main>

        <footer className="site-footer">
          <div className="site-footer-inner">
            <span>© {new Date().getFullYear()} APEC PetroTechnic</span>
            <span>Сведения о сертификатах предоставляет учебный центр</span>
          </div>
        </footer>
      </body>
    </html>
  );
}
