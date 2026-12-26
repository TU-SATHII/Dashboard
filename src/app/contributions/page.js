"use client";

import { useEffect, useState } from "react";
import PdfModal from "@/components/PdfModal";
import { useToast } from "@/components/ToastContext";
import { adminApi } from "@/lib/api";

const STATUS_TABS = [
    { key: "pending", label: "Pending Review" },
    { key: "approved", label: "Approved & Published" },
    { key: "rejected", label: "Rejected" },
    { key: "", label: "All" }
];

export default function ContributionsPage() {
    const { showToast } = useToast();
    const [status, setStatus] = useState("pending");
    const [items, setItems] = useState([]);
    const [loading, setLoading] = useState(true);
    const [pdfPreview, setPdfPreview] = useState(null);

    async function load(targetStatus = status) {
        setLoading(true);
        try {
            setItems(await adminApi.getContributions(targetStatus));
        } catch (err) {
            showToast("Failed to load contributions: " + err.message, "error");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load(status);
    }, [status]);

    async function handleApprove(id) {
        try {
            const res = await adminApi.approveContribution(id);
            showToast(res?.message || "Approved & published!", "success");
            await load(status);
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    async function handleReject(id) {
        const note = prompt("Optional reason for rejecting:") || "Rejected by admin";
        try {
            await adminApi.rejectContribution(id, note);
            showToast("Contribution rejected", "info");
            await load(status);
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    async function handleDelete(id) {
        if (!confirm("Delete this contribution and its PDF file?")) return;
        try {
            await adminApi.deleteContribution(id);
            showToast("Contribution deleted", "success");
            await load(status);
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    return (
        <div className="db-card">
            <div className="db-card-header">
                <h2 className="db-card-title">📥 Student Contributed Notes (PDF)</h2>
                <span className="form-hint">Approving a note automatically publishes the PDF on that subject&apos;s page.</span>
            </div>

            <div className="sub-tabs">
                {STATUS_TABS.map(t => (
                    <button
                        key={t.key}
                        type="button"
                        className={`sub-tab${status === t.key ? " active" : ""}`}
                        onClick={() => setStatus(t.key)}
                    >
                        {t.label}
                    </button>
                ))}
            </div>

            <div className="table-wrap">
                <table className="db-table">
                    <thead>
                        <tr>
                            <th>Title &amp; Type</th>
                            <th>Contributor</th>
                            <th>Course / Subject</th>
                            <th>Status</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>
                        {loading ? (
                            <tr><td colSpan={5} className="empty-row">Loading contributions...</td></tr>
                        ) : items.length > 0 ? (
                            items.map(c => {
                                const filePath = c.file?.path ? `/${String(c.file.path).replace(/^\/+/, "")}` : "";
                                const statusCls =
                                    c.status === "approved" ? "badge-green" : c.status === "rejected" ? "badge-red" : "badge-amber";
                                return (
                                    <tr key={c._id}>
                                        <td>
                                            <strong>{c.title}</strong>
                                            <div style={{ marginTop: "4px" }}>
                                                <span className="badge badge-blue">{c.type}</span>
                                            </div>
                                            {c.message && (
                                                <div style={{ fontSize: "12px", color: "var(--muted)", marginTop: "4px" }}>
                                                    {c.message.slice(0, 90)}
                                                </div>
                                            )}
                                        </td>
                                        <td>
                                            <strong>{c.name}</strong>
                                            <div style={{ fontSize: "12px", color: "var(--muted)" }}>
                                                {c.email}{c.college ? ` • ${c.college}` : ""}
                                            </div>
                                        </td>
                                        <td>
                                            <span className="badge badge-green">{c.course}</span>
                                            <div style={{ fontSize: "12px", marginTop: "3px" }}>
                                                Level {c.period} • {c.subject}
                                            </div>
                                        </td>
                                        <td><span className={`badge ${statusCls}`}>{c.status}</span></td>
                                        <td className="actions-cell">
                                            {filePath && (
                                                <button
                                                    type="button"
                                                    className="btn btn-blue btn-sm"
                                                    onClick={() => setPdfPreview({ title: c.title, url: filePath })}
                                                >
                                                    👁 PDF
                                                </button>
                                            )}
                                            {c.status !== "approved" && (
                                                <button type="button" className="btn btn-success btn-sm" onClick={() => handleApprove(c._id)}>
                                                    ✓ Approve &amp; Publish
                                                </button>
                                            )}
                                            {c.status === "pending" && (
                                                <button type="button" className="btn btn-warning btn-sm" onClick={() => handleReject(c._id)}>
                                                    ✕ Reject
                                                </button>
                                            )}
                                            <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDelete(c._id)}>
                                                Delete
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })
                        ) : (
                            <tr><td colSpan={5} className="empty-row">No {status || ""} contributions found.</td></tr>
                        )}
                    </tbody>
                </table>
            </div>

            <PdfModal pdf={pdfPreview} onClose={() => setPdfPreview(null)} />
        </div>
    );
}
