"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useToast } from "@/components/ToastContext";
import { adminApi, slugify } from "@/lib/api";

function SubjectsContent() {
    const searchParams = useSearchParams();
    const { showToast } = useToast();

    const [courses, setCourses] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [loading, setLoading] = useState(true);
    const [courseFilter, setCourseFilter] = useState("");
    const [levelFilter, setLevelFilter] = useState("");
    const [search, setSearch] = useState("");

    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState({
        courseId: "",
        level: 1,
        name: "",
        code: "",
        description: ""
    });

    async function load() {
        setLoading(true);
        try {
            const [cList, sList] = await Promise.all([adminApi.getCourses(), adminApi.getSubjects()]);
            setCourses(cList);
            setSubjects(sList);
        } catch (err) {
            showToast("Failed to load subjects: " + err.message, "error");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load().then(() => {
            if (searchParams.get("new") === "1") openModal(null);
        });
    }, []);

    function openModal(subject = null) {
        setEditing(subject);
        const defaultCourseId =
            (typeof subject?.courseId === "object" ? subject.courseId?._id : subject?.courseId) ||
            courseFilter ||
            courses[0]?._id ||
            "";
        setForm({
            courseId: defaultCourseId,
            level: subject?.level || 1,
            name: subject?.name || "",
            code: subject?.code || "",
            description: subject?.description || ""
        });
        setModalOpen(true);
    }

    async function handleSave(e) {
        e.preventDefault();
        setSaving(true);
        try {
            const payload = {
                courseId: form.courseId,
                level: Number(form.level),
                name: form.name.trim(),
                code: form.code.trim(),
                description: form.description.trim()
            };
            if (editing) {
                await adminApi.updateSubject(editing._id, payload);
                showToast("Subject updated!", "success");
            } else {
                await adminApi.createSubject(payload);
                showToast("Subject added!", "success");
            }
            setModalOpen(false);
            await load();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(subject) {
        if (!confirm(`Delete subject "${subject.name}" and all its chapters?`)) return;
        try {
            await adminApi.deleteSubject(subject._id);
            showToast("Subject deleted", "success");
            await load();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    function getCourseName(ref) {
        if (!ref) return "-";
        if (typeof ref === "object" && ref.name) return ref.name;
        return courses.find(c => String(c._id) === String(ref))?.name || "-";
    }

    const q = search.trim().toLowerCase();
    const filtered = subjects.filter(s => {
        const cId = typeof s.courseId === "object" ? s.courseId?._id : s.courseId;
        if (courseFilter && String(cId) !== String(courseFilter)) return false;
        if (levelFilter && Number(s.level) !== Number(levelFilter)) return false;
        if (q && !(s.name.toLowerCase().includes(q) || (s.code || "").toLowerCase().includes(q))) return false;
        return true;
    });

    return (
        <div className="db-card">
            <div className="db-card-header">
                <h2 className="db-card-title">Manage Subjects ({filtered.length})</h2>
                <button type="button" className="btn btn-primary" onClick={() => openModal(null)}>
                    Add Subject
                </button>
            </div>

            <div className="filter-bar">
                <select className="form-select" value={courseFilter} onChange={e => setCourseFilter(e.target.value)}>
                    <option value="">All Faculties</option>
                    {courses.map(c => (
                        <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                </select>

                <select className="form-select" value={levelFilter} onChange={e => setLevelFilter(e.target.value)}>
                    <option value="">All Semesters / Years</option>
                    {[1, 2, 3, 4, 5, 6, 7, 8].map(n => (
                        <option key={n} value={String(n)}>Level {n}</option>
                    ))}
                </select>

                <input
                    type="search"
                    className="form-input search-input"
                    placeholder="Search by subject name or code..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                />
            </div>

            <div className="table-wrap">
                <table className="db-table">
                    <thead>
                        <tr>
                            <th>Subject</th>
                            <th>Code</th>
                            <th>Faculty</th>
                            <th>Level</th>
                            <th>Chapters</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={6} className="empty-row">Loading subjects...</td></tr>
                        ) : filtered.length > 0 ? (
                            filtered.map(s => {
                                const cId = typeof s.courseId === "object" ? s.courseId?._id : s.courseId;
                                const chCount = Array.isArray(s.chapters) ? s.chapters.length : 0;
                                return (
                                    <tr key={s._id}>
                                        <td>
                                            <strong>{s.name}</strong><br />
                                            <span className="slug-preview">{s.slug || slugify(s.name)}</span>
                                        </td>
                                        <td>{s.code || "-"}</td>
                                        <td><span className="badge badge-green">{getCourseName(s.courseId)}</span></td>
                                        <td><span className="badge badge-amber">Sem/Yr {s.level}</span></td>
                                        <td>
                                            <span className={`badge ${chCount > 0 ? "badge-blue" : "badge-gray"}`}>
                                                {chCount} ch
                                            </span>
                                        </td>
                                        <td className="actions-cell">
                                            <Link
                                                href={`/chapters?course=${encodeURIComponent(cId || "")}&subject=${encodeURIComponent(s._id)}`}
                                                className="btn btn-blue btn-sm"
                                            >
                                                Chapters
                                            </Link>
                                            <Link
                                                href={`/syllabus?course=${encodeURIComponent(cId || "")}&subject=${encodeURIComponent(s._id)}`}
                                                className="btn btn-secondary btn-sm"
                                            >
                                                Syllabus
                                            </Link>
                                            <Link
                                                href={`/question-banks?course=${encodeURIComponent(cId || "")}&subject=${encodeURIComponent(s._id)}`}
                                                className="btn btn-secondary btn-sm"
                                            >
                                                Question Banks
                                            </Link>
                                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => openModal(s)}>
                                                Edit
                                            </button>
                                            <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(s)}>
                                                Delete
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })
                        ) : (
                            <tr><td colSpan={6} className="empty-row">No subjects match your filters.</td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            {modalOpen && (
                <div className="db-modal-backdrop" onClick={e => { if (e.target === e.currentTarget) setModalOpen(false); }}>
                    <div className="db-modal">
                        <div className="db-modal-header">
                            <h3>{editing ? "Edit Subject" : "Add New Subject"}</h3>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>✕</button>
                        </div>
                        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
                            <div className="db-modal-body">
                                <div className="form-grid">
                                    <div className="form-group">
                                        <label className="form-label">Faculty / Course *</label>
                                        <select
                                            className="form-select"
                                            value={form.courseId || courses[0]?._id || ""}
                                            onChange={e => setForm({ ...form, courseId: e.target.value })}
                                            required
                                        >
                                            {courses.map(c => (
                                                <option key={c._id} value={c._id}>{c.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Semester / Year *</label>
                                        <select
                                            className="form-select"
                                            value={form.level}
                                            onChange={e => setForm({ ...form, level: Number(e.target.value) })}
                                            required
                                        >
                                            {[1, 2, 3, 4, 5, 6, 7, 8].map(n => (
                                                <option key={n} value={n}>Level {n} (Sem/Yr {n})</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="form-grid">
                                    <div className="form-group">
                                        <label className="form-label">Subject Name *</label>
                                        <input
                                            className="form-input"
                                            value={form.name}
                                            onChange={e => setForm({ ...form, name: e.target.value })}
                                            placeholder="e.g. Data Structures and Algorithms"
                                            required
                                        />
                                        <span className="form-hint">
                                            Slug: <span className="slug-preview">{slugify(form.name)}</span>
                                        </span>
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Subject Code</label>
                                        <input
                                            className="form-input"
                                            value={form.code}
                                            onChange={e => setForm({ ...form, code: e.target.value })}
                                            placeholder="e.g. CSC206"
                                        />
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label className="form-label">Short Description</label>
                                    <textarea
                                        className="form-textarea"
                                        rows={3}
                                        value={form.description}
                                        onChange={e => setForm({ ...form, description: e.target.value })}
                                        placeholder="Brief overview of the subject..."
                                    />
                                </div>
                            </div>
                            <div className="db-modal-footer">
                                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
                                <button type="submit" className="btn btn-primary" disabled={saving}>
                                    {saving ? "Saving..." : editing ? "Update Subject" : "Create Subject"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}

export default function SubjectsPage() {
    return (
        <Suspense fallback={<div className="db-card">Loading...</div>}>
            <SubjectsContent />
        </Suspense>
    );
}
