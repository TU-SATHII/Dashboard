"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useToast } from "@/components/ToastContext";
import { adminApi } from "@/lib/api";

const FACULTIES = ["All", "BSc CSIT", "BCA", "BBA", "BBS", "BIT", "BSC", "BA", "BIM", "BHM", "B.Ed", "IOST"];
const CATEGORIES = ["Notice", "Exam", "Result", "Admission", "Syllabus", "Scholarship"];

function NoticesContent() {
    const searchParams = useSearchParams();
    const { showToast } = useToast();

    const [notices, setNotices] = useState([]);
    const [loading, setLoading] = useState(true);
    const [facultyFilter, setFacultyFilter] = useState("");
    const [search, setSearch] = useState("");
    const [syncing, setSyncing] = useState(false);

    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        title: "",
        faculty: "All",
        category: "Notice",
        date: new Date().toISOString().split("T")[0],
        link: "",
        source: "Tribhuvan University",
        description: ""
    });

    async function load() {
        setLoading(true);
        try {
            setNotices(await adminApi.getNotices());
        } catch (err) {
            showToast("Failed to load notices: " + err.message, "error");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load();
        if (searchParams.get("new") === "1") openModal(null);
    }, []);

    function openModal(notice = null) {
        setEditing(notice);
        setForm({
            title: notice?.title || "",
            faculty: notice?.faculty || "All",
            category: notice?.category || "Notice",
            date: notice?.date || new Date().toISOString().split("T")[0],
            link: notice?.link || "",
            source: notice?.source || "Tribhuvan University",
            description: notice?.description || ""
        });
        setModalOpen(true);
    }

    async function handleSave(e) {
        e.preventDefault();
        setSaving(true);
        try {
            const payload = {
                ...form,
                title: form.title.trim(),
                link: form.link.trim(),
                source: form.source.trim(),
                description: form.description.trim()
            };
            if (editing) {
                await adminApi.updateNotice(editing._id, payload);
                showToast("Notice updated!", "success");
            } else {
                await adminApi.createNotice(payload);
                showToast("Notice published!", "success");
            }
            setModalOpen(false);
            await load();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(id) {
        if (!confirm("Delete this announcement?")) return;
        try {
            await adminApi.deleteNotice(id);
            showToast("Notice deleted", "success");
            await load();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    async function handleDeleteAll() {
        if (!confirm("Delete ALL notices? This cannot be undone.")) return;
        try {
            await adminApi.deleteAllNotices();
            showToast("All notices deleted", "success");
            await load();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    async function handleSync() {
        setSyncing(true);
        try {
            const res = await adminApi.syncTU();
            showToast(`Synced ${res?.details?.noticesSynced || 0} official TU notices.`, "success");
            await load();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            setSyncing(false);
        }
    }

    const q = search.trim().toLowerCase();
    const filtered = notices.filter(n => {
        if (facultyFilter && String(n.faculty || "All").toLowerCase() !== facultyFilter.toLowerCase()) return false;
        if (q && !(n.title.toLowerCase().includes(q) || (n.description || "").toLowerCase().includes(q))) return false;
        return true;
    });

    return (
        <div className="db-card">
            <div className="db-card-header">
                <h2 className="db-card-title">📣 TU News &amp; Faculty Announcements ({filtered.length})</h2>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={handleSync} disabled={syncing}>
                        {syncing ? "Syncing..." : "🔄 Sync Official TU"}
                    </button>
                    <button type="button" className="btn btn-danger btn-sm" onClick={handleDeleteAll}>
                        🗑 Delete All
                    </button>
                    <button type="button" className="btn btn-primary" onClick={() => openModal(null)}>
                        ＋ Post News
                    </button>
                </div>
            </div>

            <div className="filter-bar">
                <select className="form-select" value={facultyFilter} onChange={e => setFacultyFilter(e.target.value)}>
                    <option value="">All Faculties</option>
                    {FACULTIES.map(f => (
                        <option key={f} value={f}>{f === "All" ? "General / All TU" : f}</option>
                    ))}
                </select>
                <input
                    type="search"
                    className="form-input search-input"
                    placeholder="Search news titles..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                />
            </div>

            <div className="table-wrap">
                <table className="db-table">
                    <thead>
                        <tr>
                            <th>Title</th>
                            <th>Faculty</th>
                            <th>Category</th>
                            <th>Date</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={5} className="empty-row">Loading notices...</td></tr>
                        ) : filtered.length > 0 ? (
                            filtered.map((n, idx) => (
                                <tr key={n._id || idx}>
                                    <td>
                                        <strong>{n.title}</strong>
                                        <div style={{ fontSize: "12px", color: "var(--muted)", maxWidth: "460px" }}>
                                            {(n.description || "").slice(0, 130)}
                                        </div>
                                    </td>
                                    <td><span className="badge badge-green">{n.faculty || "All"}</span></td>
                                    <td><span className="badge badge-blue">{n.category || "Notice"}</span></td>
                                    <td>{n.date || "-"}</td>
                                    <td className="actions-cell">
                                        <a href={n.link} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                                            ↗
                                        </a>
                                        {n._id && (
                                            <>
                                                <button type="button" className="btn btn-secondary btn-sm" onClick={() => openModal(n)}>
                                                    Edit
                                                </button>
                                                <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(n._id)}>
                                                    Delete
                                                </button>
                                            </>
                                        )}
                                    </td>
                                </tr>
                            ))
                        ) : (
                            <tr><td colSpan={5} className="empty-row">No notices found.</td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            {modalOpen && (
                <div className="db-modal-backdrop" onClick={e => { if (e.target === e.currentTarget) setModalOpen(false); }}>
                    <div className="db-modal">
                        <div className="db-modal-header">
                            <h3>{editing ? "Edit News / Notice" : "Post TU News / Notice"}</h3>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>✕</button>
                        </div>
                        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
                            <div className="db-modal-body">
                                <div className="form-group">
                                    <label className="form-label">News / Notice Title *</label>
                                    <input
                                        className="form-input"
                                        value={form.title}
                                        onChange={e => setForm({ ...form, title: e.target.value })}
                                        placeholder="e.g. BSc CSIT 3rd Semester Exam Form Open"
                                        required
                                    />
                                </div>
                                <div className="form-grid">
                                    <div className="form-group">
                                        <label className="form-label">Faculty</label>
                                        <select className="form-select" value={form.faculty} onChange={e => setForm({ ...form, faculty: e.target.value })}>
                                            {FACULTIES.map(f => (
                                                <option key={f} value={f}>{f === "All" ? "All Faculties (General TU)" : f}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Category</label>
                                        <select className="form-select" value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>
                                            {CATEGORIES.map(c => (
                                                <option key={c} value={c}>{c}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Date</label>
                                        <input
                                            type="date"
                                            className="form-input"
                                            value={form.date}
                                            onChange={e => setForm({ ...form, date: e.target.value })}
                                        />
                                    </div>
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Official Link / PDF URL *</label>
                                    <input
                                        type="url"
                                        className="form-input"
                                        value={form.link}
                                        onChange={e => setForm({ ...form, link: e.target.value })}
                                        placeholder="https://iost.tu.edu.np/notices/..."
                                        required
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Source</label>
                                    <input
                                        className="form-input"
                                        value={form.source}
                                        onChange={e => setForm({ ...form, source: e.target.value })}
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Short Description *</label>
                                    <textarea
                                        className="form-textarea"
                                        rows={3}
                                        value={form.description}
                                        onChange={e => setForm({ ...form, description: e.target.value })}
                                        placeholder="Brief summary shown on the announcements page..."
                                        required
                                    />
                                </div>
                            </div>
                            <div className="db-modal-footer">
                                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
                                <button type="submit" className="btn btn-primary" disabled={saving}>
                                    {saving ? "Saving..." : editing ? "Update Notice" : "Publish Notice"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function NoticesPage() {
    return (
        <Suspense fallback={<div className="db-card">Loading notices...</div>}>
            <NoticesContent />
        </Suspense>
    );
}
