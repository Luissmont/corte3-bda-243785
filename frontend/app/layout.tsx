import type { Metadata } from "next";
import "./globals.css";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Clínica Veterinaria Segura",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es">
      <body className="antialiased min-h-screen flex flex-col">
        <nav className="bg-blue-800 text-white p-4 shadow-md">
          <div className="max-w-4xl mx-auto flex gap-6 font-semibold">
            <Link href="/" className="hover:text-blue-200">1. Login / Roles</Link>
            <Link href="/buscar" className="hover:text-blue-200">2. Buscar Mascotas</Link>
            <Link href="/vacunas" className="hover:text-blue-200">3. Vacunación (Redis)</Link>
          </div>
        </nav>
        <div className="flex-1 max-w-4xl mx-auto w-full p-6">
          {children}
        </div>
      </body>
    </html>
  );
}