"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { useToast } from "@/components/ToastContext";
import { adminApi } from "@/lib/api";

export default function OverviewPage() {
    const { showToast } = useToast();
    const [stats, setStats] = useState({
        courses: 0,
        subjects: 0,
        chapters: 0,
        resources: 0,
        notices: 0,
        pending: 0
    });
    const [notices, setNotices] = useState([]);
    const [syncing, setSyncing] = useState(false);

    async function loadOverview() {
        try {
            const [courses, subjects, resources, noticeList, pending] = await Promise.all([
                adminApi.getCourses(),
                adminApi.getSubjects(),
                adminApi.getResources(),
                adminApi.getNotices(),
                adminApi.getPendingCount()
            ]);
            const chapters = subjects.reduce(
                (acc, s) => acc + (Array.isArray(s.chapters) ? s.chapters.length : 0),
                0
            );
            setStats({
                courses: courses.length,
                subjects: subjects.length,
                chapters,
                resources: resources.length,
                notices: noticeList.length,
                pending
            });
            setNotices(noticeList.slice(0, 6));
        } catch (err) {
            showToast("Failed to load overview: " + err.message, "error");
        }
    }

    useEffect(() => {
        loadOverview();
    }, []);

    async function handleSync() {
        setSyncing(true);
        showToast("Syncing official Tribhuvan University notices & PDFs...", "info");
        try {
            const res = await adminApi.syncTU();
            showToast(
                `Sync complete! ${res?.details?.noticesSynced || 0} notices & ${res?.details?.downloadsSynced || 0} PDFs synced.`,
                "success"
            );
            await loadOverview();
        } catch (err) {
            showToast("Sync failed: " + err.message, "error");
        } finally {
            setSyncing(false);
        }
    }

    return (
        <div>
            <div className="db-banner">
                <div>
                    <h2>Welcome to TU Sathi Admin Panel</h2>
                    <p>
                        Manage Tribhuvan University faculties, subjects, chapter notes, syllabus PDFs, old questions, board papers, student contributions, and official news.
                    </p>
                </div>
                <button type="button" onClick={handleSync} disabled={syncing} className="btn btn-light">
                    {syncing ? "Syncing..." : "🔄 Sync Official TU Data"}
                </button>
            </div>

            <div className="db-stats">
                <Link href="/courses" className="db-stat-card">
                    <div className="db-stat-icon">🎓</div>
                    <div><span>Faculties</span><strong>{stats.courses}</strong></div>
                </Link>
                <Link href="/subjects" className="db-stat-card">
                    <div className="db-stat-icon blue">📘</div>
                    <div><span>Subjects</span><strong>{stats.subjects}</strong></div>
                </Link>
                <Link href="/chapters" className="db-stat-card">
                    <div className="db-stat-icon">📑</div>
                    <div><span>Chapters</span><strong>{stats.chapters}</strong></div>
                </Link>
                <Link href="/resources" className="db-stat-card">
                    <div className="db-stat-icon amber">📄</div>
                    <div><span>PDF Resources</span><strong>{stats.resources}</strong></div>
                </Link>
                <Link href="/notices" className="db-stat-card">
                    <div className="db-stat-icon purple">📣</div>
                    <div><span>News &amp; Notices</span><strong>{stats.notices}</strong></div>
                </Link>
                <Link href="/contributions" className="db-stat-card">
                    <div className="db-stat-icon rose">📥</div>
                    <div><span>Pending Notes</span><strong>{stats.pending}</strong></div>
                </Link>
            </div>

            <div className="db-card">
                <div className="db-card-header">
                    <h2 className="db-card-title">⚡ Quick Actions</h2>
                </div>
                <div className="db-quick-grid">
                    <Link href="/courses?new=1" className="db-quick-btn">＋ Add Faculty / Course</Link>
                    <Link href="/subjects?new=1" className="db-quick-btn">📘 Add Subject</Link>
                    <Link href="/chapters" className="db-quick-btn">📑 Write Chapter Content</Link>
                    <Link href="/resources?new=1" className="db-quick-btn">📄 Upload Syllabus / PDF</Link>
                    <Link href="/notices?new=1" className="db-quick-btn">📣 Post TU News</Link>
                    <Link href="/contributions" className="db-quick-btn">✓ Review Student Notes</Link>
                </div>
            </div>

            <div className="db-card">
                <div className="db-card-header">
                    <h2 className="db-card-title">📣 Latest TU News &amp; Announcements</h2>
                    <Link href="/notices" className="btn btn-secondary btn-sm">Manage All</Link>
                </div>
                <div className="table-wrap">
                    <table className="db-table">
                        <thead>
                            <tr>
                                <th>Title</th>
                                <th>Faculty</th>
                                <th>Category</th>
                                <th>Date</th>
                                <th>Link</th>
                            </tr>
                        </thead>
                        <tbody>
                            {notices.length > 0 ? (
                                notices.map((n, idx) => (
                                    <tr key={n._id || idx}>
                                        <td><strong>{n.title}</strong></td>
                                        <td><span className="badge badge-green">{n.faculty || "All"}</span></td>
                                        <td><span className="badge badge-gray">{n.category || "Notice"}</span></td>
                                        <td>{n.date || "-"}</td>
                                        <td>
                                            <a href={n.link} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                                                ↗ Open
                                            </a>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr>
                                    <td colSpan={5} className="empty-row">
                                        No news posted yet. Click &quot;Sync Official TU Data&quot; or post one in TU News.
                                    </td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
