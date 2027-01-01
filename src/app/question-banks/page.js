"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { useToast } from "@/components/ToastContext";
import { adminApi, getSiteUrl, slugify } from "@/lib/api";

const DEFAULT_INSTRUCTIONS =
    "Candidates are required to give their answers in their own words as far as practicable.\nThe figures in the margin indicate full marks.";

function createEmptyForm(subject = null, course = null, nextOrder = 1) {
    const isYearly = String(course?.structureType || "semester").toLowerCase().includes("year");
    const ordMap = { 1: "first", 2: "second", 3: "third", 4: "fourth", 5: "fifth", 6: "sixth", 7: "seventh", 8: "eighth" };
    const lvlWord = ordMap[Number(subject?.level)] || String(subject?.level || 1);
    const levelLabel = isYearly ? `${lvlWord}-year` : `${lvlWord}-semester`;
    const syl = subject?.syllabus || {};

    return {
        title: "",
        year: "",
        order: nextOrder,
        university: syl.university || "Tribhuvan University",
        faculty: syl.faculty || "Institute of Science and Technology",
        examTitle: "",
        levelInfo: subject ? `Bachelor Level / ${levelLabel}` : "",
        programInfo: course
            ? `${course.subtitle || course.name}${subject?.code ? ` ( ${subject.code} )` : ""}`
            : "",
        subjectTitle: subject?.name || "",
        fullMarks: syl.fullMarks || "60 + 20 + 20",
        passMarks: syl.passMarks || "24 + 8 + 8",
        time: "3 Hours",
        instructions: DEFAULT_INSTRUCTIONS,
        sections: [
            {
                title: "Section A",
                instruction: "Attempt any TWO questions.",
                questions: [{ number: 1, text: "", marks: "" }]
            },
            {
                title: "Section B",
                instruction: "Attempt any EIGHT questions.",
                questions: [{ number: 4, text: "", marks: "" }]
            }
        ]
    };
}

