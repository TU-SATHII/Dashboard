"use client";

import { buildCleanPdfPreviewUrl, resolvePdfUrl } from "@/lib/api";

export default function PdfModal({ pdf, onClose }) {
    if (!pdf) return null;

    const embedUrl = buildCleanPdfPreviewUrl(pdf.url);
    const directUrl = resolvePdfUrl(pdf.url);

    return (
        <div
            className="db-modal-backdrop"
            onClick={e => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div className="db-modal wide">
                <div className="db-modal-header">
                    <h3>{pdf.title || "PDF Preview"}</h3>
                    <div style={{ display: "flex", gap: "8px" }}>
                        <a href={directUrl} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                            ↗ Open in New Tab
                        </a>
                        <button type="button" className="btn btn-secondary btn-sm" onClick={onClose} aria-label="Close">
                            ✕
                        </button>
                    </div>
                </div>
                <div className="db-modal-body pdf-mode">
                    <iframe src={embedUrl} title={pdf.title || "PDF Preview"} />
                </div>
            </div>
        </div>
    );
}
