"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useToast } from "@/components/ToastContext";
import { adminApi, slugify } from "@/lib/api";

function CoursesContent() {
    const searchParams = useSearchParams();
    const { showToast } = useToast();

    const [courses, setCourses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState("");
    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);

    const [form, setForm] = useState({
        name: "",
        icon: "🎓",
        subtitle: "",
        structureType: "semester",
        description: ""
    });

    async function load() {
        setLoading(true);
        try {
            setCourses(await adminApi.getCourses());
        } catch (err) {
            showToast("Failed to load courses: " + err.message, "error");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load();
        if (searchParams.get("new") === "1") {
            openModal(null);
        }
    }, []);

    function openModal(course = null) {
        setEditing(course);
        setForm({
            name: course?.name || "",
            icon: course?.icon || "🎓",
            subtitle: course?.subtitle || "",
            structureType: course?.structureType || "semester",
            description: course?.description || ""
        });
        setModalOpen(true);
    }

    async function handleSave(e) {
        e.preventDefault();
        setSaving(true);
        try {
            const payload = {
                name: form.name.trim(),
                icon: form.icon.trim() || "🎓",
                subtitle: form.subtitle.trim(),
                structureType: form.structureType,
                description: form.description.trim()
            };
            if (editing) {
                await adminApi.updateCourse(editing._id, payload);
                showToast("Faculty updated!", "success");
            } else {
                await adminApi.createCourse(payload);
                showToast("Faculty created!", "success");
            }
            setModalOpen(false);
            await load();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(course) {
        if (!confirm(`Delete faculty "${course.name}"?`)) return;
        try {
            await adminApi.deleteCourse(course._id);
            showToast("Faculty deleted", "success");
            await load();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    const q = search.trim().toLowerCase();
    const filtered = courses.filter(
        c => !q || c.name.toLowerCase().includes(q) || (c.subtitle || "").toLowerCase().includes(q)
    );

    return (
        <div className="db-card">
            <div className="db-card-header">
                <h2 className="db-card-title">🎓 All Faculties &amp; Courses ({filtered.length})</h2>
                <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
                    <input
                        type="search"
                        className="form-input"
                        style={{ width: "220px" }}
                        placeholder="Search faculty..."
                        value={search}
                        onChange={e => setSearch(e.target.value)}
                    />
                    <button type="button" className="btn btn-primary" onClick={() => openModal(null)}>
                        ＋ Add Faculty
                    </button>
                </div>
            </div>

            <div className="table-wrap">
                <table className="db-table">
                    <thead>
                        <tr>
                            <th>Icon</th>
                            <th>Name</th>
                            <th>Slug</th>
                            <th>Full Title</th>
                            <th>System</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={6} className="empty-row">Loading faculties...</td></tr>
                        ) : filtered.length > 0 ? (
                            filtered.map(c => (
                                <tr key={c._id}>
                                    <td style={{ fontSize: "20px" }}>{c.icon || "🎓"}</td>
                                    <td><strong>{c.name}</strong></td>
                                    <td><span className="slug-preview">{c.slug || slugify(c.name)}</span></td>
                                    <td>{c.subtitle}</td>
                                    <td>
                                        <span className={`badge ${c.structureType === "yearly" ? "badge-amber" : "badge-blue"}`}>
                                            {c.structureType}
                                        </span>
                                    </td>
                                    <td className="actions-cell">
                                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openModal(c)}>
                                            Edit
                                        </button>
                                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(c)}>
                                            Delete
                                        </button>
                                    </td>
                                </tr>
                            ))
                        ) : (
                            <tr><td colSpan={6} className="empty-row">No faculties found.</td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            {modalOpen && (
                <div className="db-modal-backdrop" onClick={e => { if (e.target === e.currentTarget) setModalOpen(false); }}>
                    <div className="db-modal">
                        <div className="db-modal-header">
                            <h3>{editing ? "Edit Faculty / Course" : "Add New Faculty / Course"}</h3>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>✕</button>
                        </div>
                        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
                            <div className="db-modal-body">
                                <div className="form-grid">
                                    <div className="form-group">
                                        <label className="form-label">Faculty / Course Name *</label>
                                        <input
                                            className="form-input"
                                            value={form.name}
                                            onChange={e => setForm({ ...form, name: e.target.value })}
                                            placeholder="e.g. BSc CSIT, BCA, BBA"
                                            required
                                        />
                                        <span className="form-hint">
                                            Slug: <span className="slug-preview">{slugify(form.name)}</span>
                                        </span>
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Icon (Emoji)</label>
                                        <input
                                            className="form-input"
                                            value={form.icon}
                                            onChange={e => setForm({ ...form, icon: e.target.value })}
                                            placeholder="🎓"
                                        />
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label className="form-label">Full Name / Subtitle *</label>
                                    <input
                                        className="form-input"
                                        value={form.subtitle}
                                        onChange={e => setForm({ ...form, subtitle: e.target.value })}
                                        placeholder="e.g. Bachelor of Science in CS & IT"
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label className="form-label">System Structure *</label>
                                    <select
                                        className="form-select"
                                        value={form.structureType}
                                        onChange={e => setForm({ ...form, structureType: e.target.value })}
                                    >
                                        <option value="semester">Semester System (8 Semesters)</option>
                                        <option value="yearly">Yearly System (4 Years)</option>
                                    </select>
                                </div>

                                <div className="form-group">
                                    <label className="form-label">Description *</label>
                                    <textarea
                                        className="form-textarea"
                                        rows={3}
                                        value={form.description}
                                        onChange={e => setForm({ ...form, description: e.target.value })}
                                        placeholder="Short overview of this faculty..."
                                        required
                                    />
                                </div>
                            </div>
                            <div className="db-modal-footer">
                                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
                                <button type="submit" className="btn btn-primary" disabled={saving}>
                                    {saving ? "Saving..." : editing ? "Update Faculty" : "Create Faculty"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function CoursesPage() {
    return (
        <Suspense fallback={<div className="db-card">Loading...</div>}>
            <CoursesContent />
        </Suspense>
    );
}
