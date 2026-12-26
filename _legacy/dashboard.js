/* =====================================================================
   TU SATHI - SEPARATED ADMIN DASHBOARD LOGIC
   Full CRUD: Faculties, Subjects, Chapters, Resources (Notes/Syllabus/
   Old Questions/Board Papers), TU News, Contributed Notes, Official Sync
   ===================================================================== */

(function () {
    "use strict";

    // =================================================================
    // CONFIG & AUTH
    // =================================================================
    function detectBases() {
        const host = window.location.hostname;
        const port = window.location.port;
        if (host === "localhost" || host === "127.0.0.1") {
            if (port === "5000") {
                return { api: "/api", files: "" };
            }
            return { api: "http://localhost:5000/api", files: "http://localhost:5000" };
        }
        return {
            api: "https://backend-8imn.onrender.com/api",
            files: "https://backend-8imn.onrender.com"
        };
    }

    const { api: API_BASE, files: FILE_BASE } = detectBases();
    const ADMIN_TOKEN = localStorage.getItem("tu_admin_token");

    if (!ADMIN_TOKEN) {
        window.location.replace("login.html");
        return;
    }

    // Verify token silently with server
    fetch(`${API_BASE}/auth/verify`, {
        headers: { Authorization: "Bearer " + ADMIN_TOKEN }
    })
        .then(res => {
            if (res.status === 401 || res.status === 403) {
                localStorage.removeItem("tu_admin_token");
                window.location.replace("login.html");
            }
        })
        .catch(() => {});

    const emailLabel = document.getElementById("adminEmailLabel");
    if (emailLabel) {
        emailLabel.textContent = sessionStorage.getItem("tu_admin_email") || localStorage.getItem("tu_admin_email") || "Admin";
    }

    // =================================================================
    // STATE
    // =================================================================
    const state = {
        courses: [],
        subjects: [],
        resources: [],
        notices: [],
        contributions: [],
        activeResourceType: "",
        activeContribStatus: "pending",
        selectedChapterSubjectId: "",
        currentChapters: [],
        editingChapterId: null
    };

    // =================================================================
    // HELPERS
    // =================================================================
    function esc(str) {
        return String(str ?? "").replace(/[&<>"']/g, ch => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#039;"
        })[ch]);
    }

    function slugify(val) {
        return String(val || "")
            .trim()
            .toLowerCase()
            .replace(/&/g, "and")
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "");
    }

    function authHeaders(isJson = true) {
        const h = {
            Authorization: "Bearer " + ADMIN_TOKEN,
            "X-Admin-Token": ADMIN_TOKEN
        };
        if (isJson) h["Content-Type"] = "application/json";
        return h;
    }

    function resolvePdfUrl(rawPath) {
        if (!rawPath) return "";
        const val = String(rawPath).trim();
        if (/^https?:\/\//i.test(val)) return val;
        const clean = val.replace(/^\/+/, "");
        return `${FILE_BASE}/${clean}`;
    }

    function buildCleanPreviewUrl(rawPath) {
        const full = resolvePdfUrl(rawPath);
        if (!full) return "";
        const isSameOrigin = full.startsWith("/") || full.startsWith(window.location.origin);
        if (isSameOrigin) {
            return full + "#toolbar=1&navpanes=0";
        }
        // Proxy official TU PDFs so iframe shows ONLY the PDF cleanly
        if (/tu\.edu\.np|tuexam\.edu\.np|fomecd\.edu\.np|backend-8imn\.onrender\.com/i.test(full)) {
            return `${API_BASE}/resources/proxy-pdf?url=${encodeURIComponent(full)}#toolbar=1&navpanes=0`;
        }
        return full;
    }

    let toastTimer;
    function showToast(message, type = "info") {
        const el = document.getElementById("toast");
        const icon = type === "success" ? "bi-check-circle-fill" : type === "error" ? "bi-exclamation-triangle-fill" : "bi-info-circle-fill";
        el.innerHTML = `<i class="bi ${icon}"></i> <span>${esc(message)}</span>`;
        el.className = `db-toast show ${type}`;
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => el.classList.remove("show"), 3600);
    }

    function getCourseName(courseRef) {
        if (!courseRef) return "-";
        if (typeof courseRef === "object" && courseRef.name) return courseRef.name;
        const found = state.courses.find(c => String(c._id) === String(courseRef));
        return found ? found.name : "-";
    }

    function getSubjectName(subjectRef) {
        if (!subjectRef) return "-";
        if (typeof subjectRef === "object" && subjectRef.name) return subjectRef.name;
        const found = state.subjects.find(s => String(s._id) === String(subjectRef));
        return found ? found.name : "-";
    }

    function typeBadge(type) {
        const map = {
            syllabus: ["badge-green", "Syllabus"],
            notes: ["badge-blue", "Notes"],
            old_questions: ["badge-purple", "Old Questions"],
            papers: ["badge-amber", "Board Paper"]
        };
        const [cls, label] = map[type] || ["badge-gray", type || "PDF"];
        return `<span class="badge ${cls}">${esc(label)}</span>`;
    }

    // =================================================================
    // NAVIGATION
    // =================================================================
    const PAGE_TITLES = {
        overview: "Dashboard Overview",
        courses: "Faculties / Courses",
        subjects: "Subjects Management",
        chapters: "Chapters Content Manager",
        resources: "Notes, Syllabus, Old Questions & Board Papers",
        notices: "TU News & Announcements",
        contributions: "Contributed Notes Review",
        scraper: "TU Official Sync & Scraper",
        inquiries: "Messages & Subscribers"
    };

    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("sidebarOverlay");

    function closeMobileSidebar() {
        sidebar.classList.remove("open");
        overlay.classList.remove("open");
    }

    document.getElementById("menuBtn").addEventListener("click", () => {
        sidebar.classList.toggle("open");
        overlay.classList.toggle("open");
    });
    overlay.addEventListener("click", closeMobileSidebar);

    function switchSection(sectionId) {
        document.querySelectorAll(".db-nav-item").forEach(btn => {
            btn.classList.toggle("active", btn.dataset.section === sectionId);
        });
        document.querySelectorAll(".tab-section").forEach(sec => {
            sec.classList.toggle("active", sec.id === "sec-" + sectionId);
        });
        document.getElementById("pageTitle").textContent = PAGE_TITLES[sectionId] || "Dashboard";
        closeMobileSidebar();

        if (sectionId === "overview") refreshOverview();
        if (sectionId === "courses") renderCourses();
        if (sectionId === "subjects") renderSubjects();
        if (sectionId === "chapters") syncChapterSelectors();
        if (sectionId === "resources") renderResources();
        if (sectionId === "notices") renderNotices();
        if (sectionId === "contributions") loadContributions();
        if (sectionId === "scraper") loadScrapedDownloads();
        if (sectionId === "inquiries") loadInquiries();
    }

    document.querySelectorAll(".db-nav-item").forEach(btn => {
        btn.addEventListener("click", () => switchSection(btn.dataset.section));
    });

    document.querySelectorAll("[data-goto]").forEach(el => {
        el.addEventListener("click", () => switchSection(el.dataset.goto));
    });

    document.getElementById("logoutBtn").addEventListener("click", () => {
        localStorage.removeItem("tu_admin_token");
        sessionStorage.removeItem("tu_admin_email");
        window.location.href = "login.html";
    });

    // =================================================================
    // MODALS
    // =================================================================
    const formModal = document.getElementById("formModal");
    const modalForm = document.getElementById("modalForm");
    const modalTitle = document.getElementById("formModalTitle");
    const modalBody = document.getElementById("formModalBody");
    const modalSubmit = document.getElementById("formModalSubmit");
    let modalSubmitHandler = null;

    function openFormModal(title, html, submitLabel, onSubmit) {
        modalTitle.textContent = title;
        modalBody.innerHTML = html;
        modalSubmit.textContent = submitLabel || "Save";
        modalSubmitHandler = onSubmit;
        formModal.classList.add("open");
    }

    function closeFormModal() {
        formModal.classList.remove("open");
        modalSubmitHandler = null;
    }

    document.getElementById("formModalClose").addEventListener("click", closeFormModal);
    document.getElementById("formModalCancel").addEventListener("click", closeFormModal);
    formModal.addEventListener("click", e => {
        if (e.target === formModal) closeFormModal();
    });

    modalForm.addEventListener("submit", async e => {
        e.preventDefault();
        if (!modalSubmitHandler) return;
        const originalText = modalSubmit.textContent;
        modalSubmit.disabled = true;
        modalSubmit.textContent = "Saving...";
        try {
            const shouldClose = await modalSubmitHandler(new FormData(modalForm));
            if (shouldClose !== false) closeFormModal();
        } catch (err) {
            showToast(err.message || "Operation failed", "error");
        } finally {
            modalSubmit.disabled = false;
            modalSubmit.textContent = originalText;
        }
    });

    // PDF Preview Modal
    const pdfModal = document.getElementById("pdfModal");
    const pdfFrame = document.getElementById("pdfModalFrame");
    const pdfOpenTab = document.getElementById("pdfModalOpenTab");

    function openPdfPreview(title, rawPath) {
        const directUrl = resolvePdfUrl(rawPath);
        const embedUrl = buildCleanPreviewUrl(rawPath);
        document.getElementById("pdfModalTitle").textContent = title || "PDF Preview";
        pdfFrame.src = embedUrl;
        pdfOpenTab.href = directUrl;
        pdfModal.classList.add("open");
    }

    function closePdfPreview() {
        pdfModal.classList.remove("open");
        pdfFrame.src = "";
    }

    document.getElementById("pdfModalClose").addEventListener("click", closePdfPreview);
    pdfModal.addEventListener("click", e => {
        if (e.target === pdfModal) closePdfPreview();
    });

    // =================================================================
    // DATA LOADERS
    // =================================================================
    async function loadAllData() {
        try {
            const [cRes, sRes, rRes, nRes] = await Promise.all([
                fetch(`${API_BASE}/courses`, { cache: "no-store" }),
                fetch(`${API_BASE}/subjects`, { cache: "no-store" }),
                fetch(`${API_BASE}/resources`, { cache: "no-store" }),
                fetch(`${API_BASE}/notices`, { cache: "no-store" })
            ]);
            const [cData, sData, rData, nData] = await Promise.all([
                cRes.json(), sRes.json(), rRes.json(), nRes.json()
            ]);

            state.courses = cData.courses || [];
            state.subjects = sData.subjects || [];
            state.resources = rData.resources || [];
            state.notices = nData.notices || [];

            populateCourseFilterDropdowns();
            refreshOverview();
        } catch (err) {
            showToast("Failed to load initial data: " + err.message, "error");
        }

        // Load pending contributions count
        try {
            const pRes = await fetch(`${API_BASE}/contributions/pending/count`, {
                headers: authHeaders(false)
            });
            const pData = await pRes.json();
            const count = pData.pending || 0;
            updatePendingBadge(count);
        } catch (_) {}
    }

    function updatePendingBadge(count) {
        document.getElementById("statPending").textContent = count;
        const badge = document.getElementById("navPendingBadge");
        if (count > 0) {
            badge.textContent = count;
            badge.style.display = "inline-block";
        } else {
            badge.style.display = "none";
        }
    }

    function populateCourseFilterDropdowns() {
        const opts = state.courses
            .map(c => `<option value="${esc(c._id)}">${esc(c.name)} — ${esc(c.subtitle || "")}</option>`)
            .join("");

        const filterSub = document.getElementById("filterSubCourse");
        if (filterSub) {
            const prev = filterSub.value;
            filterSub.innerHTML = `<option value="">All Faculties</option>${opts}`;
            filterSub.value = prev;
        }

        const filterRes = document.getElementById("filterResCourse");
        if (filterRes) {
            const prev = filterRes.value;
            filterRes.innerHTML = `<option value="">All Faculties</option>${opts}`;
            filterRes.value = prev;
        }

        const chCourse = document.getElementById("chCourseSelect");
        if (chCourse) {
            const prev = chCourse.value;
            chCourse.innerHTML = `<option value="">Select Faculty...</option>${opts}`;
            chCourse.value = prev;
        }
    }

    function refreshOverview() {
        const totalChapters = state.subjects.reduce((acc, s) => acc + (Array.isArray(s.chapters) ? s.chapters.length : 0), 0);
        document.getElementById("statCourses").textContent = state.courses.length;
        document.getElementById("statSubjects").textContent = state.subjects.length;
        document.getElementById("statChapters").textContent = totalChapters;
        document.getElementById("statResources").textContent = state.resources.length;
        document.getElementById("statNotices").textContent = state.notices.length;

        const tbody = document.getElementById("overviewNoticesBody");
        if (!state.notices.length) {
            tbody.innerHTML = `<tr><td colspan="5" class="empty-row">No news posted yet. Click "Sync Official TU Data" or "Post News".</td></tr>`;
            return;
        }
        tbody.innerHTML = state.notices.slice(0, 6).map(n => `
            <tr>
                <td><strong>${esc(n.title)}</strong></td>
                <td><span class="badge badge-green">${esc(n.faculty || "All")}</span></td>
                <td><span class="badge badge-gray">${esc(n.category || "Notice")}</span></td>
                <td>${esc(n.date || "-")}</td>
                <td><a href="${esc(n.link)}" target="_blank" class="btn btn-secondary btn-sm"><i class="bi bi-box-arrow-up-right"></i> Open</a></td>
            </tr>
        `).join("");
    }

    // =================================================================
    // COURSES / FACULTIES CRUD
    // =================================================================
    function renderCourses() {
        const q = (document.getElementById("searchCourses").value || "").toLowerCase().trim();
        const list = state.courses.filter(c =>
            !q || c.name.toLowerCase().includes(q) || (c.subtitle || "").toLowerCase().includes(q)
        );
        const tbody = document.getElementById("coursesBody");
        if (!list.length) {
            tbody.innerHTML = `<tr><td colspan="6" class="empty-row">No faculties found.</td></tr>`;
            return;
        }
        tbody.innerHTML = list.map(c => `
            <tr>
                <td style="font-size:20px;">${esc(c.icon || "🎓")}</td>
                <td><strong>${esc(c.name)}</strong></td>
                <td><span class="slug-preview">${esc(c.slug || slugify(c.name))}</span></td>
                <td>${esc(c.subtitle || "")}</td>
                <td><span class="badge ${c.structureType === "yearly" ? "badge-amber" : "badge-blue"}">${esc(c.structureType)}</span></td>
                <td class="actions-cell">
                    <button class="btn btn-secondary btn-sm" data-edit-course="${esc(c._id)}"><i class="bi bi-pencil"></i> Edit</button>
                    <button class="btn btn-danger btn-sm" data-del-course="${esc(c._id)}"><i class="bi bi-trash"></i> Delete</button>
                </td>
            </tr>
        `).join("");

        tbody.querySelectorAll("[data-edit-course]").forEach(btn => {
            btn.addEventListener("click", () => {
                const c = state.courses.find(x => x._id === btn.dataset.editCourse);
                if (c) openCourseModal(c);
            });
        });
        tbody.querySelectorAll("[data-del-course]").forEach(btn => {
            btn.addEventListener("click", () => deleteCourse(btn.dataset.delCourse));
        });
    }

    function openCourseModal(course = null) {
        const isEdit = Boolean(course);
        const html = `
            <div class="form-grid">
                <div class="form-group">
                    <label class="form-label">Faculty / Course Name *</label>
                    <input name="name" id="mCourseName" class="form-input" value="${esc(course?.name || "")}" placeholder="e.g. BSc CSIT, BCA, BBA" required>
                    <span class="form-hint">URL Slug: <span class="slug-preview" id="mCourseSlugPreview">${esc(course?.slug || slugify(course?.name || ""))}</span></span>
                </div>
                <div class="form-group">
                    <label class="form-label">Icon (Emoji)</label>
                    <input name="icon" class="form-input" value="${esc(course?.icon || "🎓")}" placeholder="🎓">
                </div>
            </div>
            <div class="form-group">
                <label class="form-label">Full Name / Subtitle *</label>
                <input name="subtitle" class="form-input" value="${esc(course?.subtitle || "")}" placeholder="e.g. Bachelor of Science in CS & IT" required>
            </div>
            <div class="form-group">
                <label class="form-label">System Structure *</label>
                <select name="structureType" class="form-select">
                    <option value="semester" ${course?.structureType !== "yearly" ? "selected" : ""}>Semester System (8 Semesters)</option>
                    <option value="yearly" ${course?.structureType === "yearly" ? "selected" : ""}>Yearly System (4 Years)</option>
                </select>
            </div>
            <div class="form-group">
                <label class="form-label">Description *</label>
                <textarea name="description" class="form-textarea" rows="3" required placeholder="Short overview of this faculty...">${esc(course?.description || "")}</textarea>
            </div>
        `;

        openFormModal(isEdit ? "Edit Faculty / Course" : "Add New Faculty / Course", html, isEdit ? "Update Faculty" : "Create Faculty", async fd => {
            const payload = {
                name: fd.get("name").trim(),
                subtitle: fd.get("subtitle").trim(),
                structureType: fd.get("structureType"),
                icon: fd.get("icon").trim() || "🎓",
                description: fd.get("description").trim()
            };
            const url = isEdit ? `${API_BASE}/courses/${course._id}` : `${API_BASE}/courses`;
            const res = await fetch(url, {
                method: isEdit ? "PUT" : "POST",
                headers: authHeaders(),
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed to save course");
            showToast(data.message || "Saved!", "success");
            await loadAllData();
            renderCourses();
        });

        const nameEl = document.getElementById("mCourseName");
        const slugEl = document.getElementById("mCourseSlugPreview");
        nameEl.addEventListener("input", () => { slugEl.textContent = slugify(nameEl.value); });
    }

    async function deleteCourse(id) {
        const c = state.courses.find(x => x._id === id);
        if (!confirm(`Delete faculty "${c?.name || ""}"?`)) return;
        try {
            const res = await fetch(`${API_BASE}/courses/${id}`, {
                method: "DELETE",
                headers: authHeaders(false)
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Cannot delete faculty");
            showToast("Faculty deleted", "success");
            await loadAllData();
            renderCourses();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    document.getElementById("btnNewCourse").addEventListener("click", () => openCourseModal());
    document.getElementById("qaAddCourse").addEventListener("click", () => openCourseModal());
    document.getElementById("searchCourses").addEventListener("input", renderCourses);

    // =================================================================
    // SUBJECTS CRUD
    // =================================================================
    function renderSubjects() {
        const courseFilter = document.getElementById("filterSubCourse").value;
        const levelFilter = document.getElementById("filterSubLevel").value;
        const q = (document.getElementById("searchSubjects").value || "").toLowerCase().trim();

        const filtered = state.subjects.filter(s => {
            const cId = typeof s.courseId === "object" ? s.courseId?._id : s.courseId;
            if (courseFilter && String(cId) !== String(courseFilter)) return false;
            if (levelFilter && Number(s.level) !== Number(levelFilter)) return false;
            if (q && !(s.name.toLowerCase().includes(q) || (s.code || "").toLowerCase().includes(q))) return false;
            return true;
        });

        const tbody = document.getElementById("subjectsBody");
        if (!filtered.length) {
            tbody.innerHTML = `<tr><td colspan="6" class="empty-row">No subjects match your filters.</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map(s => {
            const cId = typeof s.courseId === "object" ? s.courseId?._id : s.courseId;
            const chCount = Array.isArray(s.chapters) ? s.chapters.length : 0;
            const slug = s.slug || slugify(s.name);
            return `
                <tr>
                    <td>
                        <strong>${esc(s.name)}</strong><br>
                        <span class="slug-preview">${esc(slug)}</span>
                    </td>
                    <td>${esc(s.code || "-")}</td>
                    <td><span class="badge badge-green">${esc(getCourseName(s.courseId))}</span></td>
                    <td><span class="badge badge-amber">Sem/Yr ${esc(s.level)}</span></td>
                    <td><span class="badge ${chCount > 0 ? "badge-blue" : "badge-gray"}">${chCount} ch</span></td>
                    <td class="actions-cell">
                        <button class="btn btn-blue btn-sm" data-manage-ch="${esc(s._id)}" data-manage-ch-course="${esc(cId)}"><i class="bi bi-journal-text"></i> Chapters</button>
                        <button class="btn btn-secondary btn-sm" data-edit-sub="${esc(s._id)}"><i class="bi bi-pencil"></i></button>
                        <button class="btn btn-danger btn-sm" data-del-sub="${esc(s._id)}"><i class="bi bi-trash"></i></button>
                    </td>
                </tr>
            `;
        }).join("");

        tbody.querySelectorAll("[data-manage-ch]").forEach(btn => {
            btn.addEventListener("click", () => {
                document.getElementById("chCourseSelect").value = btn.dataset.manageChCourse;
                syncChapterSelectors(btn.dataset.manageCh);
                switchSection("chapters");
            });
        });
        tbody.querySelectorAll("[data-edit-sub]").forEach(btn => {
            btn.addEventListener("click", () => {
                const s = state.subjects.find(x => x._id === btn.dataset.editSub);
                if (s) openSubjectModal(s);
            });
        });
        tbody.querySelectorAll("[data-del-sub]").forEach(btn => {
            btn.addEventListener("click", () => deleteSubject(btn.dataset.delSub));
        });
    }

    function openSubjectModal(subject = null) {
        const isEdit = Boolean(subject);
        const currentCourseId = typeof subject?.courseId === "object" ? subject.courseId?._id : (subject?.courseId || state.courses[0]?._id || "");
        const courseOpts = state.courses.map(c =>
            `<option value="${esc(c._id)}" ${String(c._id) === String(currentCourseId) ? "selected" : ""}>${esc(c.name)}</option>`
        ).join("");
        const levelOpts = [1, 2, 3, 4, 5, 6, 7, 8].map(n =>
            `<option value="${n}" ${Number(subject?.level || 1) === n ? "selected" : ""}>Level ${n} (Sem/Yr ${n})</option>`
        ).join("");

        const html = `
            <div class="form-grid">
                <div class="form-group">
                    <label class="form-label">Faculty / Course *</label>
                    <select name="courseId" class="form-select" required>${courseOpts}</select>
                </div>
                <div class="form-group">
                    <label class="form-label">Semester / Year *</label>
                    <select name="level" class="form-select" required>${levelOpts}</select>
                </div>
            </div>
            <div class="form-grid">
                <div class="form-group">
                    <label class="form-label">Subject Name *</label>
                    <input name="name" id="mSubName" class="form-input" value="${esc(subject?.name || "")}" placeholder="e.g. Data Structures and Algorithms" required>
                    <span class="form-hint">URL Slug: <span class="slug-preview" id="mSubSlugPreview">${esc(subject?.slug || slugify(subject?.name || ""))}</span></span>
                </div>
                <div class="form-group">
                    <label class="form-label">Subject Code</label>
                    <input name="code" class="form-input" value="${esc(subject?.code || "")}" placeholder="e.g. CSC206">
                </div>
            </div>
            <div class="form-group">
                <label class="form-label">Short Description</label>
                <textarea name="description" class="form-textarea" rows="3" placeholder="Brief summary of the subject...">${esc(subject?.description || "")}</textarea>
            </div>
        `;

        openFormModal(isEdit ? "Edit Subject" : "Add New Subject", html, isEdit ? "Update Subject" : "Create Subject", async fd => {
            const payload = {
                courseId: fd.get("courseId"),
                level: Number(fd.get("level")),
                name: fd.get("name").trim(),
                code: fd.get("code").trim(),
                description: fd.get("description").trim()
            };
            const url = isEdit ? `${API_BASE}/subjects/${subject._id}` : `${API_BASE}/subjects`;
            const res = await fetch(url, {
                method: isEdit ? "PUT" : "POST",
                headers: authHeaders(),
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed to save subject");
            showToast(data.message || "Subject saved!", "success");
            await loadAllData();
            renderSubjects();
        });

        const nEl = document.getElementById("mSubName");
        const sEl = document.getElementById("mSubSlugPreview");
        nEl.addEventListener("input", () => { sEl.textContent = slugify(nEl.value); });
    }

    async function deleteSubject(id) {
        const s = state.subjects.find(x => x._id === id);
        if (!confirm(`Delete subject "${s?.name || ""}" and its chapters?`)) return;
        try {
            const res = await fetch(`${API_BASE}/subjects/${id}`, {
                method: "DELETE",
                headers: authHeaders(false)
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Delete failed");
            showToast("Subject deleted", "success");
            await loadAllData();
            renderSubjects();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    document.getElementById("btnNewSubject").addEventListener("click", () => openSubjectModal());
    document.getElementById("qaAddSubject").addEventListener("click", () => openSubjectModal());
    document.getElementById("filterSubCourse").addEventListener("change", renderSubjects);
    document.getElementById("filterSubLevel").addEventListener("change", renderSubjects);
    document.getElementById("searchSubjects").addEventListener("input", renderSubjects);

    // =================================================================
    // CHAPTERS CRUD
    // =================================================================
    const chCourseSelect = document.getElementById("chCourseSelect");
    const chSubjectSelect = document.getElementById("chSubjectSelect");
    const btnNewChapter = document.getElementById("btnNewChapter");
    const saveChapterBtn = document.getElementById("saveChapterBtn");
    const deleteChapterBtn = document.getElementById("deleteChapterBtn");
    const previewSubjectLink = document.getElementById("previewSubjectLink");

    function syncChapterSelectors(targetSubjectId = null) {
        const courseId = chCourseSelect.value;
        const matchingSubjects = courseId
            ? state.subjects.filter(s => {
                const cId = typeof s.courseId === "object" ? s.courseId?._id : s.courseId;
                return String(cId) === String(courseId);
            })
            : state.subjects;

        chSubjectSelect.innerHTML = `<option value="">Select Subject...</option>` + matchingSubjects
            .map(s => `<option value="${esc(s._id)}">Sem/Yr ${s.level}: ${esc(s.name)} ${s.code ? "(" + esc(s.code) + ")" : ""}</option>`)
            .join("");

        if (targetSubjectId) {
            chSubjectSelect.value = targetSubjectId;
            loadSubjectChapters(targetSubjectId);
        } else if (state.selectedChapterSubjectId && matchingSubjects.some(s => s._id === state.selectedChapterSubjectId)) {
            chSubjectSelect.value = state.selectedChapterSubjectId;
            loadSubjectChapters(state.selectedChapterSubjectId);
        } else {
            resetChapterEditor();
            document.getElementById("chapterCountLabel").textContent = "0";
            document.getElementById("chaptersList").innerHTML = `<div class="empty-row" style="background:#f8fafc; border-radius:8px; border:1px dashed #cbd5e1;">Select a subject to manage its chapters.</div>`;
            btnNewChapter.disabled = true;
            saveChapterBtn.disabled = true;
            previewSubjectLink.style.display = "none";
        }
    }

    async function loadSubjectChapters(subjectId) {
        state.selectedChapterSubjectId = subjectId;
        if (!subjectId) {
            syncChapterSelectors();
            return;
        }
        btnNewChapter.disabled = false;
        saveChapterBtn.disabled = false;

        const subj = state.subjects.find(s => s._id === subjectId);
        if (subj) {
            const cSlug = slugify(getCourseName(subj.courseId));
            const sSlug = subj.slug || slugify(subj.name);
            previewSubjectLink.href = `/subject.html?course=${encodeURIComponent(cSlug)}&semester=${encodeURIComponent(subj.level)}&slug=${encodeURIComponent(sSlug)}`;
            previewSubjectLink.style.display = "inline-flex";
        }

        try {
            const res = await fetch(`${API_BASE}/subjects/${subjectId}/chapters`, { cache: "no-store" });
            const data = await res.json();
            state.currentChapters = data.chapters || [];
            renderChaptersList();
            if (state.currentChapters.length > 0 && !state.editingChapterId) {
                editChapter(state.currentChapters[0]);
            } else if (state.currentChapters.length === 0) {
                prepareNewChapter();
            }
        } catch (err) {
            showToast("Failed to load chapters: " + err.message, "error");
        }
    }

    function renderChaptersList() {
        const listEl = document.getElementById("chaptersList");
        document.getElementById("chapterCountLabel").textContent = state.currentChapters.length;

        if (!state.currentChapters.length) {
            listEl.innerHTML = `<div class="empty-row" style="background:#f8fafc; border-radius:8px; border:1px dashed #cbd5e1;">No chapters yet. Add Chapter 1 using the form →</div>`;
            return;
        }

        listEl.innerHTML = state.currentChapters.map(ch => `
            <div class="chapter-item ${state.editingChapterId === ch._id ? "active" : ""}" data-ch-id="${esc(ch._id)}">
                <div>
                    <strong>Chapter ${esc(ch.number)}: ${esc(ch.title)}</strong>
                    ${ch.summary ? `<small>${esc(ch.summary)}</small>` : ""}
                    ${ch.pdfUrl ? `<small style="color:#2563eb;"><i class="bi bi-file-earmark-pdf"></i> PDF attached</small>` : ""}
                </div>
                <i class="bi bi-chevron-right" style="color:#94a3b8;"></i>
            </div>
        `).join("");

        listEl.querySelectorAll(".chapter-item").forEach(el => {
            el.addEventListener("click", () => {
                const ch = state.currentChapters.find(c => c._id === el.dataset.chId);
                if (ch) editChapter(ch);
            });
        });
    }

    function resetChapterEditor() {
        state.editingChapterId = null;
        document.getElementById("chapterIdInput").value = "";
        document.getElementById("chapterNumber").value = state.currentChapters.length + 1;
        document.getElementById("chapterTitle").value = "";
        document.getElementById("chapterSummary").value = "";
        document.getElementById("chapterContent").value = "";
        document.getElementById("chapterPdfUrl").value = "";
        document.getElementById("chapterPdfFile").value = "";
        deleteChapterBtn.style.display = "none";
        document.getElementById("chapterEditorTitle").textContent = "Add New Chapter";
    }

    function prepareNewChapter() {
        resetChapterEditor();
        renderChaptersList();
        document.getElementById("chapterTitle").focus();
    }

    function editChapter(ch) {
        state.editingChapterId = ch._id;
        document.getElementById("chapterIdInput").value = ch._id;
        document.getElementById("chapterNumber").value = ch.number || 1;
        document.getElementById("chapterTitle").value = ch.title || "";
        document.getElementById("chapterSummary").value = ch.summary || "";
        document.getElementById("chapterContent").value = ch.content || "";
        document.getElementById("chapterPdfUrl").value = ch.pdfUrl || "";
        document.getElementById("chapterPdfFile").value = "";
        deleteChapterBtn.style.display = "inline-flex";
        document.getElementById("chapterEditorTitle").textContent = `Edit Chapter ${ch.number}: ${ch.title}`;
        renderChaptersList();
    }

    chCourseSelect.addEventListener("change", () => syncChapterSelectors());
    chSubjectSelect.addEventListener("change", e => {
        state.editingChapterId = null;
        loadSubjectChapters(e.target.value);
    });
    btnNewChapter.addEventListener("click", prepareNewChapter);

    // Quick content toolbar
    document.querySelectorAll("[data-insert]").forEach(btn => {
        btn.addEventListener("click", () => {
            const ta = document.getElementById("chapterContent");
            const snippets = {
                heading: `\n<h3>Section Heading</h3>\n`,
                para: `\n<p>Write your explanation here...</p>\n`,
                list: `\n<ul>\n  <li><strong>Point 1:</strong> Explanation</li>\n  <li><strong>Point 2:</strong> Explanation</li>\n</ul>\n`,
                code: `\n<pre><code>// Example code\n</code></pre>\n`,
                tip: `\n<p><em>Exam Tip:</em> Important point to remember for TU board exams.</p>\n`
            };
            const text = snippets[btn.dataset.insert] || "";
            const start = ta.selectionStart || ta.value.length;
            ta.value = ta.value.slice(0, start) + text + ta.value.slice(start);
            ta.focus();
        });
    });

    document.getElementById("chapterForm").addEventListener("submit", async e => {
        e.preventDefault();
        if (!state.selectedChapterSubjectId) {
            showToast("Please select a subject first.", "error");
            return;
        }
        const chapterId = document.getElementById("chapterIdInput").value;
        const fd = new FormData();
        fd.append("number", document.getElementById("chapterNumber").value);
        fd.append("title", document.getElementById("chapterTitle").value.trim());
        fd.append("summary", document.getElementById("chapterSummary").value.trim());
        fd.append("content", document.getElementById("chapterContent").value);
        fd.append("pdfUrl", document.getElementById("chapterPdfUrl").value.trim());
        const fileEl = document.getElementById("chapterPdfFile");
        if (fileEl.files.length > 0) fd.append("pdf", fileEl.files[0]);

        const isEdit = Boolean(chapterId);
        const url = isEdit
            ? `${API_BASE}/subjects/${state.selectedChapterSubjectId}/chapters/${chapterId}`
            : `${API_BASE}/subjects/${state.selectedChapterSubjectId}/chapters`;

        saveChapterBtn.disabled = true;
        try {
            const res = await fetch(url, {
                method: isEdit ? "PUT" : "POST",
                headers: authHeaders(false),
                body: fd
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed to save chapter");
            showToast(data.message || "Chapter saved!", "success");
            state.currentChapters = data.chapters || [];
            if (data.chapter) editChapter(data.chapter);
            await loadAllData();
        } catch (err) {
            showToast(err.message, "error");
        } finally {
            saveChapterBtn.disabled = false;
        }
    });

    deleteChapterBtn.addEventListener("click", async () => {
        const chapterId = document.getElementById("chapterIdInput").value;
        if (!chapterId || !confirm("Delete this chapter?")) return;
        try {
            const res = await fetch(`${API_BASE}/subjects/${state.selectedChapterSubjectId}/chapters/${chapterId}`, {
                method: "DELETE",
                headers: authHeaders(false)
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Delete failed");
            showToast("Chapter deleted", "success");
            state.currentChapters = data.chapters || [];
            resetChapterEditor();
            renderChaptersList();
            await loadAllData();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    // =================================================================
    // RESOURCES CRUD (SYLLABUS / NOTES / OLD QUESTIONS / BOARD PAPERS)
    // =================================================================
    function renderResources() {
        const courseFilter = document.getElementById("filterResCourse").value;
        const q = (document.getElementById("searchResources").value || "").toLowerCase().trim();

        const filtered = state.resources.filter(r => {
            if (state.activeResourceType && r.type !== state.activeResourceType) return false;
            const cId = typeof r.courseId === "object" ? r.courseId?._id : r.courseId;
            if (courseFilter && String(cId) !== String(courseFilter)) return false;
            const sName = getSubjectName(r.subjectId).toLowerCase();
            if (q && !(r.title.toLowerCase().includes(q) || sName.includes(q))) return false;
            return true;
        });

        const tbody = document.getElementById("resourcesBody");
        if (!filtered.length) {
            tbody.innerHTML = `<tr><td colspan="6" class="empty-row">No PDF resources found. Click "Add PDF Resource" to upload one.</td></tr>`;
            return;
        }

        tbody.innerHTML = filtered.map(r => `
            <tr>
                <td>
                    <strong>${esc(r.title)}</strong>
                    ${r.year ? `<span class="badge badge-gray" style="margin-left:6px;">${esc(r.year)}</span>` : ""}
                    ${r.contributorName ? `<br><small style="color:#64748b;">By ${esc(r.contributorName)}</small>` : ""}
                </td>
                <td>${typeBadge(r.type)}</td>
                <td>
                    <span class="badge badge-green">${esc(getCourseName(r.courseId))}</span>
                    <div style="font-size:12px; color:#475569; margin-top:2px;">${esc(getSubjectName(r.subjectId))}</div>
                </td>
                <td>Level ${esc(r.level)}</td>
                <td><span class="badge badge-gray">${esc(r.source || (r.isExternal ? "TU Official" : "Admin"))}</span></td>
                <td class="actions-cell">
                    <button class="btn btn-blue btn-sm" data-view-res="${esc(r._id)}"><i class="bi bi-eye"></i> PDF</button>
                    <button class="btn btn-secondary btn-sm" data-edit-res="${esc(r._id)}"><i class="bi bi-pencil"></i></button>
                    <button class="btn btn-danger btn-sm" data-del-res="${esc(r._id)}"><i class="bi bi-trash"></i></button>
                </td>
            </tr>
        `).join("");

        tbody.querySelectorAll("[data-view-res]").forEach(btn => {
            btn.addEventListener("click", () => {
                const r = state.resources.find(x => x._id === btn.dataset.viewRes);
                if (r) openPdfPreview(r.title, r.filePath);
            });
        });
        tbody.querySelectorAll("[data-edit-res]").forEach(btn => {
            btn.addEventListener("click", () => {
                const r = state.resources.find(x => x._id === btn.dataset.editRes);
                if (r) openResourceModal(r);
            });
        });
        tbody.querySelectorAll("[data-del-res]").forEach(btn => {
            btn.addEventListener("click", () => deleteResource(btn.dataset.delRes));
        });
    }

    function openResourceModal(resource = null) {
        const isEdit = Boolean(resource);
        const defaultCourseId = typeof resource?.courseId === "object" ? resource.courseId?._id : (resource?.courseId || state.courses[0]?._id || "");
        const defaultSubjectId = typeof resource?.subjectId === "object" ? resource.subjectId?._id : (resource?.subjectId || "");

        const courseOpts = state.courses.map(c =>
            `<option value="${esc(c._id)}" ${String(c._id) === String(defaultCourseId) ? "selected" : ""}>${esc(c.name)}</option>`
        ).join("");

        const html = `
            <div class="form-grid">
                <div class="form-group">
                    <label class="form-label">Faculty / Course *</label>
                    <select name="courseId" id="mResCourse" class="form-select" ${isEdit ? "disabled" : "required"}>${courseOpts}</select>
                </div>
                <div class="form-group">
                    <label class="form-label">Subject *</label>
                    <select name="subjectId" id="mResSubject" class="form-select" ${isEdit ? "disabled" : "required"}></select>
                </div>
            </div>
            <div class="form-grid">
                <div class="form-group">
                    <label class="form-label">Resource Type *</label>
                    <select name="type" class="form-select" required>
                        <option value="syllabus" ${resource?.type === "syllabus" ? "selected" : ""}>Syllabus (PDF)</option>
                        <option value="notes" ${(!resource || resource?.type === "notes") ? "selected" : ""}>Notes (PDF)</option>
                        <option value="old_questions" ${resource?.type === "old_questions" ? "selected" : ""}>Old Questions (PDF)</option>
                        <option value="papers" ${resource?.type === "papers" ? "selected" : ""}>Board Paper (PDF)</option>
                    </select>
                </div>
                <div class="form-group">
                    <label class="form-label">Semester / Year Level *</label>
                    <input name="level" id="mResLevel" type="number" min="1" max="8" class="form-input" value="${esc(resource?.level || 1)}" required>
                </div>
                <div class="form-group">
                    <label class="form-label">Exam Year (Optional)</label>
                    <input name="year" class="form-input" value="${esc(resource?.year || "")}" placeholder="e.g. 2081">
                </div>
            </div>
            <div class="form-group">
                <label class="form-label">Document Title *</label>
                <input name="title" class="form-input" value="${esc(resource?.title || "")}" placeholder="e.g. DSA Official Syllabus / Chapter 1 Notes" required>
            </div>
            <div class="form-group">
                <label class="form-label">Description (Optional)</label>
                <input name="description" class="form-input" value="${esc(resource?.description || "")}" placeholder="Short note about this PDF">
            </div>
            <div class="form-grid">
                <div class="form-group">
                    <label class="form-label">Upload PDF File</label>
                    <input name="file" type="file" accept=".pdf" class="form-input">
                    <span class="form-hint">Max 15 MB. Only valid PDF files.</span>
                </div>
                <div class="form-group">
                    <label class="form-label">OR External TU PDF URL</label>
                    <input name="filePath" type="url" class="form-input" value="${esc(resource?.isExternal ? resource.filePath : "")}" placeholder="https://portal.tu.edu.np/downloads/...pdf">
                </div>
            </div>
        `;

        openFormModal(isEdit ? "Edit PDF Resource" : "Add PDF Resource", html, isEdit ? "Update Resource" : "Upload & Save", async fd => {
            if (isEdit) {
                const res = await fetch(`${API_BASE}/resources/${resource._id}`, {
                    method: "PUT",
                    headers: authHeaders(false),
                    body: fd
                });
                const data = await res.json();
                if (!res.ok || !data.success) throw new Error(data.message || "Update failed");
                showToast("Resource updated!", "success");
            } else {
                const file = fd.get("file");
                const hasFile = file && file.size > 0;
                const extUrl = String(fd.get("filePath") || "").trim();
                if (!hasFile && !extUrl) {
                    throw new Error("Please upload a PDF file OR paste an external PDF URL.");
                }
                const res = await fetch(`${API_BASE}/resources`, {
                    method: "POST",
                    headers: authHeaders(false),
                    body: fd
                });
                const data = await res.json();
                if (!res.ok || !data.success) throw new Error(data.message || "Upload failed");
                showToast("PDF resource saved!", "success");
            }
            await loadAllData();
            renderResources();
        });

        const cSel = document.getElementById("mResCourse");
        const sSel = document.getElementById("mResSubject");
        const lInp = document.getElementById("mResLevel");

        function fillModalSubjects(cid, preselectId = "") {
            const subs = state.subjects.filter(s => {
                const id = typeof s.courseId === "object" ? s.courseId?._id : s.courseId;
                return String(id) === String(cid);
            });
            sSel.innerHTML = subs.length
                ? subs.map(s => `<option value="${esc(s._id)}" data-level="${s.level}" ${String(s._id) === String(preselectId) ? "selected" : ""}>Sem/Yr ${s.level}: ${esc(s.name)}</option>`).join("")
                : `<option value="">No subjects in this faculty</option>`;
            if (!isEdit && subs.length) {
                const selectedOpt = sSel.options[sSel.selectedIndex];
                if (selectedOpt?.dataset?.level) lInp.value = selectedOpt.dataset.level;
            }
        }

        fillModalSubjects(defaultCourseId, defaultSubjectId);
        cSel.addEventListener("change", () => fillModalSubjects(cSel.value));
        sSel.addEventListener("change", () => {
            const opt = sSel.options[sSel.selectedIndex];
            if (opt?.dataset?.level) lInp.value = opt.dataset.level;
        });
    }

    async function deleteResource(id) {
        if (!confirm("Delete this PDF resource permanently?")) return;
        try {
            const res = await fetch(`${API_BASE}/resources/${id}`, {
                method: "DELETE",
                headers: authHeaders(false)
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Delete failed");
            showToast("Resource deleted", "success");
            await loadAllData();
            renderResources();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    document.getElementById("resourceTypeTabs").querySelectorAll(".sub-tab").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll("#resourceTypeTabs .sub-tab").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            state.activeResourceType = btn.dataset.rtype;
            renderResources();
        });
    });
    document.getElementById("btnNewResource").addEventListener("click", () => openResourceModal());
    document.getElementById("qaAddResource").addEventListener("click", () => openResourceModal());
    document.getElementById("topQuickAddBtn").addEventListener("click", () => openResourceModal());
    document.getElementById("filterResCourse").addEventListener("change", renderResources);
    document.getElementById("searchResources").addEventListener("input", renderResources);

    // =================================================================
    // TU NEWS & NOTICES CRUD
    // =================================================================
    function renderNotices() {
        const facultyFilter = (document.getElementById("filterNoticeFaculty").value || "").toLowerCase();
        const q = (document.getElementById("searchNotices").value || "").toLowerCase().trim();

        const filtered = state.notices.filter(n => {
            if (facultyFilter && String(n.faculty || "All").toLowerCase() !== facultyFilter) return false;
            if (q && !(n.title.toLowerCase().includes(q) || (n.description || "").toLowerCase().includes(q))) return false;
            return true;
        });

        const tbody = document.getElementById("noticesBody");
        if (!filtered.length) {
            tbody.innerHTML = `<tr><td colspan="5" class="empty-row">No news/announcements found.</td></tr>`;
            return;
        }
        tbody.innerHTML = filtered.map(n => `
            <tr>
                <td>
                    <strong>${esc(n.title)}</strong>
                    <div style="font-size:12px; color:#64748b; max-width:440px;">${esc((n.description || "").slice(0, 120))}</div>
                </td>
                <td><span class="badge badge-green">${esc(n.faculty || "All")}</span></td>
                <td><span class="badge badge-blue">${esc(n.category || "Notice")}</span></td>
                <td>${esc(n.date || "-")}</td>
                <td class="actions-cell">
                    <a href="${esc(n.link)}" target="_blank" class="btn btn-secondary btn-sm"><i class="bi bi-box-arrow-up-right"></i></a>
                    ${n._id ? `
                        <button class="btn btn-secondary btn-sm" data-edit-notice="${esc(n._id)}"><i class="bi bi-pencil"></i></button>
                        <button class="btn btn-danger btn-sm" data-del-notice="${esc(n._id)}"><i class="bi bi-trash"></i></button>
                    ` : ""}
                </td>
            </tr>
        `).join("");

        tbody.querySelectorAll("[data-edit-notice]").forEach(btn => {
            btn.addEventListener("click", () => {
                const n = state.notices.find(x => x._id === btn.dataset.editNotice);
                if (n) openNoticeModal(n);
            });
        });
        tbody.querySelectorAll("[data-del-notice]").forEach(btn => {
            btn.addEventListener("click", () => deleteNotice(btn.dataset.delNotice));
        });
    }

    function openNoticeModal(notice = null) {
        const isEdit = Boolean(notice);
        const faculties = ["All", "BSc CSIT", "BCA", "BBA", "BBS", "BIT", "BSC", "BA", "BIM", "BHM", "B.Ed", "IOST"];
        const categories = ["Notice", "Exam", "Result", "Admission", "Syllabus", "Scholarship"];

        const html = `
            <div class="form-group">
                <label class="form-label">News / Notice Title *</label>
                <input name="title" class="form-input" value="${esc(notice?.title || "")}" placeholder="e.g. BSc CSIT 3rd Semester Exam Form Open" required>
            </div>
            <div class="form-grid">
                <div class="form-group">
                    <label class="form-label">Faculty</label>
                    <select name="faculty" class="form-select">
                        ${faculties.map(f => `<option value="${esc(f)}" ${(notice?.faculty || "All") === f ? "selected" : ""}>${esc(f === "All" ? "All Faculties (General TU)" : f)}</option>`).join("")}
                    </select>
                </div>
                <div class="form-group">
                    <label class="form-label">Category</label>
                    <select name="category" class="form-select">
                        ${categories.map(c => `<option value="${esc(c)}" ${(notice?.category || "Notice") === c ? "selected" : ""}>${esc(c)}</option>`).join("")}
                    </select>
                </div>
                <div class="form-group">
                    <label class="form-label">Date</label>
                    <input name="date" type="date" class="form-input" value="${esc(notice?.date || new Date().toISOString().split("T")[0])}">
                </div>
            </div>
            <div class="form-group">
                <label class="form-label">Official Link / PDF URL *</label>
                <input name="link" type="url" class="form-input" value="${esc(notice?.link || "")}" placeholder="https://iost.tu.edu.np/notices/..." required>
            </div>
            <div class="form-group">
                <label class="form-label">Source</label>
                <input name="source" class="form-input" value="${esc(notice?.source || "Tribhuvan University")}" placeholder="Tribhuvan University / IOST">
            </div>
            <div class="form-group">
                <label class="form-label">Short Description *</label>
                <textarea name="description" class="form-textarea" rows="3" required placeholder="Brief summary shown on the announcements page...">${esc(notice?.description || "")}</textarea>
            </div>
        `;

        openFormModal(isEdit ? "Edit News / Notice" : "Post TU News / Notice", html, isEdit ? "Update Notice" : "Publish Notice", async fd => {
            const payload = {
                title: fd.get("title").trim(),
                faculty: fd.get("faculty"),
                category: fd.get("category"),
                date: fd.get("date"),
                link: fd.get("link").trim(),
                source: fd.get("source").trim(),
                description: fd.get("description").trim()
            };
            const url = isEdit ? `${API_BASE}/notices/${notice._id}` : `${API_BASE}/notices`;
            const res = await fetch(url, {
                method: isEdit ? "PUT" : "POST",
                headers: authHeaders(),
                body: JSON.stringify(payload)
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed to save notice");
            showToast(data.message || "Published!", "success");
            await loadAllData();
            renderNotices();
        });
    }

    async function deleteNotice(id) {
        if (!confirm("Delete this announcement?")) return;
        try {
            const res = await fetch(`${API_BASE}/notices/${id}`, {
                method: "DELETE",
                headers: authHeaders(false)
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Delete failed");
            showToast("Notice deleted", "success");
            await loadAllData();
            renderNotices();
        } catch (err) {
            showToast(err.message, "error");
        }
    }

    document.getElementById("btnNewNotice").addEventListener("click", () => openNoticeModal());
    document.getElementById("qaAddNotice").addEventListener("click", () => openNoticeModal());
    document.getElementById("filterNoticeFaculty").addEventListener("change", renderNotices);
    document.getElementById("searchNotices").addEventListener("input", renderNotices);
    document.getElementById("btnDeleteAllNotices").addEventListener("click", async () => {
        if (!confirm("Delete ALL notices? This cannot be undone.")) return;
        try {
            const res = await fetch(`${API_BASE}/notices/delete-all`, {
                method: "DELETE",
                headers: authHeaders(false)
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Failed");
            showToast("All notices deleted", "success");
            await loadAllData();
            renderNotices();
        } catch (err) {
            showToast(err.message, "error");
        }
    });

    // =================================================================
    // CONTRIBUTED NOTES REVIEW (APPROVE & AUTO-PUBLISH)
    // =================================================================
    async function loadContributions() {
        const tbody = document.getElementById("contributionsBody");
        tbody.innerHTML = `<tr><td colspan="5" class="empty-row">Loading contributions...</td></tr>`;
        try {
            const statusQuery = state.activeContribStatus ? `?status=${state.activeContribStatus}` : "";
            const res = await fetch(`${API_BASE}/contributions${statusQuery}`, {
                headers: authHeaders(false)
            });
            const data = await res.json();
            state.contributions = data.contributions || [];

            // Refresh pending badge
            const pRes = await fetch(`${API_BASE}/contributions/pending/count`, { headers: authHeaders(false) });
            const pData = await pRes.json();
            updatePendingBadge(pData.pending || 0);

            if (!state.contributions.length) {
                tbody.innerHTML = `<tr><td colspan="5" class="empty-row">No ${esc(state.activeContribStatus || "")} contributions found.</td></tr>`;
                return;
            }

            tbody.innerHTML = state.contributions.map(c => {
                const statusBadge = c.status === "approved"
                    ? "badge-green"
                    : c.status === "rejected"
                    ? "badge-red"
                    : "badge-amber";
                const filePath = c.file?.path ? `/${String(c.file.path).replace(/^\/+/, "")}` : "";
                return `
                    <tr>
                        <td>
                            <strong>${esc(c.title)}</strong><br>
                            ${typeBadge(c.type)}
                            ${c.message ? `<div style="font-size:12px;color:#64748b;margin-top:4px;">${esc(c.message.slice(0, 90))}</div>` : ""}
                        </td>
                        <td>
                            <strong>${esc(c.name)}</strong><br>
                            <small style="color:#64748b;">${esc(c.email)}${c.college ? " • " + esc(c.college) : ""}</small>
                        </td>
                        <td>
                            <span class="badge badge-green">${esc(c.course)}</span>
                            <div style="font-size:12px; margin-top:2px;">Level ${esc(c.period)} • ${esc(c.subject)}</div>
                        </td>
                        <td><span class="badge ${statusBadge}">${esc(c.status)}</span></td>
                        <td class="actions-cell">
                            ${filePath ? `<button class="btn btn-blue btn-sm" data-c-view="${esc(filePath)}" data-c-title="${esc(c.title)}"><i class="bi bi-eye"></i> PDF</button>` : ""}
                            ${c.status !== "approved" ? `<button class="btn btn-success btn-sm" data-c-approve="${esc(c._id)}"><i class="bi bi-check-lg"></i> Approve & Publish</button>` : ""}
                            ${c.status === "pending" ? `<button class="btn btn-warning btn-sm" data-c-reject="${esc(c._id)}"><i class="bi bi-x-lg"></i> Reject</button>` : ""}
                            <button class="btn btn-danger btn-sm" data-c-del="${esc(c._id)}"><i class="bi bi-trash"></i></button>
                        </td>
                    </tr>
                `;
            }).join("");

            tbody.querySelectorAll("[data-c-view]").forEach(btn => {
                btn.addEventListener("click", () => openPdfPreview(btn.dataset.cTitle, btn.dataset.cView));
            });
            tbody.querySelectorAll("[data-c-approve]").forEach(btn => {
                btn.addEventListener("click", async () => {
                    try {
                        const res = await fetch(`${API_BASE}/contributions/${btn.dataset.cApprove}/approve`, {
                            method: "PATCH",
                            headers: authHeaders(),
                            body: JSON.stringify({ reviewNote: "Approved and published by admin" })
                        });
                        const data = await res.json();
                        if (!res.ok || !data.success) throw new Error(data.message || "Approve failed");
                        showToast(data.message || "Approved!", "success");
                        await loadAllData();
                        loadContributions();
                    } catch (err) {
                        showToast(err.message, "error");
                    }
                });
            });
            tbody.querySelectorAll("[data-c-reject]").forEach(btn => {
                btn.addEventListener("click", async () => {
                    const note = prompt("Optional reason for rejecting:") || "Rejected by admin";
                    try {
                        const res = await fetch(`${API_BASE}/contributions/${btn.dataset.cReject}/reject`, {
                            method: "PATCH",
                            headers: authHeaders(),
                            body: JSON.stringify({ reviewNote: note })
                        });
                        const data = await res.json();
                        if (!res.ok || !data.success) throw new Error(data.message || "Reject failed");
                        showToast("Contribution rejected", "info");
                        loadContributions();
                    } catch (err) {
                        showToast(err.message, "error");
                    }
                });
            });
            tbody.querySelectorAll("[data-c-del]").forEach(btn => {
                btn.addEventListener("click", async () => {
                    if (!confirm("Delete this contribution and its PDF file?")) return;
                    try {
                        const res = await fetch(`${API_BASE}/contributions/${btn.dataset.cDel}`, {
                            method: "DELETE",
                            headers: authHeaders(false)
                        });
                        const data = await res.json();
                        if (!res.ok || !data.success) throw new Error(data.message || "Delete failed");
                        showToast("Contribution deleted", "success");
                        loadContributions();
                    } catch (err) {
                        showToast(err.message, "error");
                    }
                });
            });
        } catch (err) {
            tbody.innerHTML = `<tr><td colspan="5" class="empty-row">Error loading contributions: ${esc(err.message)}</td></tr>`;
        }
    }

    document.getElementById("contribStatusTabs").querySelectorAll(".sub-tab").forEach(btn => {
        btn.addEventListener("click", () => {
            document.querySelectorAll("#contribStatusTabs .sub-tab").forEach(b => b.classList.remove("active"));
            btn.classList.add("active");
            state.activeContribStatus = btn.dataset.cstatus;
            loadContributions();
        });
    });

    // =================================================================
    // OFFICIAL TU SCRAPER & SYNC
    // =================================================================
    async function triggerFullSync() {
        showToast("Syncing official Tribhuvan University notices & PDFs...", "info");
        try {
            const res = await fetch(`${API_BASE}/scraper/sync`, {
                method: "POST",
                headers: authHeaders()
            });
            const data = await res.json();
            if (!res.ok || !data.success) throw new Error(data.message || "Sync failed");
            showToast(`Sync complete! ${data.details?.noticesSynced || 0} notices, ${data.details?.downloadsSynced || 0} PDFs.`, "success");
            await loadAllData();
            loadScrapedDownloads();
        } catch (err) {
            showToast("Sync error: " + err.message, "error");
        }
    }

    document.getElementById("overviewSyncBtn").addEventListener("click", triggerFullSync);
    document.getElementById("noticesSyncBtn").addEventListener("click", triggerFullSync);
    document.getElementById("btnRunFullSync").addEventListener("click", triggerFullSync);

    async function loadScrapedDownloads() {
        const tbody = document.getElementById("scrapedDownloadsBody");
        tbody.innerHTML = `<tr><td colspan="4" class="empty-row">Fetching official downloads from TU IOST...</td></tr>`;
        try {
            const res = await fetch(`${API_BASE}/scraper/downloads?category=8`);
            const data = await res.json();
            const items = data.downloads || [];
            if (!items.length) {
                tbody.innerHTML = `<tr><td colspan="4" class="empty-row">No downloads found. Try "Run Full TU Sync".</td></tr>`;
                return;
            }
            tbody.innerHTML = items.map(it => `
                <tr>
                    <td>${esc(it.sn)}</td>
                    <td><strong>${esc(it.title)}</strong></td>
                    <td><span class="badge badge-green">${esc(it.category || "Syllabus")}</span></td>
                    <td class="actions-cell">
                        <button class="btn btn-blue btn-sm" data-s-pdf="${esc(it.fileUrl)}" data-s-title="${esc(it.title)}"><i class="bi bi-eye"></i> Preview PDF</button>
                    </td>
                </tr>
            `).join("");
            tbody.querySelectorAll("[data-s-pdf]").forEach(btn => {
                btn.addEventListener("click", () => openPdfPreview(btn.dataset.sTitle, btn.dataset.sPdf));
            });
        } catch (err) {
            tbody.innerHTML = `<tr><td colspan="4" class="empty-row">Unable to load: ${esc(err.message)}</td></tr>`;
        }
    }

    document.getElementById("btnRefreshDownloads").addEventListener("click", loadScrapedDownloads);

    document.getElementById("btnCustomScrape").addEventListener("click", async () => {
        const url = document.getElementById("customScrapeUrl").value.trim();
        if (!url) return;
        const box = document.getElementById("customScrapeBox");
        const tbody = document.getElementById("customScrapeBody");
        box.style.display = "block";
        tbody.innerHTML = `<tr><td colspan="4" class="empty-row">Extracting PDFs from page...</td></tr>`;
        try {
            const res = await fetch(`${API_BASE}/scraper/scrape-url`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ url })
            });
            const json = await res.json();
            if (!json.success || !json.data) throw new Error(json.message || "Scrape failed");
            const d = json.data;
            document.getElementById("customScrapeSummary").textContent = `Found ${d.totalPdfs} PDFs in "${d.pageTitle}"`;
            if (!d.pdfs?.length) {
                tbody.innerHTML = `<tr><td colspan="4" class="empty-row">No PDFs found on this page.</td></tr>`;
                return;
            }
            tbody.innerHTML = d.pdfs.map((p, i) => `
                <tr>
                    <td>${i + 1}</td>
                    <td><strong>${esc(p.title)}</strong></td>
                    <td><code>${esc(p.fileName)}</code></td>
                    <td><button class="btn btn-blue btn-sm" data-c-pdf="${esc(p.url)}" data-c-title="${esc(p.title)}"><i class="bi bi-eye"></i> Preview</button></td>
                </tr>
            `).join("");
            tbody.querySelectorAll("[data-c-pdf]").forEach(btn => {
                btn.addEventListener("click", () => openPdfPreview(btn.dataset.cTitle, btn.dataset.cPdf));
            });
        } catch (err) {
            tbody.innerHTML = `<tr><td colspan="4" class="empty-row">${esc(err.message)}</td></tr>`;
        }
    });

    // =================================================================
    // MESSAGES & SUBSCRIBERS
    // =================================================================
    async function loadInquiries() {
        const msgBody = document.getElementById("messagesBody");
        const subBody = document.getElementById("subscribersBody");
        try {
            const [mRes, sRes] = await Promise.all([
                fetch(`${API_BASE}/messages`, { headers: authHeaders(false) }),
                fetch(`${API_BASE}/subscribers`, { headers: authHeaders(false) })
            ]);
            const mData = await mRes.json();
            const sData = await sRes.json();

            const messages = mData.messages || [];
            msgBody.innerHTML = messages.length
                ? messages.map(m => `
                    <tr>
                        <td><strong>${esc(m.name)}</strong></td>
                        <td>${esc(m.email)}</td>
                        <td>${esc(m.subject || "-")}</td>
                        <td>${esc(m.message)}</td>
                        <td>${m.createdAt ? new Date(m.createdAt).toLocaleDateString() : "-"}</td>
                    </tr>
                `).join("")
                : `<tr><td colspan="5" class="empty-row">No messages yet.</td></tr>`;

            const subs = sData.subscribers || [];
            subBody.innerHTML = subs.length
                ? subs.map(s => `
                    <tr>
                        <td><strong>${esc(s.email)}</strong></td>
                        <td>${s.createdAt ? new Date(s.createdAt).toLocaleDateString() : "-"}</td>
                    </tr>
                `).join("")
                : `<tr><td colspan="2" class="empty-row">No subscribers yet.</td></tr>`;
        } catch (err) {
            msgBody.innerHTML = `<tr><td colspan="5" class="empty-row">Unable to load messages.</td></tr>`;
        }
    }

    // Boot
    loadAllData();
})();