function QuestionBanksContent() {
    const searchParams = useSearchParams();
    const { showToast } = useToast();

    const [courses, setCourses] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [selectedCourseId, setSelectedCourseId] = useState("");
    const [selectedSubjectId, setSelectedSubjectId] = useState("");

    const [banks, setBanks] = useState([]);
    const [loadingBanks, setLoadingBanks] = useState(false);
    const [editingBankId, setEditingBankId] = useState(null);
    const [saving, setSaving] = useState(false);
    const [form, setForm] = useState(() => createEmptyForm());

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

    const filteredSubjects = subjects.filter(s => {
        if (!selectedCourseId) return true;
        const cId = typeof s.courseId === "object" ? s.courseId?._id : s.courseId;
        return String(cId) === String(selectedCourseId);
    });

    const selectedSubject = subjects.find(s => String(s._id) === String(selectedSubjectId));
    const selectedCourse = courses.find(c =>
        String(c._id) === String(typeof selectedSubject?.courseId === "object" ? selectedSubject?.courseId?._id : selectedSubject?.courseId)
    );

    async function loadBanks(subjectId) {
        if (!subjectId) {
            setBanks([]);
            return;
        }
        setLoadingBanks(true);
        try {
            const list = await adminApi.getQuestionBanks(subjectId);
            setBanks(list);
        } catch (err) {
            showToast("Failed to load question banks: " + err.message, "error");
        } finally {
            setLoadingBanks(false);
        }
    }

    useEffect(() => {
        setEditingBankId(null);
        if (!selectedSubjectId) {
            setBanks([]);
            setForm(createEmptyForm());
            return;
        }
        loadBanks(selectedSubjectId);
        const subj = subjects.find(s => String(s._id) === String(selectedSubjectId));
        const crs = courses.find(c =>
            String(c._id) === String(typeof subj?.courseId === "object" ? subj?.courseId?._id : subj?.courseId)
        );
        setForm(createEmptyForm(subj, crs, 1));
    }, [selectedSubjectId]);

    function startNew() {
        setEditingBankId(null);
        setForm(createEmptyForm(selectedSubject, selectedCourse, banks.length + 1));
    }

    function startEdit(bank) {
        setEditingBankId(bank._id);
        setForm({
            title: bank.title || "",
            year: bank.year || "",
            order: bank.order || 0,
            university: bank.university || "Tribhuvan University",
            faculty: bank.faculty || "",
            examTitle: bank.examTitle || "",
            levelInfo: bank.levelInfo || "",
            programInfo: bank.programInfo || "",
            subjectTitle: bank.subjectTitle || selectedSubject?.name || "",
            fullMarks: bank.fullMarks || "",
            passMarks: bank.passMarks || "",
            time: bank.time || "3 Hours",
            instructions: bank.instructions || "",
            sections: Array.isArray(bank.sections) && bank.sections.length > 0
                ? bank.sections.map(sec => ({
                      title: sec.title || "Section A",
                      instruction: sec.instruction || "",
                      questions: Array.isArray(sec.questions)
                          ? sec.questions.map((q, idx) => ({
                                number: q.number || idx + 1,
                                text: q.text || "",
                                marks: q.marks || ""
                            }))
                          : []
                  }))
                : [{ title: "Section A", instruction: "", questions: [{ number: 1, text: "", marks: "" }] }]
        });
    }

    function addSection() {
        const nextLetter = String.fromCharCode(65 + form.sections.length);
        const lastSec = form.sections[form.sections.length - 1];
        const lastQNum = lastSec?.questions?.length
            ? Number(lastSec.questions[lastSec.questions.length - 1].number || 0)
            : 0;
        setForm(prev => ({
            ...prev,
            sections: [
                ...prev.sections,
                {
                    title: `Section ${nextLetter}`,
                    instruction: "",
                    questions: [{ number: lastQNum + 1, text: "", marks: "" }]
                }
            ]
        }));
    }

    function updateSection(secIdx, field, value) {
        setForm(prev => ({
            ...prev,
            sections: prev.sections.map((s, i) => (i === secIdx ? { ...s, [field]: value } : s))
        }));
    }

    function removeSection(secIdx) {
        setForm(prev => ({
            ...prev,
            sections: prev.sections.filter((_, i) => i !== secIdx)
        }));
    }

    function addQuestion(secIdx) {
        setForm(prev => {
            const target = prev.sections[secIdx];
            const lastNum = target?.questions?.length
                ? Number(target.questions[target.questions.length - 1].number || target.questions.length)
                : 0;
            return {
                ...prev,
                sections: prev.sections.map((s, i) =>
                    i === secIdx
                        ? { ...s, questions: [...s.questions, { number: lastNum + 1, text: "", marks: "" }] }
                        : s
                )
            };
        });
    }

    function updateQuestion(secIdx, qIdx, field, value) {
        setForm(prev => ({
            ...prev,
            sections: prev.sections.map((s, i) =>
                i === secIdx
                    ? {
                          ...s,
                          questions: s.questions.map((q, j) => (j === qIdx ? { ...q, [field]: value } : q))
                      }
                    : s
            )
        }));
    }

    function removeQuestion(secIdx, qIdx) {
        setForm(prev => ({
            ...prev,
            sections: prev.sections.map((s, i) =>
                i === secIdx ? { ...s, questions: s.questions.filter((_, j) => j !== qIdx) } : s
            )
        }));
    }

    async function handleSave(e) {
        e.preventDefault();
        if (!selectedSubjectId) return;
        if (!form.title.trim()) {
            showToast("Please enter a sidebar title (e.g. NET Centric Question 2081)", "error");
            return;
        }
        setSaving(true);
        try {
            const payload = {
                ...form,
                title: form.title.trim(),
                year: form.year.trim(),
                order: Number(form.order) || 0,
                sections: form.sections
                    .filter(sec => sec.title.trim() || sec.questions.some(q => q.text.trim()))
                    .map(sec => ({
                        title: sec.title.trim() || "Section A",
                        instruction: sec.instruction.trim(),
                        questions: sec.questions
                            .filter(q => q.text.trim())
                            .map((q, idx) => ({
                                number: Number(q.number) || idx + 1,
                                text: q.text.trim(),
                                marks: String(q.marks || "").trim()
                            }))
                    }))
            };

            if (editingBankId) {
                const res = await adminApi.updateQuestionBank(selectedSubjectId, editingBankId, payload);
                showToast(res?.message || "Question bank updated!", "success");
                if (res?.questionBanks) setBanks(res.questionBanks);
            } else {
                const res = await adminApi.createQuestionBank(selectedSubjectId, payload);
                showToast(res?.message || "Question bank added!", "success");
                if (res?.questionBanks) setBanks(res.questionBanks);
                startNew();
            }
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            setSaving(false);
        }
    }

    async function handleDelete(bank) {
        if (!confirm(`Delete "${bank.title}"?`)) return;
        try {
            const res = await adminApi.deleteQuestionBank(selectedSubjectId, bank._id);
            showToast("Question bank deleted", "success");
            if (res?.questionBanks) setBanks(res.questionBanks);
            if (editingBankId === bank._id) startNew();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    return (
        <>
            <div className="db-card">
                <div className="db-card-header">
                    <h2 className="db-card-title">Select Subject to Manage Question Banks</h2>
                    {selectedSubject && (
                        <a
                            href={`${getSiteUrl()}/courses/${encodeURIComponent(selectedCourse?.slug || slugify(selectedCourse?.name || "courses"))}/${encodeURIComponent(selectedSubject.slug || slugify(selectedSubject.name))}?tab=question_banks`}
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
                <>
                    <div className="db-card">
                        <div className="db-card-header">
                            <h2 className="db-card-title">
                                Question Bank Sets ({banks.length}) — {selectedSubject?.name}
                            </h2>
                            <button type="button" className="btn btn-primary btn-sm" onClick={startNew}>
                                + New Question Bank
                            </button>
                        </div>

                        {loadingBanks ? (
                            <p className="empty-row">Loading question banks...</p>
                        ) : banks.length > 0 ? (
                            <div className="table-wrap">
                                <table className="db-table">
                                    <thead>
                                        <tr>
                                            <th>Order</th>
                                            <th>Title (Sidebar Label)</th>
                                            <th>Year</th>
                                            <th>Sections</th>
                                            <th>Questions</th>
                                            <th>Actions</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {banks.map(bank => {
                                            const secCount = Array.isArray(bank.sections) ? bank.sections.length : 0;
                                            const qCount = Array.isArray(bank.sections)
                                                ? bank.sections.reduce((acc, s) => acc + (s.questions?.length || 0), 0)
                                                : 0;
                                            const isEditing = editingBankId === bank._id;
                                            return (
                                                <tr key={bank._id} style={isEditing ? { background: "var(--bg-soft, rgba(59,130,246,0.06))" } : undefined}>
                                                    <td>{bank.order || 0}</td>
                                                    <td><strong>{bank.title}</strong></td>
                                                    <td>{bank.year || "-"}</td>
                                                    <td>{secCount}</td>
                                                    <td>{qCount}</td>
                                                    <td className="actions-cell">
                                                        <button
                                                            type="button"
                                                            className="btn btn-secondary btn-sm"
                                                            onClick={() => startEdit(bank)}
                                                        >
                                                            {isEditing ? "Editing" : "Edit"}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            className="btn btn-danger btn-sm"
                                                            onClick={() => handleDelete(bank)}
                                                        >
                                                            Delete
                                                        </button>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        ) : (
                            <p className="empty-row">
                                No question banks added yet for {selectedSubject?.name}. Create the first one below.
                            </p>
                        )}
                    </div>

                    <form onSubmit={handleSave} className="db-card">
                        <div className="db-card-header">
                            <h2 className="db-card-title">
                                {editingBankId ? `Edit Question Bank: ${form.title}` : "Add New Question Bank"}
                            </h2>
                            <div style={{ display: "flex", gap: "8px" }}>
                                {editingBankId && (
                                    <button type="button" className="btn btn-secondary" onClick={startNew}>
                                        Cancel Edit
                                    </button>
                                )}
                                <button type="submit" className="btn btn-primary" disabled={saving}>
                                    {saving ? "Saving..." : editingBankId ? "Update Question Bank" : "Add Question Bank"}
                                </button>
                            </div>
                        </div>

                        <div className="form-grid">
                            <div className="form-group">
                                <label className="form-label">Sidebar Title * (e.g. NET Centric Question 2081)</label>
                                <input
                                    className="form-input"
                                    placeholder="e.g. NET Centric Model Set"
                                    value={form.title}
                                    onChange={e => setForm({ ...form, title: e.target.value })}
                                    required
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Year / Set Label (e.g. 2083, Model Set)</label>
                                <input
                                    className="form-input"
                                    placeholder="e.g. 2083"
                                    value={form.year}
                                    onChange={e => setForm({ ...form, year: e.target.value })}
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Sort Order (1 = top)</label>
                                <input
                                    type="number"
                                    className="form-input"
                                    value={form.order}
                                    onChange={e => setForm({ ...form, order: e.target.value })}
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">University</label>
                                <input
                                    className="form-input"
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
                            <div className="form-group">
                                <label className="form-label">Paper Sub-Heading (e.g. Model Set / 2083)</label>
                                <input
                                    className="form-input"
                                    placeholder="e.g. Model Set"
                                    value={form.examTitle}
                                    onChange={e => setForm({ ...form, examTitle: e.target.value })}
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Level / Semester Info</label>
                                <input
                                    className="form-input"
                                    placeholder="e.g. Bachelor Level / sixth-semester / Science"
                                    value={form.levelInfo}
                                    onChange={e => setForm({ ...form, levelInfo: e.target.value })}
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Program & Subject Code</label>
                                <input
                                    className="form-input"
                                    placeholder="e.g. Computer Science and Information Technology( CSC367 )"
                                    value={form.programInfo}
                                    onChange={e => setForm({ ...form, programInfo: e.target.value })}
                                />
                            </div>
                            <div className="form-group">
                                <label className="form-label">Subject Title</label>
                                <input
                                    className="form-input"
                                    placeholder={selectedSubject?.name || ""}
                                    value={form.subjectTitle}
                                    onChange={e => setForm({ ...form, subjectTitle: e.target.value })}
                                />
                            </div>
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
                                <label className="form-label">Time</label>
                                <input
                                    className="form-input"
                                    placeholder="e.g. 3 Hours"
                                    value={form.time}
                                    onChange={e => setForm({ ...form, time: e.target.value })}
                                />
                            </div>
                        </div>

                        <div className="form-group" style={{ marginTop: "14px" }}>
                            <label className="form-label">General Instructions</label>
                            <textarea
                                className="form-textarea"
                                rows={2}
                                value={form.instructions}
                                onChange={e => setForm({ ...form, instructions: e.target.value })}
                            />
                        </div>

                        <div style={{ marginTop: "24px", borderTop: "1px solid var(--border)", paddingTop: "18px" }}>
                            <div className="db-card-header" style={{ marginBottom: "14px" }}>
                                <h3 style={{ margin: 0, fontSize: "16px" }}>Sections & Questions ({form.sections.length})</h3>
                                <button type="button" className="btn btn-secondary btn-sm" onClick={addSection}>
                                    + Add Section
                                </button>
                            </div>

                            <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
                                {form.sections.map((sec, secIdx) => (
                                    <div
                                        key={secIdx}
                                        style={{
                                            border: "1px solid var(--border)",
                                            borderRadius: "10px",
                                            padding: "16px",
                                            background: "var(--bg)"
                                        }}
                                    >
                                        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "flex-end", marginBottom: "12px" }}>
                                            <div className="form-group" style={{ flex: "1 1 180px", margin: 0 }}>
                                                <label className="form-label">Section Title</label>
                                                <input
                                                    className="form-input"
                                                    placeholder="e.g. Section A"
                                                    value={sec.title}
                                                    onChange={e => updateSection(secIdx, "title", e.target.value)}
                                                />
                                            </div>
                                            <div className="form-group" style={{ flex: "2 1 280px", margin: 0 }}>
                                                <label className="form-label">Section Instruction</label>
                                                <input
                                                    className="form-input"
                                                    placeholder="e.g. Attempt any TWO questions."
                                                    value={sec.instruction}
                                                    onChange={e => updateSection(secIdx, "instruction", e.target.value)}
                                                />
                                            </div>
                                            <button
                                                type="button"
                                                className="btn btn-danger btn-sm"
                                                onClick={() => removeSection(secIdx)}
                                            >
                                                Remove Section
                                            </button>
                                        </div>

                                        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                                            {sec.questions.map((q, qIdx) => (
                                                <div
                                                    key={qIdx}
                                                    style={{
                                                        display: "grid",
                                                        gridTemplateColumns: "74px 90px 1fr auto",
                                                        gap: "8px",
                                                        alignItems: "start"
                                                    }}
                                                >
                                                    <input
                                                        type="number"
                                                        className="form-input"
                                                        placeholder="No."
                                                        title="Question Number"
                                                        value={q.number}
                                                        onChange={e => updateQuestion(secIdx, qIdx, "number", e.target.value)}
                                                    />
                                                    <input
                                                        className="form-input"
                                                        placeholder="Marks"
                                                        title="Marks (optional)"
                                                        value={q.marks}
                                                        onChange={e => updateQuestion(secIdx, qIdx, "marks", e.target.value)}
                                                    />
                                                    <textarea
                                                        className="form-textarea"
                                                        rows={2}
                                                        placeholder="Enter question text..."
                                                        value={q.text}
                                                        onChange={e => updateQuestion(secIdx, qIdx, "text", e.target.value)}
                                                    />
                                                    <button
                                                        type="button"
                                                        className="btn btn-danger btn-sm"
                                                        onClick={() => removeQuestion(secIdx, qIdx)}
                                                        title="Remove question"
                                                    >
                                                        ✕
                                                    </button>
                                                </div>
                                            ))}
                                        </div>

                                        <div style={{ marginTop: "10px" }}>
                                            <button
                                                type="button"
                                                className="btn btn-secondary btn-sm"
                                                onClick={() => addQuestion(secIdx)}
                                            >
                                                + Add Question
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div style={{ marginTop: "20px", display: "flex", justifyContent: "flex-end" }}>
                            <button type="submit" className="btn btn-primary" disabled={saving}>
                                {saving ? "Saving..." : editingBankId ? "Update Question Bank" : "Add Question Bank"}
                            </button>
                        </div>
                    </form>
                </>
            ) : (
                <div className="db-card">
                    <p className="empty-row">
                        Choose a faculty and subject above to view, add, or edit its year-wise question banks.
                    </p>
                </div>
            )}
        </>
    );
}

export default function QuestionBanksPage() {
    return (
        <Suspense fallback={<div className="db-card"><p className="empty-row">Loading...</p></div>}>
            <QuestionBanksContent />
        </Suspense>
    );
}
