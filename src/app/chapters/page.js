"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useToast } from "@/components/ToastContext";
import { adminApi, getSiteUrl, slugify } from "@/lib/api";

function ChaptersContent() {
    const searchParams = useSearchParams();
    const { showToast } = useToast();

    const [courses, setCourses] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [selectedCourseId, setSelectedCourseId] = useState("");
    const [selectedSubjectId, setSelectedSubjectId] = useState("");
    const [chapters, setChapters] = useState([]);
    const [editingChapterId, setEditingChapterId] = useState(null);
    const [previewMode, setPreviewMode] = useState(false);
    const [saving, setSaving] = useState(false);

    const [form, setForm] = useState({
        number: 1,
        title: "",
        summary: "",
        content: "",
        pdfUrl: ""
    });
    const [pdfFile, setPdfFile] = useState(null);

    useEffect(() => {
        Promise.all([adminApi.getCourses(), adminApi.getSubjects()])
            .then(([cList, sList]) => {
                setCourses(cList);
                setSubjects(sList);
                const preCourse = searchParams.get("course") || "";
                const preSubject = searchParams.get("subject") || "";
                if (preCourse) setSelectedCourseId(preCourse);
                if (preSubject) setSelectedSubjectId(preSubject);
            })
            .catch(err => showToast("Failed to load subjects: " + err.message, "error"));
    }, []);

    useEffect(() => {
        if (!selectedSubjectId) {
            setChapters([]);
            return;
        }
        adminApi.getChapters(selectedSubjectId)
            .then(list => {
                setChapters(list);
                if (list.length > 0) {
                    selectChapterForEdit(list[0]);
                } else {
                    prepareNewChapter(1);
                }
            })
            .catch(err => showToast("Failed to load chapters: " + err.message, "error"));
    }, [selectedSubjectId]);

    function selectChapterForEdit(ch) {
        setEditingChapterId(ch._id);
        setForm({
            number: ch.number || 1,
            title: ch.title || "",
            summary: ch.summary || "",
            content: ch.content || "",
            pdfUrl: ch.pdfUrl || ""
        });
        setPdfFile(null);
    }

    function prepareNewChapter(nextNum = chapters.length + 1) {
        setEditingChapterId(null);
        setForm({
            number: nextNum,
            title: "",
            summary: "",
            content: "",
            pdfUrl: ""
        });
        setPdfFile(null);
    }

    function insertSnippet(type) {
        const snippets = {
            heading: `\n<h3>Section Heading</h3>\n`,
            para: `\n<p>Write your explanation here...</p>\n`,
            list: `\n<ul>\n  <li><strong>Point 1:</strong> Explanation</li>\n  <li><strong>Point 2:</strong> Explanation</li>\n</ul>\n`,
            code: `\n<pre><code>// Example code\n</code></pre>\n`,
            tip: `\n<p><em>Exam Tip:</em> Important point to remember for TU board exams.</p>\n`
        };
        setForm(prev => ({ ...prev, content: prev.content + (snippets[type] || "") }));
    }

    async function handleSave(e) {
        e.preventDefault();
        if (!selectedSubjectId) return;
        setSaving(true);
        try {
            const fd = new FormData();
            fd.append("number", String(form.number));
            fd.append("title", form.title.trim());
            fd.append("summary", form.summary.trim());
            fd.append("content", form.content);
            fd.append("pdfUrl", form.pdfUrl.trim());
            if (pdfFile) fd.append("pdf", pdfFile);

            const res = editingChapterId
                ? await adminApi.updateChapter(selectedSubjectId, editingChapterId, fd)
                : await adminApi.createChapter(selectedSubjectId, fd);

            showToast(res?.message || "Chapter saved!", "success");
            const updated = res?.chapters || (await adminApi.getChapters(selectedSubjectId));
            setChapters(updated);
            if (res?.chapter) selectChapterForEdit(res.chapter);
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete() {
        if (!editingChapterId || !confirm("Delete this chapter?")) return;
        try {
            const res = await adminApi.deleteChapter(selectedSubjectId, editingChapterId);
            showToast("Chapter deleted", "success");
            const updated = res?.chapters || [];
            setChapters(updated);
            if (updated.length > 0) selectChapterForEdit(updated[0]);
            else prepareNewChapter(1);
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    const filteredSubjects = selectedCourseId
        ? subjects.filter(s => {
              const id = typeof s.courseId === "object" ? s.courseId?._id : s.courseId;
              return String(id) === String(selectedCourseId);
          })
        : subjects;

    const activeSubject = subjects.find(s => String(s._id) === String(selectedSubjectId));
    const activeCourse = courses.find(c => {
        const id = typeof activeSubject?.courseId === "object" ? activeSubject.courseId?._id : activeSubject?.courseId;
        return String(c._id) === String(id);
    });
    const previewHref = activeSubject
        ? `${getSiteUrl()}/courses/${encodeURIComponent(activeCourse?.slug || slugify(activeCourse?.name || "courses"))}/${encodeURIComponent(activeSubject.slug || slugify(activeSubject.name))}`
        : "";

    return (
        <div className="db-card">
            <div className="db-card-header">
                <h2 className="db-card-title">📑 Chapter Content Manager</h2>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                    {previewHref && (
                        <a href={previewHref} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                            👁 Preview on Site
                        </a>
                    )}
                </div>
            </div>

            <div className="filter-bar">
                <select
                    className="form-select"
                    value={selectedCourseId}
                    onChange={e => {
                        setSelectedCourseId(e.target.value);
                        setSelectedSubjectId("");
                    }}
                >
                    <option value="">All Faculties...</option>
                    {courses.map(c => (
                        <option key={c._id} value={c._id}>{c.name}</option>
                    ))}
                </select>

                <select
                    className="form-select"
                    style={{ minWidth: "280px" }}
                    value={selectedSubjectId}
                    onChange={e => setSelectedSubjectId(e.target.value)}
                >
                    <option value="">Select Subject...</option>
                    {filteredSubjects.map(s => (
                        <option key={s._id} value={s._id}>
                            Sem/Yr {s.level}: {s.name} {s.code ? `(${s.code})` : ""}
                        </option>
                    ))}
                </select>

                <button
                    type="button"
                    className="btn btn-primary"
                    disabled={!selectedSubjectId}
                    onClick={() => prepareNewChapter(chapters.length + 1)}
                >
                    ＋ Add Chapter
                </button>
            </div>

            <div className="chapters-layout">
                <div>
                    <div style={{ fontSize: "12px", fontWeight: 700, color: "var(--muted)", textTransform: "uppercase", marginBottom: "8px" }}>
                        Chapters List ({chapters.length})
                    </div>
                    {!selectedSubjectId ? (
                        <div className="empty-row" style={{ background: "var(--bg)", borderRadius: "8px", border: "1px dashed var(--line-strong)" }}>
                            Select a faculty and subject above to manage chapters.
                        </div>
                    ) : chapters.length === 0 ? (
                        <div className="empty-row" style={{ background: "var(--bg)", borderRadius: "8px", border: "1px dashed var(--line-strong)" }}>
                            No chapters yet. Add Chapter 1 using the editor →
                        </div>
                    ) : (
                        chapters.map(ch => (
                            <button
                                key={ch._id}
                                type="button"
                                className={`chapter-item${editingChapterId === ch._id ? " active" : ""}`}
                                onClick={() => selectChapterForEdit(ch)}
                            >
                                <div>
                                    <strong>Chapter {ch.number}: {ch.title}</strong>
                                    {ch.summary && <small>{ch.summary}</small>}
                                    {ch.pdfUrl && <small style={{ color: "var(--info)" }}>📎 PDF attached</small>}
                                </div>
                                <span style={{ color: "var(--subtle)" }}>›</span>
                            </button>
                        ))
                    )}
                </div>

                <div className="editor-panel">
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px", gap: "10px", flexWrap: "wrap" }}>
                        <h3 style={{ margin: 0, fontSize: "15.5px" }}>
                            {editingChapterId ? `Edit Chapter ${form.number}: ${form.title}` : "Add New Chapter"}
                        </h3>
                        <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => setPreviewMode(m => !m)}
                        >
                            {previewMode ? "✏ Edit HTML" : "👁 Live Preview"}
                        </button>
                    </div>

                    <form onSubmit={handleSave}>
                        <div className="form-grid">
                            <div className="form-group">
                                <label className="form-label">Chapter Number</label>
                                <input
                                    type="number"
                                    min={1}
                                    className="form-input"
                                    value={form.number}
                                    onChange={e => setForm({ ...form, number: Number(e.target.value) })}
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Chapter Title *</label>
                                <input
                                    className="form-input"
                                    value={form.title}
                                    onChange={e => setForm({ ...form, title: e.target.value })}
                                    placeholder="e.g. Stack and Queue"
                                    required
                                />
                            </div>
                        </div>

                        <div className="form-group">
                            <label className="form-label">Short Summary</label>
                            <input
                                className="form-input"
                                value={form.summary}
                                onChange={e => setForm({ ...form, summary: e.target.value })}
                                placeholder="Brief overview shown below the chapter title"
                            />
                        </div>

                        <div className="form-group">
                            <label className="form-label">Chapter Content</label>
                            {!previewMode ? (
                                <>
                                    <div className="editor-toolbar">
                                        <button type="button" onClick={() => insertSnippet("heading")}>+ Heading</button>
                                        <button type="button" onClick={() => insertSnippet("para")}>+ Paragraph</button>
                                        <button type="button" onClick={() => insertSnippet("list")}>+ Bullet List</button>
                                        <button type="button" onClick={() => insertSnippet("code")}>+ Code Block</button>
                                        <button type="button" onClick={() => insertSnippet("tip")}>+ Exam Tip</button>
                                    </div>
                                    <textarea
                                        className="form-textarea"
                                        rows={11}
                                        value={form.content}
                                        onChange={e => setForm({ ...form, content: e.target.value })}
                                        placeholder="Write clear chapter notes, definitions, formulas, examples..."
                                    />
                                </>
                            ) : (
                                <div
                                    style={{
                                        background: "var(--surface)",
                                        border: "1px solid var(--line)",
                                        borderRadius: "8px",
                                        padding: "16px 20px",
                                        minHeight: "220px",
                                        lineHeight: 1.75
                                    }}
                                    dangerouslySetInnerHTML={{
                                        __html: form.content || "<p style='color:var(--muted)'>Nothing written yet.</p>"
                                    }}
                                />
                            )}
                        </div>

                        <div className="form-grid">
                            <div className="form-group">
                                <label className="form-label">Chapter PDF URL (Optional)</label>
                                <input
                                    type="url"
                                    className="form-input"
                                    value={form.pdfUrl}
                                    onChange={e => setForm({ ...form, pdfUrl: e.target.value })}
                                    placeholder="https://..."
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Or Upload Chapter PDF (Optional)</label>
                                <input
                                    type="file"
                                    accept=".pdf"
                                    className="form-input"
                                    onChange={e => setPdfFile(e.target.files?.[0] || null)}
                                />
                            </div>
                        </div>

                        <div style={{ display: "flex", gap: "10px", marginTop: "12px" }}>
                            <button type="submit" className="btn btn-primary" disabled={!selectedSubjectId || saving}>
                                {saving ? "Saving..." : "✓ Save Chapter"}
                            </button>
                            {editingChapterId && (
                                <button type="button" className="btn btn-danger" onClick={handleDelete}>
                                    🗑 Delete Chapter
                                </button>
                            )}
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
}

export default function ChaptersPage() {
    return (
        <Suspense fallback={<div className="db-card">Loading chapters manager...</div>}>
            <ChaptersContent />
        </Suspense>
    );
}
