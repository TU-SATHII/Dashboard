"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { adminApi, getAdminToken, getSiteUrl } from "@/lib/api";

export default function LoginPage() {
    const router = useRouter();
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");
    const [showPw, setShowPw] = useState(false);
    const [loading, setLoading] = useState(false);
    const [alert, setAlert] = useState(null);

    useEffect(() => {
        const saved = localStorage.getItem("tu_admin_email");
        if (saved) setEmail(saved);

        if (getAdminToken()) {
            adminApi.verify()
                .then(() => router.replace("/"))
                .catch(() => {});
        }
    }, [router]);

    async function handleSubmit(e) {
        e.preventDefault();
        setAlert(null);
        setLoading(true);
        try {
            const data = await adminApi.login(email.trim(), password);
            if (data?.success && data?.token) {
                localStorage.setItem("tu_admin_token", data.token);
                localStorage.setItem("tu_admin_email", email.trim());
                sessionStorage.setItem("tu_admin_email", email.trim());
                setAlert({ text: "Sign in successful! Opening dashboard...", ok: true });
                router.replace("/");
            } else {
                setAlert({ text: data?.message || "Invalid credentials.", ok: false });
            }
        } catch (err) {
            setAlert({ text: err.message || "Unable to reach backend server.", ok: false });
        } finally {
            setLoading(false);
        }
    }

    return (
        <main className="login-page">
            <section className="login-card">
                <div className="login-brand">
                    <div className="login-logo">TU</div>
                    <h1>TU Sathi Dashboard</h1>
                    <p>Sign in to manage faculties, chapters, PDFs &amp; TU news</p>
                </div>

                <form onSubmit={handleSubmit}>
                    <div className="form-group">
                        <label className="form-label" htmlFor="loginEmail">Administrator Email</label>
                        <input
                            id="loginEmail"
                            type="email"
                            className="form-input"
                            value={email}
                            onChange={e => setEmail(e.target.value)}
                            placeholder="official.tusathi@gmail.com"
                            required
                            autoComplete="username"
                        />
                    </div>

                    <div className="form-group">
                        <label className="form-label" htmlFor="loginPassword">Password</label>
                        <div className="pw-box">
                            <input
                                id="loginPassword"
                                type={showPw ? "text" : "password"}
                                className="form-input"
                                value={password}
                                onChange={e => setPassword(e.target.value)}
                                placeholder="Enter password"
                                required
                                autoComplete="current-password"
                                style={{ paddingRight: "42px" }}
                            />
                            <button
                                type="button"
                                onClick={() => setShowPw(s => !s)}
                                aria-label="Toggle password visibility"
                                style={{ fontSize: "12px", fontWeight: 600 }}
                            >
                                {showPw ? "Hide" : "Show"}
                            </button>
                        </div>
                    </div>

                    <button type="submit" disabled={loading} className="btn btn-primary" style={{ width: "100%", padding: "11px", marginTop: "8px" }}>
                        {loading ? "Signing in..." : "Sign In to Dashboard"}
                    </button>

                    {alert && (
                        <div className={`login-alert ${alert.ok ? "success" : "error"}`} role="alert">
                            {alert.text}
                        </div>
                    )}
                </form>

                <div style={{ textAlign: "center", marginTop: "20px" }}>
                    <a href={getSiteUrl()} style={{ fontSize: "13px", color: "var(--muted)" }}>
                        ← Back to TU Sathi Website
                    </a>
                </div>
            </section>
        </main>
    );
}
