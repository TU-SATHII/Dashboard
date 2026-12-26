"use client";

import { useEffect, useState } from "react";
import PdfModal from "@/components/PdfModal";
import { useToast } from "@/components/ToastContext";
import { adminApi } from "@/lib/api";

export default function ScraperPage() {
    const { showToast } = useToast();
    const [downloads, setDownloads] = useState([]);
    const [loadingDownloads, setLoadingDownloads] = useState(true);
    const [syncing, setSyncing] = useState(false);

    const [customUrl, setCustomUrl] = useState("https://iost.tu.edu.np/downloads?category=8");
    const [scraping, setScraping] = useState(false);
    const [customResult, setCustomResult] = useState(null);
    const [pdfPreview, setPdfPreview] = useState(null);

    async function loadDownloads() {
        setLoadingDownloads(true);
        try {
            setDownloads(await adminApi.getScrapedDownloads(8));
        } catch (err) {
            showToast("Unable to load official downloads: " + err.message, "error");
        } finally {
            setLoadingDownloads(false);
        }
    }

    useEffect(() => {
        loadDownloads();
    }, []);

    async function handleSync() {
        setSyncing(true);
        showToast("Syncing official Tribhuvan University notices & PDFs...", "info");
        try {
            const res = await adminApi.syncTU();
            showToast(
                `Sync complete! ${res?.details?.noticesSynced || 0} notices, ${res?.details?.downloadsSynced || 0} PDFs.`,
                "success"
            );
            await loadDownloads();
        } catch (err) {
            showToast("Sync failed: " + err.message, "error");
        } finally {
            setSyncing(false);
        }
    }

    async function handleCustomScrape(e) {
        e.preventDefault();
        if (!customUrl.trim()) return;
        setScraping(true);
        setCustomResult(null);
        try {
            const res = await adminApi.scrapeCustomUrl(customUrl.trim());
            setCustomResult(res?.data || null);
            showToast("Page scraped successfully!", "success");
        } catch (err) {
            showToast("Scrape failed: " + err.message, "error");
        } finally {
            setScraping(false);
        }
    }

    return (
        <div>
            <div className="db-card">
                <div className="db-card-header">
                    <h2 className="db-card-title">🔄 Official Tribhuvan University Scraper</h2>
                    <button type="button" className="btn btn-success" onClick={handleSync} disabled={syncing}>
                        {syncing ? "Syncing..." : "🔄 Run Full TU Sync"}
                    </button>
                </div>

                <p className="form-hint" style={{ fontSize: "13px", marginTop: 0 }}>
                    Pulls official updates directly from <strong>iost.tu.edu.np/notices</strong>,{" "}
                    <strong>downloads?category=8</strong> (Bachelor Syllabus), and{" "}
                    <strong>downloads?category=6</strong> (Model Questions).
                </p>

                <form className="filter-bar" style={{ marginTop: "16px", marginBottom: 0 }} onSubmit={handleCustomScrape}>
                    <input
                        type="url"
                        className="form-input search-input"
                        value={customUrl}
                        onChange={e => setCustomUrl(e.target.value)}
                        placeholder="https://iost.tu.edu.np/..."
                        required
                    />
                    <button type="submit" className="btn btn-primary" disabled={scraping}>
                        {scraping ? "Extracting..." : "🔍 Extract PDFs from URL"}
                    </button>
                </form>

                {customResult && (
                    <div style={{ marginTop: "18px" }}>
                        <h3 style={{ fontSize: "14px", margin: "0 0 10px" }}>
                            Found {customResult.totalPdfs} PDFs in &quot;{customResult.pageTitle}&quot;
                        </h3>
                        <div className="table-wrap">
                            <table className="db-table">
                                <thead>
                                    <tr><th>#</th><th>Document Title</th><th>File</th><th>Action</th></tr>
                                </thead>
                                <tbody>
                                    {customResult.pdfs?.length > 0 ? (
                                        customResult.pdfs.map((p, idx) => (
                                            <tr key={idx}>
                                                <td>{idx + 1}</td>
                                                <td><strong>{p.title}</strong></td>
                                                <td><code>{p.fileName}</code></td>
                                                <td>
                                                    <button
                                                        type="button"
                                                        className="btn btn-blue btn-sm"
                                                        onClick={() => setPdfPreview({ title: p.title, url: p.url })}
                                                    >
                                                        👁 Preview
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    ) : (
                                        <tr><td colSpan={4} className="empty-row">No PDFs found on this page.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>

            <div className="db-card">
                <div className="db-card-header">
                    <h2 className="db-card-title">📄 Official TU Syllabus &amp; Downloads ({downloads.length})</h2>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={loadDownloads}>
                        ↻ Refresh
                    </button>
                </div>

                <div className="table-wrap">
                    <table className="db-table">
                        <thead>
                            <tr><th>S.N</th><th>Title</th><th>Category</th><th>Action</th></tr>
                        </thead>
                        <tbody>
                            {loadingDownloads ? (
                                <tr><td colSpan={4} className="empty-row">Fetching official downloads from TU IOST...</td></tr>
                            ) : downloads.length > 0 ? (
                                downloads.map((it, idx) => (
                                    <tr key={idx}>
                                        <td>{it.sn || idx + 1}</td>
                                        <td><strong>{it.title}</strong></td>
                                        <td><span className="badge badge-green">{it.category || "Syllabus"}</span></td>
                                        <td>
                                            <button
                                                type="button"
                                                className="btn btn-blue btn-sm"
                                                onClick={() => setPdfPreview({ title: it.title, url: it.fileUrl })}
                                            >
                                                👁 Preview PDF
                                            </button>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr><td colSpan={4} className="empty-row">No downloads found. Click &quot;Run Full TU Sync&quot;.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <PdfModal pdf={pdfPreview} onClose={() => setPdfPreview(null)} />
        </div>
    );
}
