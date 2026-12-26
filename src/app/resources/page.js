"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import PdfModal from "@/components/PdfModal";
import { useToast } from "@/components/ToastContext";
import { adminApi } from "@/lib/api";

const TYPE_TABS = [
    { key: "", label: "All Types" },
    { key: "syllabus", label: "Syllabus" },
    { key: "notes", label: "Notes" },
    { key: "old_questions", label: "Old Questions" },
    { key: "papers", label: "Board Papers" }
];

function TypeBadge({ type }) {
    const map = {
        syllabus: ["badge-green", "Syllabus"],
        notes: ["badge-blue", "Notes"],
        old_questions: ["badge-purple", "Old Questions"],
        papers: ["badge-amber", "Board Paper"]
    };
    const [cls, label] = map[type] || ["badge-gray", type || "PDF"];
    return <span className={`badge ${cls}`}>{label}</span>;
}

function ResourcesContent() {
    const searchParams = useSearchParams();
    const { showToast } = useToast();

    const [courses, setCourses] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [resources, setResources] = useState([]);
    const [loading, setLoading] = useState(true);

    const [typeFilter, setTypeFilter] = useState("");
    const [courseFilter, setCourseFilter] = useState("");
    const [search, setSearch] = useState("");

    const [modalOpen, setModalOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [saving, setSaving] = useState(false);
    const [pdfPreview, setPdfPreview] = useState(null);

    const [form, setForm] = useState({
        courseId: "",
        subjectId: "",
        type: "notes",
        level: 1,
        year: "",
        title: "",
        description: "",
        filePath: ""
    });
    const [file, setFile] = useState(null);

    async function load() {
        setLoading(true);
        try {
            const [cList, sList, rList] = await Promise.all([
                adminApi.getCourses(),
                adminApi.getSubjects(),
                adminApi.getResources()
            ]);
            setCourses(cList);
            setSubjects(sList);
            setResources(rList);
            return { cList, sList };
        } catch (err) {
            showToast("Failed to load resources: " + err.message, "error");
            return { cList: [], sList: [] };
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load().then(({ cList, sList }) => {
            if (searchParams.get("new") === "1") {
                openModal(null, cList, sList);
            }
        });
    }, []);

    function subjectsForCourse(cid, list = subjects) {
        return list.filter(s => {
            const id = typeof s.courseId === "object" ? s.courseId?._id : s.courseId;
            return String(id) === String(cid);
        });
    }

    function openModal(res = null, cList = courses, sList = subjects) {
        setEditing(res);
        const defaultCourse =
            (typeof res?.courseId === "object" ? res.courseId?._id : res?.courseId) ||
            courseFilter ||
            cList[0]?._id ||
            "";
        const matchingSubs = subjectsForCourse(defaultCourse, sList);
        const defaultSub =
            (typeof res?.subjectId === "object" ? res.subjectId?._id : res?.subjectId) ||
            matchingSubs[0]?._id ||
            "";
        const matchedSubObj = matchingSubs.find(s => String(s._id) === String(defaultSub));

        setForm({
            courseId: defaultCourse,
            subjectId: defaultSub,
            type: res?.type || "notes",
            level: res?.level || matchedSubObj?.level || 1,
            year: res?.year || "",
            title: res?.title || "",
            description: res?.description || "",
            filePath: res?.isExternal ? res.filePath : ""
        });
        setFile(null);
        setModalOpen(true);
    }

    async function handleSave(e) {
        e.preventDefault();
        if (!editing && !file && !form.filePath.trim()) {
            showToast("Please upload a PDF file OR paste an external TU PDF URL.", "error");
            return;
        }
        setSaving(true);
        try {
            const fd = new FormData();
            if (!editing) {
                fd.append("courseId", form.courseId);
                fd.append("subjectId", form.subjectId);
            }
            fd.append("type", form.type);
            fd.append("level", String(form.level));
            fd.append("year", form.year.trim());
            fd.append("title", form.title.trim());
            fd.append("description", form.description.trim());
            if (file) fd.append("file", file);
            else if (form.filePath.trim()) fd.append("filePath", form.filePath.trim());

            if (editing) {
                await adminApi.updateResource(editing._id, fd);
                showToast("Resource updated!", "success");
            } else {
                await adminApi.createResource(fd);
                showToast("PDF resource saved!", "success");
            }
            setModalOpen(false);
            await load();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(res) {
        if (!confirm(`Delete "${res.title}" permanently?`)) return;
        try {
            await adminApi.deleteResource(res._id);
            showToast("Resource deleted", "success");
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

    function getSubjectName(ref) {
        if (!ref) return "-";
        if (typeof ref === "object" && ref.name) return ref.name;
        return subjects.find(s => String(s._id) === String(ref))?.name || "-";
    }

    const q = search.trim().toLowerCase();
    const filtered = resources.filter(r => {
        if (typeFilter && r.type !== typeFilter) return false;
        const cId = typeof r.courseId === "object" ? r.courseId?._id : r.courseId;
        if (courseFilter && String(cId) !== String(courseFilter)) return false;
        const sName = getSubjectName(r.subjectId).toLowerCase();
        if (q && !(r.title.toLowerCase().includes(q) || sName.includes(q))) return false;
        return true;
    });

    const modalSubjects = subjectsForCourse(form.courseId);

    return (
        <div className="db-card">
            <div className="db-card-header">
                <h2 className="db-card-title">📄 Notes, Syllabus, Old Questions &amp; Board Papers ({filtered.length})</h2>
                <button type="button" className="btn btn-primary" onClick={() => openModal(null)}>
                    ＋ Add PDF Resource
                </button>
            </div>

            <div className="sub-tabs">
                {TYPE_TABS.map(t => (
                    <button
                        key={t.key}
                        type="button"
                        className={`sub-tab${typeFilter === t.key ? " active" : ""}`}
                        onClick={() => setTypeFilter(t.key)}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            <div className="filter-bar">
                <select className="form-select" value={courseFilter} onChange={e => setCourseFilter(e.target.value)}>
                    <option value="">All Faculties</option>
                    {courses.map(c => (
                        <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                </select>
                <input
                    type="search"
                    className="form-input search-input"
                    placeholder="Search by document title or subject..."
                    value={search}
                    onChange={e => setSearch(e.target.value)}
                />
            </div>

            <div className="table-wrap">
                <table className="db-table">
                    <thead>
                        <tr>
                            <th>Title</th>
                            <th>Type</th>
                            <th>Faculty / Subject</th>
                            <th>Level</th>
                            <th>Source</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={6} className="empty-row">Loading resources...</td></tr>
                        ) : filtered.length > 0 ? (
                            filtered.map(r => (
                                <tr key={r._id}>
                                    <td>
                                        <strong>{r.title}</strong>
                                        {r.year && <span className="badge badge-gray" style={{ marginLeft: "6px" }}>{r.year}</span>}
                                        {r.contributorName && (
                                            <div style={{ fontSize: "12px", color: "var(--muted)" }}>By {r.contributorName}</div>
                                        )}
                                    </td>
                                    <td><TypeBadge type={r.type} /></td>
                                    <td>
                                        <span className="badge badge-green">{getCourseName(r.courseId)}</span>
                                        <div style={{ fontSize: "12px", color: "var(--muted)", marginTop: "3px" }}>
                                            {getSubjectName(r.subjectId)}
                                        </div>
                                    </td>
                                    <td>Level {r.level}</td>
                                    <td>
                                        <span className="badge badge-gray">{r.source || (r.isExternal ? "TU Official" : "Admin")}</span>
                                    </td>
                                    <td className="actions-cell">
                                        <button
                                            type="button"
                                            className="btn btn-blue btn-sm"
                                            onClick={() => setPdfPreview({ title: r.title, url: r.filePath })}
                                        >
                                            👁 PDF
                                        </button>
                                        <button type="button" className="btn btn-secondary btn-sm" onClick={() => openModal(r)}>
                                            Edit
                                        </button>
                                        <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(r)}>
                                            Delete
                                        </button>
                                    </td>
                                </tr>
                            ))
                        ) : (
                            <tr>
                                <td colSpan={6} className="empty-row">
                                    No PDF resources found. Click &quot;Add PDF Resource&quot; to upload one.
                                </td>
                            </tr>
                        )}
                    </tbody>
                </table>
            </div>

            {modalOpen && (
                <div className="db-modal-backdrop" onClick={e => { if (e.target === e.currentTarget) setModalOpen(false); }}>
                    <div className="db-modal">
                        <div className="db-modal-header">
                            <h3>{editing ? "Edit PDF Resource" : "Add PDF Resource"}</h3>
                            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setModalOpen(false)}>✕</button>
                        </div>
                        <form onSubmit={handleSave} style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
                            <div className="db-modal-body">
                                <div className="form-grid">
                                    <div className="form-group">
                                        <label className="form-label">Faculty / Course *</label>
                                        <select
                                            className="form-select"
                                            disabled={Boolean(editing)}
                                            value={form.courseId}
                                            onChange={e => {
                                                const cid = e.target.value;
                                                const subs = subjectsForCourse(cid);
                                                setForm({
                                                    ...form,
                                                    courseId: cid,
                                                    subjectId: subs[0]?._id || "",
                                                    level: subs[0]?.level || 1
                                                });
                                            }}
                                            required
                                        >
                                            {courses.map(c => (
                                                <option key={c._id} value={c._id}>{c.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Subject *</label>
                                        <select
                                            className="form-select"
                                            disabled={Boolean(editing)}
                                            value={form.subjectId}
                                            onChange={e => {
                                                const sid = e.target.value;
                                                const sub = modalSubjects.find(s => String(s._id) === String(sid));
                                                setForm({
                                                    ...form,
                                                    subjectId: sid,
                                                    level: sub?.level || form.level
                                                });
                                            }}
                                            required
                                        >
                                            {modalSubjects.length === 0 ? (
                                                <option value="">No subjects in this faculty</option>
                                            ) : (
                                                modalSubjects.map(s => (
                                                    <option key={s._id} value={s._id}>
                                                        Sem/Yr {s.level}: {s.name}
                                                    </option>
                                                ))
                                            )}
                                        </select>
                                    </div>
                                </div>

                                <div className="form-grid">
                                    <div className="form-group">
                                        <label className="form-label">Resource Type *</label>
                                        <select
                                            className="form-select"
                                            value={form.type}
                                            onChange={e => setForm({ ...form, type: e.target.value })}
                                            required
                                        >
                                            <option value="syllabus">Syllabus (PDF)</option>
                                            <option value="notes">Notes (PDF)</option>
                                            <option value="old_questions">Old Questions (PDF)</option>
                                            <option value="papers">Board Paper (PDF)</option>
                                        </select>
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Level (Sem / Year) *</label>
                                        <input
                                            type="number"
                                            min={1}
                                            max={8}
                                            className="form-input"
                                            value={form.level}
                                            onChange={e => setForm({ ...form, level: Number(e.target.value) })}
                                            required
                                        />
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">Exam Year (Optional)</label>
                                        <input
                                            className="form-input"
                                            value={form.year}
                                            onChange={e => setForm({ ...form, year: e.target.value })}
                                            placeholder="e.g. 2081"
                                        />
                                    </div>
                                </div>

                                <div className="form-group">
                                    <label className="form-label">Document Title *</label>
                                    <input
                                        className="form-input"
                                        value={form.title}
                                        onChange={e => setForm({ ...form, title: e.target.value })}
                                        placeholder="e.g. DSA Official Syllabus / Chapter 1 Notes"
                                        required
                                    />
                                </div>

                                <div className="form-group">
                                    <label className="form-label">Description (Optional)</label>
                                    <input
                                        className="form-input"
                                        value={form.description}
                                        onChange={e => setForm({ ...form, description: e.target.value })}
                                        placeholder="Short note about this PDF"
                                    />
                                </div>

                                <div className="form-grid">
                                    <div className="form-group">
                                        <label className="form-label">Upload PDF File</label>
                                        <input
                                            type="file"
                                            accept=".pdf"
                                            className="form-input"
                                            onChange={e => setFile(e.target.files?.[0] || null)}
                                        />
                                        <span className="form-hint">Max 15 MB. Valid PDF only.</span>
                                    </div>
                                    <div className="form-group">
                                        <label className="form-label">OR External TU PDF URL</label>
                                        <input
                                            type="url"
                                            className="form-input"
                                            value={form.filePath}
                                            onChange={e => setForm({ ...form, filePath: e.target.value })}
                                            placeholder="https://portal.tu.edu.np/downloads/...pdf"
                                        />
                                    </div>
                                </div>
                            </div>
                            <div className="db-modal-footer">
                                <button type="button" className="btn btn-secondary" onClick={() => setModalOpen(false)}>Cancel</button>
                                <button type="submit" className="btn btn-primary" disabled={saving}>
                                    {saving ? "Uploading..." : editing ? "Update Resource" : "Upload & Save"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            <PdfModal pdf={pdfPreview} onClose={() => setPdfPreview(null)} />
        </div>
    );
}

export default function ResourcesPage() {
    return (
        <Suspense fallback={<div className="db-card">Loading resources...</div>}>
            <ResourcesContent />
        </Suspense>
    );
}
