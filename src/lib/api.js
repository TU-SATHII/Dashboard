// =====================================================================
// TU SATHI ADMIN DASHBOARD — CENTRALIZED API CLIENT
// Uses Next.js rewrite proxy (/api -> Backend)
// =====================================================================

export function getApiBase() {
    if (process.env.NEXT_PUBLIC_API_URL) {
        return process.env.NEXT_PUBLIC_API_URL.replace(/\/+$/, "");
    }
    return "/api";
}

export function getSiteUrl() {
    return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/+$/, "");
}

export function slugify(val) {
    return String(val || "")
        .trim()
        .toLowerCase()
        .replace(/&/g, "and")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "");
}

export function getAdminToken() {
    if (typeof window === "undefined") return "";
    return localStorage.getItem("tu_admin_token") || "";
}

export function resolvePdfUrl(rawPath) {
    if (!rawPath) return "";
    const val = String(rawPath).trim();
    if (/^https?:\/\//i.test(val)) return val;
    const clean = val.replace(/^\/+/, "");
    return `/${clean}`;
}

export function buildCleanPdfPreviewUrl(rawPath) {
    const full = resolvePdfUrl(rawPath);
    if (!full) return "";
    if (full.startsWith("/")) {
        return `${full}#toolbar=1&navpanes=0`;
    }
    if (/tu\.edu\.np|tuexam\.edu\.np|fomecd\.edu\.np|backend-8imn\.onrender\.com/i.test(full)) {
        return `${getApiBase()}/resources/proxy-pdf?url=${encodeURIComponent(full)}#toolbar=1&navpanes=0`;
    }
    return full;
}

async function request(endpoint, options = {}) {
    const url = `${getApiBase()}${endpoint.startsWith("/") ? endpoint : "/" + endpoint}`;
    const token = getAdminToken();
    const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;

    const headers = {
        ...(token ? { Authorization: `Bearer ${token}`, "X-Admin-Token": token } : {}),
        ...(isFormData ? {} : { "Content-Type": "application/json" }),
        ...(options.headers || {})
    };

    const res = await fetch(url, {
        cache: "no-store",
        ...options,
        headers
    });

    if ((res.status === 401 || res.status === 403) && typeof window !== "undefined" && !options.skipAuthRedirect) {
        localStorage.removeItem("tu_admin_token");
        window.location.replace("/login");
        throw new Error("Session expired. Please sign in again.");
    }

    const contentType = res.headers.get("content-type") || "";
    const data = contentType.includes("application/json") ? await res.json() : null;

    if (!res.ok) {
        throw new Error(data?.message || `Request failed (${res.status})`);
    }
    return data;
}

export const adminApi = {
    // Auth
    login(email, password) {
        return request("/auth/login", {
            method: "POST",
            body: JSON.stringify({ email, password }),
            skipAuthRedirect: true
        });
    },
    verify() {
        return request("/auth/verify", { skipAuthRedirect: true });
    },

    // Courses / Faculties
    getCourses: () => request("/courses").then(d => d?.courses || []),
    createCourse: payload => request("/courses", { method: "POST", body: JSON.stringify(payload) }),
    updateCourse: (id, payload) => request(`/courses/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
    deleteCourse: id => request(`/courses/${id}`, { method: "DELETE" }),

    // Subjects
    getSubjects: () => request("/subjects").then(d => d?.subjects || []),
    createSubject: payload => request("/subjects", { method: "POST", body: JSON.stringify(payload) }),
    updateSubject: (id, payload) => request(`/subjects/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
    deleteSubject: id => request(`/subjects/${id}`, { method: "DELETE" }),

    // Chapters
    getChapters: subjectId => request(`/subjects/${subjectId}/chapters`).then(d => d?.chapters || []),
    createChapter: (subjectId, formData) => request(`/subjects/${subjectId}/chapters`, { method: "POST", body: formData }),
    updateChapter: (subjectId, chapterId, formData) => request(`/subjects/${subjectId}/chapters/${chapterId}`, { method: "PUT", body: formData }),
    deleteChapter: (subjectId, chapterId) => request(`/subjects/${subjectId}/chapters/${chapterId}`, { method: "DELETE" }),

    // Subject Syllabus
    getSyllabus: subjectId => request(`/subjects/${subjectId}/syllabus`).then(d => d?.syllabus || null),
    updateSyllabus: (subjectId, payload) => request(`/subjects/${subjectId}/syllabus`, { method: "PUT", body: JSON.stringify(payload) }),

    // Subject Question Banks
    getQuestionBanks: subjectId => request(`/subjects/${subjectId}/question-banks`).then(d => d?.questionBanks || []),
    createQuestionBank: (subjectId, payload) => request(`/subjects/${subjectId}/question-banks`, { method: "POST", body: JSON.stringify(payload) }),
    updateQuestionBank: (subjectId, bankId, payload) => request(`/subjects/${subjectId}/question-banks/${bankId}`, { method: "PUT", body: JSON.stringify(payload) }),
    deleteQuestionBank: (subjectId, bankId) => request(`/subjects/${subjectId}/question-banks/${bankId}`, { method: "DELETE" }),

    // Resources (Notes / Syllabus / Old Questions / Board Papers)
    getResources: () => request("/resources").then(d => d?.resources || []),
    createResource: formData => request("/resources", { method: "POST", body: formData }),
    updateResource: (id, formData) => request(`/resources/${id}`, { method: "PUT", body: formData }),
    deleteResource: id => request(`/resources/${id}`, { method: "DELETE" }),

    // Notices / TU News
    getNotices: () => request("/notices").then(d => d?.notices || []),
    createNotice: payload => request("/notices", { method: "POST", body: JSON.stringify(payload) }),
    updateNotice: (id, payload) => request(`/notices/${id}`, { method: "PUT", body: JSON.stringify(payload) }),
    deleteNotice: id => request(`/notices/${id}`, { method: "DELETE" }),
    deleteAllNotices: () => request("/notices/delete-all", { method: "DELETE" }),

    // Contributions
    getContributions: (status = "") => request(`/contributions${status ? `?status=${encodeURIComponent(status)}` : ""}`).then(d => d?.contributions || []),
    getPendingCount: () => request("/contributions/pending/count").then(d => d?.pending || 0).catch(() => 0),
    approveContribution: (id, reviewNote = "Approved and published by admin") =>
        request(`/contributions/${id}/approve`, { method: "PATCH", body: JSON.stringify({ reviewNote }) }),
    rejectContribution: (id, reviewNote = "Rejected by admin") =>
        request(`/contributions/${id}/reject`, { method: "PATCH", body: JSON.stringify({ reviewNote }) }),
    deleteContribution: id => request(`/contributions/${id}`, { method: "DELETE" }),

    // Scraper
    syncTU: () => request("/scraper/sync", { method: "POST" }),
    getScrapedDownloads: (category = 8) => request(`/scraper/downloads?category=${category}`).then(d => d?.downloads || []),
    scrapeCustomUrl: url => request("/scraper/scrape-url", { method: "POST", body: JSON.stringify({ url }) }),

    // Inquiries & Subscribers
    getMessages: () => request("/messages").then(d => d?.messages || []),
    markMessageRead: id => request(`/messages/${id}/read`, { method: "PATCH" }),
    deleteMessage: id => request(`/messages/${id}`, { method: "DELETE" }),
    getSubscribers: () => request("/subscribers").then(d => d?.subscribers || []),
    deleteSubscriber: id => request(`/subscribers/${id}`, { method: "DELETE" })
};
