"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useToast } from "@/components/ToastContext";
import { adminApi, getSiteUrl, slugify } from "@/lib/api";

const EMPTY_SYLLABUS = {
    university: "Tribhuvan University",
    faculty: "",
    program: "",
    natureOfCourse: "",
    fullMarks: "",
    passMarks: "",
    creditHours: "",
    courseDescription: "",
    courseObjective: "",
    units: [],
    labWorks: "",
    textBooks: ""
};

function SyllabusContent() {
    const searchParams = useSearchParams();
    const { showToast } = useToast();

    const [courses, setCourses] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [selectedCourseId, setSelectedCourseId] = useState("");
    const [selectedSubjectId, setSelectedSubjectId] = useState("");
    const [loadingSyllabus, setLoadingSyllabus] = useState(false);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState(EMPTY_SYLLABUS);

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
            setForm(EMPTY_SYLLABUS);
            return;
        }
        setLoadingSyllabus(true);
        adminApi.getSyllabus(selectedSubjectId)
            .then(syl => {
                const subj = subjects.find(s => String(s._id) === String(selectedSubjectId));
                const crs = courses.find(c =>
                    String(c._id) === String(typeof subj?.courseId === "object" ? subj?.courseId?._id : subj?.courseId)
                );
                setForm({
                    university: syl?.university || "Tribhuvan University",
                    faculty: syl?.faculty || "",
                    program: syl?.program || crs?.subtitle || crs?.name || "",
                    natureOfCourse: syl?.natureOfCourse || "",
                    fullMarks: syl?.fullMarks || "",
                    passMarks: syl?.passMarks || "",
                    creditHours: syl?.creditHours || "",
                    courseDescription: syl?.courseDescription || "",
                    courseObjective: syl?.courseObjective || "",
                    units: Array.isArray(syl?.units) ? syl.units.map((u, i) => ({
                        unitNumber: u.unitNumber || i + 1,
                        title: u.title || "",
                        hours: u.hours || "",
                        content: u.content || ""
                    })) : [],
                    labWorks: syl?.labWorks || "",
                    textBooks: syl?.textBooks || ""
                });
            })
            .catch(err => showToast("Failed to load syllabus: " + err.message, "error"))
            .finally(() => setLoadingSyllabus(false));
    }, [selectedSubjectId]);

    function addUnit() {
        setForm(prev => ({
            ...prev,
            units: [
                ...prev.units,
                {
                    unitNumber: prev.units.length + 1,
                    title: "",
                    hours: "",
                    content: ""
                }
            ]
        }));
    }

    function updateUnit(idx, field, value) {
        setForm(prev => ({
            ...prev,
            units: prev.units.map((u, i) => (i === idx ? { ...u, [field]: value } : u))
        }));
    }

    function removeUnit(idx) {
        setForm(prev => ({
            ...prev,
            units: prev.units
                .filter((_, i) => i !== idx)
                .map((u, i) => ({ ...u, unitNumber: i + 1 }))
        }));
    }

    async function handleSave(e) {
        e.preventDefault();
        if (!selectedSubjectId) return;
        setSaving(true);
        try {
            const payload = {
                ...form,
                units: form.units
                    .filter(u => String(u.title || "").trim())
                    .map((u, i) => ({
                        unitNumber: Number(u.unitNumber) || i + 1,
                        title: String(u.title || "").trim(),
                        hours: String(u.hours || "").trim(),
                        content: String(u.content || "").trim()
                    }))
            };
            const res = await adminApi.updateSyllabus(selectedSubjectId, payload);
            showToast(res?.message || "Syllabus saved!", "success");
            if (res?.syllabus) {
                setForm(prev => ({ ...prev, ...res.syllabus }));
            }
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            setSaving(false);
        }
    }

    const filteredSubjects = subjects.filter(s => {
        if (!selectedCourseId) return true;
        const cId = typeof s.courseId === "object" ? s.courseId?._id : s.courseId;
        return String(cId) === String(selectedCourseId);
    });

    const selectedSubject = subjects.find(s => String(s._id) === String(selectedSubjectId));
    const selectedCourse = courses.find(c =>
        String(c._id) === String(typeof selectedSubject?.courseId === "object" ? selectedSubject?.courseId?._id : selectedSubject?.courseId)
    );

    return (
        <>
            <div className="db-card">
                <div className="db-card-header">
                    <h2 className="db-card-title">Select Subject to Edit Syllabus</h2>
                    {selectedSubject && (
                        <a
                            href={`${getSiteUrl()}/courses/${encodeURIComponent(selectedCourse?.slug || slugify(selectedCourse?.name || "courses"))}/${encodeURIComponent(selectedSubject.slug || slugify(selectedSubject.name))}?tab=syllabus`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="btn btn-secondary btn-sm"
                        >
                            View on Site ↗
                        </a>
                    )}
                </div>

                <div className="filter-bar" style={{ marginBottom: 0 }}>
                    <select
                        className="form-select"
                        value={selectedCourseId}
                        onChange={e => {
                            setSelectedCourseId(e.target.value);
                            setSelectedSubjectId("");
                        }}
                    >
                        <option value="">All Faculties</option>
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
                        <option value="">-- Choose a Subject --</option>
                        {filteredSubjects.map(s => (
                            <option key={s._id} value={s._id}>
                                {s.name} {s.code ? `(${s.code})` : ""} — Sem/Yr {s.level}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {selectedSubjectId ? (
                <form onSubmit={handleSave} className="db-card">
                    <div className="db-card-header">
                        <h2 className="db-card-title">
                            Syllabus: {selectedSubject?.name} {selectedSubject?.code ? `(${selectedSubject.code})` : ""}
                        </h2>
                        <button type="submit" className="btn btn-primary" disabled={saving || loadingSyllabus}>
                            {saving ? "Saving..." : "Save Syllabus"}
                        </button>
                    </div>

                    {loadingSyllabus ? (
                        <p className="empty-row">Loading syllabus...</p>
                    ) : (
                        <>
                            <div className="form-grid">
                                <div className="form-group">
                                    <label className="form-label">University</label>
                                    <input
                                        className="form-input"
                                        placeholder="e.g. Tribhuvan University"
                                        value={form.university}
                                        onChange={e => setForm({ ...form, university: e.target.value })}
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Institute / Faculty</label>
                                    <input
                                        className="form-input"
                                        placeholder="e.g. Institute of Science and Technology"
                                        value={form.faculty}
                                        onChange={e => setForm({ ...form, faculty: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="form-grid">
                                <div className="form-group">
                                    <label className="form-label">Program / Degree Name</label>
                                    <input
                                        className="form-input"
                                        placeholder="e.g. Bachelor of Science in Computer Science and Information Technology"
                                        value={form.program}
                                        onChange={e => setForm({ ...form, program: e.target.value })}
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Nature of Course</label>
                                    <input
                                        className="form-input"
                                        placeholder="e.g. Theory + Lab"
                                        value={form.natureOfCourse}
                                        onChange={e => setForm({ ...form, natureOfCourse: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="form-grid" style={{ gridTemplateColumns: "repeat(3, 1fr)" }}>
                                <div className="form-group">
                                    <label className="form-label">Full Marks</label>
                                    <input
                                        className="form-input"
                                        placeholder="e.g. 60 + 20 + 20"
                                        value={form.fullMarks}
                                        onChange={e => setForm({ ...form, fullMarks: e.target.value })}
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Pass Marks</label>
                                    <input
                                        className="form-input"
                                        placeholder="e.g. 24 + 8 + 8"
                                        value={form.passMarks}
                                        onChange={e => setForm({ ...form, passMarks: e.target.value })}
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Credit Hours</label>
                                    <input
                                        className="form-input"
                                        placeholder="e.g. 3"
                                        value={form.creditHours}
                                        onChange={e => setForm({ ...form, creditHours: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div className="form-group">
                                <label className="form-label">Course Description</label>
                                <textarea
                                    className="form-textarea"
                                    rows={3}
                                    placeholder="This course covers the concepts of..."
                                    value={form.courseDescription}
                                    onChange={e => setForm({ ...form, courseDescription: e.target.value })}
                                />
                            </div>

                            <div className="form-group">
                                <label className="form-label">Course Objective</label>
                                <textarea
                                    className="form-textarea"
                                    rows={3}
                                    placeholder="This course is designed to familiarize students..."
                                    value={form.courseObjective}
                                    onChange={e => setForm({ ...form, courseObjective: e.target.value })}
                                />
                            </div>

                            <div style={{ marginTop: "24px", marginBottom: "12px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "12px" }}>
                                <div>
                                    <h3 style={{ margin: 0, fontSize: "16px", fontWeight: 700 }}>Course Contents (Units)</h3>
                                    <p style={{ margin: "2px 0 0", fontSize: "13px", color: "var(--muted)" }}>
                                        Add each unit with its title, credit/lecture hours (e.g. &quot;4 Hrs.&quot;), and topics.
                                    </p>
                                </div>
                                <button type="button" className="btn btn-blue btn-sm" onClick={addUnit}>
                                    + Add Unit
                                </button>
                            </div>

                            {form.units.length === 0 ? (
                                <div style={{ padding: "24px", border: "1px dashed var(--border)", borderRadius: "10px", textAlign: "center", color: "var(--muted)", marginBottom: "18px" }}>
                                    No units added yet. Click &quot;+ Add Unit&quot; to add Unit 1, Unit 2, etc.
                                </div>
                            ) : (
                                <div style={{ display: "flex", flexDirection: "column", gap: "14px", marginBottom: "20px" }}>
                                    {form.units.map((unit, idx) => (
                                        <div
                                            key={idx}
                                            style={{
                                                padding: "16px",
                                                border: "1px solid var(--border)",
                                                borderRadius: "10px",
                                                background: "var(--bg-subtle, rgba(0,0,0,0.02))"
                                            }}
                                        >
                                            <div style={{ display: "grid", gridTemplateColumns: "90px 1fr 130px auto", gap: "10px", alignItems: "end", marginBottom: "10px" }}>
                                                <div className="form-group" style={{ marginBottom: 0 }}>
                                                    <label className="form-label">Unit #</label>
                                                    <input
                                                        type="number"
                                                        min={1}
                                                        className="form-input"
                                                        value={unit.unitNumber}
                                                        onChange={e => updateUnit(idx, "unitNumber", Number(e.target.value))}
                                                    />
                                                </div>
                                                <div className="form-group" style={{ marginBottom: 0 }}>
                                                    <label className="form-label">Unit Title *</label>
                                                    <input
                                                        className="form-input"
                                                        placeholder="e.g. Elements of C"
                                                        value={unit.title}
                                                        onChange={e => updateUnit(idx, "title", e.target.value)}
                                                        required
                                                    />
                                                </div>
                                                <div className="form-group" style={{ marginBottom: 0 }}>
                                                    <label className="form-label">Hours</label>
                                                    <input
                                                        className="form-input"
                                                        placeholder="e.g. 4 Hrs."
                                                        value={unit.hours}
                                                        onChange={e => updateUnit(idx, "hours", e.target.value)}
                                                    />
                                                </div>
                                                <button
                                                    type="button"
                                                    className="btn btn-danger btn-sm"
                                                    onClick={() => removeUnit(idx)}
                                                >
                                                    Remove
                                                </button>
                                            </div>
                                            <div className="form-group" style={{ marginBottom: 0 }}>
                                                <label className="form-label">Unit Topics / Content</label>
                                                <textarea
                                                    className="form-textarea"
                                                    rows={2}
                                                    placeholder="e.g. C Standards (ANSI C and C99), C Character Set, C Tokens, Variables..."
                                                    value={unit.content}
                                                    onChange={e => updateUnit(idx, "content", e.target.value)}
                                                />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}

                            <div className="form-grid">
                                <div className="form-group">
                                    <label className="form-label">Laboratory Works (Optional)</label>
                                    <textarea
                                        className="form-textarea"
                                        rows={3}
                                        placeholder="Optional lab/practical guidelines..."
                                        value={form.labWorks}
                                        onChange={e => setForm({ ...form, labWorks: e.target.value })}
                                    />
                                </div>
                                <div className="form-group">
                                    <label className="form-label">Text / Reference Books (Optional)</label>
                                    <textarea
                                        className="form-textarea"
                                        rows={3}
                                        placeholder="Optional recommended books..."
                                        value={form.textBooks}
                                        onChange={e => setForm({ ...form, textBooks: e.target.value })}
                                    />
                                </div>
                            </div>

                            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "8px" }}>
                                <button type="submit" className="btn btn-primary" disabled={saving}>
                                    {saving ? "Saving..." : "Save Syllabus"}
                                </button>
                            </div>
                        </>
                    )}
                </form>
            ) : (
                <div className="db-card">
                    <div className="empty-row" style={{ padding: "48px 20px" }}>
                        Select a subject above to add or edit its syllabus.
                    </div>
                </div>
            )}
        </>
    );
}

export default function SyllabusPage() {
    return (
        <Suspense fallback={<div className="db-card"><p className="empty-row">Loading syllabus manager...</p></div>}>
            <SyllabusContent />
        </Suspense>
    );
}
