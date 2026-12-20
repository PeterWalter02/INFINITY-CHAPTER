import type { Metadata } from "next";
import { Header } from "../../components/header";
import { PasswordRecovery } from "../../components/password-recovery";
import { ReaderAccount } from "../../components/reader-account";

export const metadata: Metadata = {
  title: "Mi cuenta · INFINITY-CHAPTER",
  robots: { index: false, follow: false },
};

export default async function AccountPage({ searchParams }: { searchParams: Promise<{ modo?: string | string[] }> }) {
  const { modo } = await searchParams;
  return (
    <div className="home-edition">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Header onHomePage={false} />
      <main id="contenido" className="shell account-main" tabIndex={-1}>
        {modo === "recuperar" ? <PasswordRecovery /> : <ReaderAccount mode={modo === "registro" ? "register" : "login"} />}
      </main>
    </div>
  );
}
