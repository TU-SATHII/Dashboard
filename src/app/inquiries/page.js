"use client";

import { useEffect, useState } from "react";
import { useToast } from "@/components/ToastContext";
import { adminApi } from "@/lib/api";

export default function InquiriesPage() {
    const { showToast } = useToast();
    const [messages, setMessages] = useState([]);
    const [subscribers, setSubscribers] = useState([]);
    const [loading, setLoading] = useState(true);

    async function load() {
        setLoading(true);
        try {
            const [mList, sList] = await Promise.all([
                adminApi.getMessages(),
                adminApi.getSubscribers()
            ]);
            setMessages(mList);
            setSubscribers(sList);
        } catch (err) {
            showToast("Failed to load inquiries: " + err.message, "error");
        } finally {
            setLoading(false);
        }
    }

    useEffect(() => {
        load();
    }, []);

    async function handleMarkRead(id) {
        try {
            await adminApi.markMessageRead(id);
            showToast("Marked as read", "success");
            await load();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    async function handleDeleteMessage(id) {
        if (!confirm("Delete this message?")) return;
        try {
            await adminApi.deleteMessage(id);
            showToast("Message deleted", "success");
            await load();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    async function handleDeleteSubscriber(id) {
        if (!confirm("Remove this subscriber?")) return;
        try {
            await adminApi.deleteSubscriber(id);
            showToast("Subscriber removed", "success");
            await load();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    return (
        <div>
            <div className="db-card">
                <div className="db-card-header">
                    <h2 className="db-card-title">✉ Contact Form Messages ({messages.length})</h2>
                </div>
                <div className="table-wrap">
                    <table className="db-table">
                        <thead>
                            <tr>
                                <th>Sender</th>
                                <th>Subject</th>
                                <th>Message</th>
                                <th>Status</th>
                                <th>Date</th>
                                <th>Actions</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan={6} className="empty-row">Loading messages...</td></tr>
                            ) : messages.length > 0 ? (
                                messages.map(m => (
                                    <tr key={m._id}>
                                        <td>
                                            <strong>{m.name}</strong>
                                            <div style={{ fontSize: "12px", color: "var(--muted)" }}>{m.email}</div>
                                        </td>
                                        <td>{m.subject || "-"}</td>
                                        <td style={{ maxWidth: "360px" }}>{m.message}</td>
                                        <td>
                                            <span className={`badge ${m.read ? "badge-gray" : "badge-amber"}`}>
                                                {m.read ? "Read" : "Unread"}
                                            </span>
                                        </td>
                                        <td>{m.createdAt || m.created_at ? new Date(m.createdAt || m.created_at).toLocaleDateString() : "-"}</td>
                                        <td className="actions-cell">
                                            {!m.read && (
                                                <button type="button" className="btn btn-secondary btn-sm" onClick={() => handleMarkRead(m._id)}>
                                                    ✓ Read
                                                </button>
                                            )}
                                            <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDeleteMessage(m._id)}>
                                                Delete
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr><td colSpan={6} className="empty-row">No messages yet.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="db-card">
                <div className="db-card-header">
                    <h2 className="db-card-title">📬 Newsletter Subscribers ({subscribers.length})</h2>
                </div>
                <div className="table-wrap">
                    <table className="db-table">
                        <thead>
                            <tr>
                                <th>Email Address</th>
                                <th>Subscribed Date</th>
                                <th>Action</th>
                            </tr>
                        </thead>
                        <tbody>
                            {loading ? (
                                <tr><td colSpan={3} className="empty-row">Loading subscribers...</td></tr>
                            ) : subscribers.length > 0 ? (
                                subscribers.map(s => (
                                    <tr key={s._id}>
                                        <td><strong>{s.email}</strong></td>
                                        <td>{s.createdAt ? new Date(s.createdAt).toLocaleDateString() : "-"}</td>
                                        <td>
                                            <button type="button" className="btn btn-danger btn-sm" onClick={() => handleDeleteSubscriber(s._id)}>
                                                Remove
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr><td colSpan={3} className="empty-row">No subscribers yet.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
