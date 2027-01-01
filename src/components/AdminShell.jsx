"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { adminApi, getAdminToken, getSiteUrl } from "@/lib/api";

const NAV_GROUPS = [
    {
        label: "Main",
        items: [{ href: "/", label: "Overview" }]
    },
    {
        label: "Academics",
        items: [
            { href: "/courses", label: "Faculties / Courses" },
            { href: "/subjects", label: "Subjects" },
            { href: "/chapters", label: "Chapters Content" },
            { href: "/syllabus", label: "Subject Syllabus" },
            { href: "/question-banks", label: "Question Banks" },
            { href: "/resources", label: "Notes, Syllabus & Papers" }
        ]
    },
    {
        label: "Updates & Community",
        items: [
            { href: "/notices", label: "TU News & Notices" },
            { href: "/contributions", label: "Contributed Notes", badgeKey: "pending" },
            { href: "/scraper", label: "TU Official Sync" },
            { href: "/inquiries", label: "Messages & Subscribers" }
        ]
    }
];

const TITLES = {
    "/": "Dashboard Overview",
    "/courses": "Faculties & Courses",
    "/subjects": "Subjects Management",
    "/chapters": "Chapters Content Manager",
    "/syllabus": "Subject Syllabus Manager",
    "/question-banks": "Question Banks Manager",
    "/resources": "Notes, Syllabus, Old Questions & Board Papers",
    "/notices": "TU News & Announcements",
    "/contributions": "Contributed Notes Review",
    "/scraper": "Official TU Scraper & Sync",
    "/inquiries": "Messages & Subscribers"
};

export default function AdminShell({ children }) {
    const pathname = usePathname();
    const router = useRouter();

    const [ready, setReady] = useState(false);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [adminEmail, setAdminEmail] = useState("Admin");
    const [pendingCount, setPendingCount] = useState(0);
    const [isDark, setIsDark] = useState(false);

    useEffect(() => {
        if (pathname === "/login") {
            setReady(true);
            return;
        }

        const token = getAdminToken();
        if (!token) {
            router.replace("/login");
            return;
        }

        setAdminEmail(
            sessionStorage.getItem("tu_admin_email") ||
            localStorage.getItem("tu_admin_email") ||
            "Admin"
        );

        const savedDark = localStorage.getItem("tu_dashboard_theme") === "dark";
        setIsDark(savedDark);
        document.documentElement.classList.toggle("dark", savedDark);

        adminApi.verify()
            .then(() => {
                setReady(true);
                return adminApi.getPendingCount();
            })
            .then(setPendingCount)
            .catch(() => {
                localStorage.removeItem("tu_admin_token");
                router.replace("/login");
            });
    }, [pathname, router]);

    useEffect(() => {
        setSidebarOpen(false);
    }, [pathname]);

    function toggleTheme() {
        const next = !isDark;
        setIsDark(next);
        document.documentElement.classList.toggle("dark", next);
        localStorage.setItem("tu_dashboard_theme", next ? "dark" : "light");
    }

    function handleLogout() {
        localStorage.removeItem("tu_admin_token");
        sessionStorage.removeItem("tu_admin_email");
        router.replace("/login");
    }

    if (pathname === "/login") {
        return <>{children}</>;
    }

    if (!ready) {
        return (
            <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", color: "var(--muted)" }}>
                Verifying administrator session...
            </div>
        );
    }

    return (
        <div className="db-layout">
            <div
                className={`db-overlay${sidebarOpen ? " open" : ""}`}
                onClick={() => setSidebarOpen(false)}
            />

            <aside className={`db-sidebar${sidebarOpen ? " open" : ""}`}>
                <div className="db-brand">
                    <div className="db-brand-mark">TU</div>
                    <div>
                        <strong>TU Sathi</strong>
                        <small>Admin Dashboard</small>
                    </div>
                </div>

                <nav className="db-nav" aria-label="Dashboard navigation">
                    {NAV_GROUPS.map(group => (
                        <div key={group.label}>
                            <div className="db-nav-label">{group.label}</div>
                            {group.items.map(item => {
                                const active =
                                    item.href === "/"
                                        ? pathname === "/"
                                        : pathname?.startsWith(item.href);
                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        className={`db-nav-item${active ? " active" : ""}`}
                                    >
                                        <span>{item.label}</span>
                                        {item.badgeKey === "pending" && pendingCount > 0 && (
                                            <span className="db-nav-badge">{pendingCount}</span>
                                        )}
                                    </Link>
                                );
                            })}
                        </div>
                    ))}
                </nav>

                <div className="db-sidebar-footer">
                    <a
                        href={getSiteUrl()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn btn-ghost-light btn-sm"
                    >
                        ↗ Open Website
                    </a>
                    <button type="button" onClick={handleLogout} className="btn btn-ghost-light btn-sm">
                        Sign Out
                    </button>
                </div>
            </aside>

            <div className="db-main">
                <header className="db-topbar">
                    <div className="db-topbar-left">
                        <button
                            type="button"
                            className="db-menu-btn"
                            onClick={() => setSidebarOpen(o => !o)}
                            aria-label="Toggle menu"
                        >
                            ☰
                        </button>
                        <h1 className="db-page-title">{TITLES[pathname] || "Admin Dashboard"}</h1>
                    </div>

                    <div className="db-topbar-right">
                        <span className="db-admin-chip">{adminEmail}</span>
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={toggleTheme}
                            title="Toggle dark/light mode"
                        >
                            {isDark ? "Light" : "Dark"}
                        </button>
                        <Link href="/resources?new=1" className="btn btn-primary btn-sm">
                            Upload PDF
                        </Link>
                    </div>
                </header>

                <main className="db-content">{children}</main>
            </div>
        </div>
    );
}
