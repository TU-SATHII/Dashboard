import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ToastProvider } from "@/components/ToastContext";
import AdminShell from "@/components/AdminShell";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], variable: "--font-jakarta", weight: ["600", "700", "800"], display: "swap" });
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-jetbrains", weight: ["400", "600"], display: "swap" });

export const metadata = {
    title: "Admin Dashboard | TU Sathi",
    robots: { index: false, follow: false }
};

export default function RootLayout({ children }) {
    return (
        <html lang="en" className={`${inter.variable} ${jakarta.variable} ${jetbrains.variable}`} suppressHydrationWarning>
            <body>
                <ToastProvider>
                    <AdminShell>{children}</AdminShell>
                </ToastProvider>
            </body>
        </html>
    );
}
