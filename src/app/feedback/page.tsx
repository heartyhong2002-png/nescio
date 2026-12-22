"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { FormEvent, Suspense, useCallback, useEffect, useState } from "react";
import AppShell from "@/components/AppShell";
import { useAuth } from "@/lib/storage";

type FeedbackCategory = "bug" | "data" | "feature" | "other";
type FeedbackStatus = "received" | "in_progress" | "resolved";
type ContactType = "phone" | "kakao" | "google";

type FeedbackPost = {
  id: string;
  user_id: string | null;
  is_guest: boolean;
  author_email: string | null;
  contact_type: ContactType | null;
  contact_value: string | null;
  category: FeedbackCategory;
  title: string;
  content: string;
  page_path: string | null;
  status: FeedbackStatus;
  admin_reply: string | null;
  replied_at: string | null;
  created_at: string;
};

const CATEGORY_OPTIONS: readonly { value: FeedbackCategory; label: string }[] = [
  { value: "bug", label: "버그·오류" },
  { value: "data", label: "데이터·시세" },
  { value: "feature", label: "기능 제안" },
  { value: "other", label: "기타" },
];

const CONTACT_OPTIONS: readonly { value: ContactType; label: string; placeholder: string }[] = [
  { value: "phone", label: "전화번호", placeholder: "예: 010-1234-5678" },
  { value: "kakao", label: "카카오 아이디", placeholder: "카카오톡 아이디 입력" },
  { value: "google", label: "Google 아이디", placeholder: "예: name@gmail.com" },
];

const STATUS_META: Record<FeedbackStatus, { label: string; color: string; bg: string }> = {
  received: { label: "접수됨", color: "#c4b5fd", bg: "rgba(139, 92, 246, 0.16)" },
  in_progress: { label: "확인 중", color: "#fbbf24", bg: "rgba(251, 191, 36, 0.14)" },
  resolved: { label: "해결됨", color: "#34d399", bg: "rgba(16, 185, 129, 0.14)" },
};

const CONTACT_LABELS: Record<ContactType, string> = {
  phone: "전화번호",
  kakao: "카카오 ID",
  google: "Google ID",
};

function formatDate(raw: string): string {
  const dt = new Date(raw);
  if (Number.isNaN(dt.getTime())) return raw;
  return dt.toLocaleString("ko-KR", {
    timeZone: "Asia/Seoul",
    year: "2-digit",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function AdminReplyEditor({
  post,
  onSaved,
}: {
  post: FeedbackPost;
  onSaved: (updated: FeedbackPost) => void;
}) {
  const [status, setStatus] = useState<FeedbackStatus>(post.status);
  const [reply, setReply] = useState(post.admin_reply ?? "");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState("");

  async function handleSave() {
    setSaving(true);
    setMsg("");
    try {
      const res = await fetch("/api/feedback/posts", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: post.id, status, adminReply: reply.trim() || null }),
      });
      const json = (await res.json()) as { ok?: boolean; post?: FeedbackPost; error?: string };
      if (!res.ok || !json.post) {
        setMsg(json.error ?? "저장에 실패했어요.");
        return;
      }
      onSaved(json.post);
      setMsg("저장됐어요.");
    } catch {
      setMsg("네트워크 오류가 발생했어요.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div style={{ marginTop: 12, padding: 14, borderRadius: 12, background: "var(--bg)", border: "1px solid var(--line)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
        <label htmlFor={`status-${post.id}`} style={{ fontSize: 12, fontWeight: 700, color: "var(--ink-soft)" }}>
          처리 상태
        </label>
        <select
          id={`status-${post.id}`}
          value={status}
          onChange={(e) => setStatus(e.target.value as FeedbackStatus)}
          className="field"
          style={{ width: "auto", minWidth: 110, padding: "6px 10px", fontSize: 12.5 }}
        >
          <option value="received">접수됨</option>
          <option value="in_progress">확인 중</option>
          <option value="resolved">해결됨</option>
        </select>
      </div>
      <textarea
        className="field"
        rows={2}
        placeholder="운영자 답변 (선택)"
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        maxLength={1000}
        style={{ fontSize: 13, resize: "vertical" }}
      />
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 8, gap: 8 }}>
        <span className="muted" style={{ fontSize: 12 }}>{msg}</span>
        <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void handleSave()} style={{ padding: "7px 14px", fontSize: 12.5 }}>
          {saving ? "저장 중..." : "상태·답변 저장"}
        </button>
      </div>
    </div>
  );
}

function FeedbackContent() {
  const searchParams = useSearchParams();
  const initialFrom = searchParams.get("from") ?? "";
  const { user, loading: authLoading } = useAuth();

  const [category, setCategory] = useState<FeedbackCategory>("bug");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [pagePath, setPagePath] = useState(initialFrom);
  const [contactType, setContactType] = useState<ContactType>("kakao");
  const [contactValue, setContactValue] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [submitSuccess, setSubmitSuccess] = useState("");

  const [posts, setPosts] = useState<FeedbackPost[]>([]);
  const [isAdmin, setIsAdmin] = useState(false);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState("");

  const fetchPosts = useCallback(async () => {
    setListLoading(true);
    setListError("");
    try {
      const res = await fetch("/api/feedback/posts");
      const json = (await res.json()) as { posts?: FeedbackPost[]; isAdmin?: boolean; error?: string };
      if (!res.ok) {
        setListError(json.error ?? "제보 내역을 불러오지 못했어요.");
        return;
      }
      setPosts(json.posts ?? []);
      setIsAdmin(Boolean(json.isAdmin));
    } catch {
      setListError("네트워크 오류로 내역을 불러오지 못했어요.");
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || !user) return;
    let cancelled = false;
    fetch("/api/feedback/posts")
      .then(async (res) => {
        const json = (await res.json()) as { posts?: FeedbackPost[]; isAdmin?: boolean; error?: string };
        if (cancelled) return;
        if (!res.ok) {
          setListError(json.error ?? "제보 내역을 불러오지 못했어요.");
          return;
        }
        setPosts(json.posts ?? []);
        setIsAdmin(Boolean(json.isAdmin));
      })
      .catch(() => {
        if (!cancelled) setListError("네트워크 오류로 내역을 불러오지 못했어요.");
      })
      .finally(() => {
        if (!cancelled) setListLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, user]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    setSubmitError("");
    setSubmitSuccess("");

    if (!user && !contactValue.trim()) {
      setSubmitError("비로그인 제보 시 회신받을 전화번호·카카오·구글 아이디를 입력해 주세요.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/feedback/posts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          title,
          content,
          pagePath: pagePath.trim() || null,
          contactType: !user || contactValue.trim() ? contactType : null,
          contactValue: contactValue.trim() || null,
          website: honeypot,
        }),
      });
      const json = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok) {
        setSubmitError(json.error ?? "제보 접수에 실패했어요.");
        return;
      }
      setTitle("");
      setContent("");
      setContactValue("");
      setSubmitSuccess(
        user
          ? "1:1 제보가 접수됐어요. 아래 내 제보 내역에서 처리 상태를 확인할 수 있습니다."
          : "1:1 제보가 접수됐어요. 남겨주신 연락처로 운영자가 확인 후 회신드리겠습니다.",
      );
      if (user) {
        void fetchPosts();
      }
    } catch {
      setSubmitError("네트워크 오류로 접수하지 못했어요. 잠시 후 다시 시도해 주세요.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    if (!window.confirm("이 제보를 삭제할까요?")) return;
    try {
      const res = await fetch(`/api/feedback/posts?id=${encodeURIComponent(id)}`, { method: "DELETE" });
      if (res.ok) {
        setPosts((prev) => prev.filter((p) => p.id !== id));
      }
    } catch {
      /* ignore */
    }
  }

  const activeContactMeta = CONTACT_OPTIONS.find((o) => o.value === contactType) ?? CONTACT_OPTIONS[0];

  return (
    <AppShell narrow variant="intelligence">
      <div style={{ maxWidth: 820, margin: "0 auto", display: "flex", flexDirection: "column", gap: 22 }}>
        <div className="topbar" style={{ alignItems: "flex-start" }}>
          <div>
            <div className="eyebrow">1:1 SUPPORT &amp; FEEDBACK</div>
            <h1 className="page-title" style={{ margin: "4px 0 6px" }}>
              1:1 제보 · 버그 신고
            </h1>
            <p className="muted" style={{ fontSize: 13.5, margin: 0, lineHeight: 1.6 }}>
              오류·시세 이상·개선 아이디어를 남겨주세요. 모든 제보와 연락처는 <strong>작성자와 운영자에게만</strong> 비공개로 표시됩니다.
            </p>
          </div>
        </div>

        {/* 제보 작성 폼 */}
        <section className="card intel-card" aria-label="1:1 제보 작성">
          <div className="eyebrow" style={{ marginBottom: 12 }}>
            새 제보 작성
          </div>
          <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div>
              <div style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-soft)", marginBottom: 8 }}>유형</div>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                {CATEGORY_OPTIONS.map((opt) => {
                  const active = category === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      className={`country-filter-pill${active ? " active" : ""}`}
                      onClick={() => setCategory(opt.value)}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 비로그인 작성자 연락처 (필수) / 로그인 작성자 (선택) */}
            {!authLoading && (
              <div
                style={{
                  padding: 14,
                  borderRadius: 14,
                  border: "1px solid var(--line)",
                  background: "var(--surface-sunken)",
                  display: "flex",
                  flexDirection: "column",
                  gap: 10,
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: "var(--ink)" }}>
                    {user ? "추가 연락처 (선택)" : "작성자 연락처 (필수)"}
                  </span>
                  <span className="muted" style={{ fontSize: 11.5 }}>
                    {user ? `기본 계정: ${user.email}` : "운영자에게만 비공개로 표시됩니다"}
                  </span>
                </div>
                <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                  {CONTACT_OPTIONS.map((opt) => {
                    const active = contactType === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setContactType(opt.value)}
                        style={{
                          padding: "6px 12px",
                          borderRadius: 10,
                          fontSize: 12.5,
                          fontWeight: 600,
                          border: active ? "1px solid var(--accent)" : "1px solid var(--line)",
                          background: active ? "var(--accent-soft)" : "var(--surface)",
                          color: active ? "var(--intel-accent-text)" : "var(--muted)",
                          cursor: "pointer",
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <input
                  className="field"
                  type={contactType === "phone" ? "tel" : contactType === "google" ? "email" : "text"}
                  placeholder={activeContactMeta.placeholder}
                  value={contactValue}
                  onChange={(e) => setContactValue(e.target.value)}
                  required={!user}
                  maxLength={120}
                />
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label htmlFor="feedback-title" style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-soft)" }}>
                제목
              </label>
              <input
                id="feedback-title"
                className="field"
                type="text"
                placeholder="예: /stock/AZN.L 차트 단위가 원화로 표시됩니다"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
                minLength={2}
                maxLength={120}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label htmlFor="feedback-content" style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-soft)" }}>
                내용
              </label>
              <textarea
                id="feedback-content"
                className="field"
                rows={4}
                placeholder="어떤 화면에서 어떤 문제가 생겼는지 적어주시면 더 빠르게 해결할 수 있어요."
                value={content}
                onChange={(e) => setContent(e.target.value)}
                required
                minLength={5}
                maxLength={2000}
                style={{ resize: "vertical", lineHeight: 1.6 }}
              />
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <label htmlFor="feedback-path" style={{ fontSize: 12.5, fontWeight: 600, color: "var(--ink-soft)" }}>
                발생 페이지 경로 (선택)
              </label>
              <input
                id="feedback-path"
                className="field"
                type="text"
                placeholder="예: /geopolitics?country=ME"
                value={pagePath}
                onChange={(e) => setPagePath(e.target.value)}
                maxLength={200}
              />
            </div>

            {/* 봇 방지용 허니팟 */}
            <input
              type="text"
              name="website"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
              tabIndex={-1}
              autoComplete="off"
              aria-hidden="true"
              style={{ position: "absolute", left: "-9999px", width: 1, height: 1, opacity: 0 }}
            />

            {submitError && <div className="error-box">{submitError}</div>}
            {submitSuccess && <div className="note-box">{submitSuccess}</div>}

            <div style={{ display: "flex", justifyContent: "flex-end" }}>
              <button type="submit" className="btn btn-primary" disabled={submitting} style={{ minWidth: 140 }}>
                {submitting ? "접수 중..." : "1:1 제보 보내기"}
              </button>
            </div>
          </form>
        </section>

        {/* 내 제보함 / 관리자 전체 제보함 */}
        <section className="card intel-card" aria-label={isAdmin ? "전체 제보 관리함" : "내 제보 내역"}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 14, flexWrap: "wrap" }}>
            <div>
              <div className="eyebrow" style={{ marginBottom: 4 }}>
                {isAdmin ? "ADMIN INBOX" : "MY INBOX"}
              </div>
              <h2 className="intel-card-title" style={{ margin: 0 }}>
                {isAdmin ? `전체 제보 관리 (${posts.length}건)` : "내 제보 내역"}
              </h2>
            </div>
          </div>

          {!authLoading && !user ? (
            <div className="placeholder-box" style={{ padding: 20, textAlign: "left" }}>
              <div style={{ fontSize: 13.5, color: "var(--ink-soft)", lineHeight: 1.6, marginBottom: 10 }}>
                1:1 제보함은 작성자 본인과 운영자만 볼 수 있습니다. 로그인하시면 이전에 남긴 제보의 처리 상태와 답변을 바로 확인하실 수 있어요.
              </div>
              <Link href="/onboarding/login?next=%2Ffeedback" prefetch={false} className="btn btn-ghost" style={{ fontSize: 13 }}>
                로그인하고 내 제보 확인 →
              </Link>
            </div>
          ) : listLoading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="skeleton" style={{ height: 74, borderRadius: 12 }} />
              <div className="skeleton" style={{ height: 74, borderRadius: 12 }} />
            </div>
          ) : listError ? (
            <div className="error-box">{listError}</div>
          ) : posts.length === 0 ? (
            <div className="placeholder-box" style={{ padding: 20 }}>
              아직 접수된 제보가 없어요.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {posts.map((post) => {
                const statusMeta = STATUS_META[post.status] ?? STATUS_META.received;
                const categoryLabel = CATEGORY_OPTIONS.find((c) => c.value === post.category)?.label ?? "기타";
                return (
                  <article
                    key={post.id}
                    style={{
                      padding: 16,
                      borderRadius: 14,
                      border: "1px solid var(--line)",
                      background: "var(--surface-sunken)",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, flexWrap: "wrap", marginBottom: 6 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                        <span
                          style={{
                            fontSize: 11,
                            fontWeight: 700,
                            padding: "2px 8px",
                            borderRadius: 999,
                            color: statusMeta.color,
                            background: statusMeta.bg,
                          }}
                        >
                          {statusMeta.label}
                        </span>
                        <span className="muted" style={{ fontSize: 11.5, fontWeight: 600 }}>
                          {categoryLabel}
                        </span>
                        {isAdmin && (
                          <span
                            style={{
                              fontSize: 11,
                              fontWeight: 600,
                              padding: "2px 7px",
                              borderRadius: 6,
                              background: post.is_guest ? "rgba(251, 191, 36, 0.14)" : "rgba(52, 211, 153, 0.14)",
                              color: post.is_guest ? "#fbbf24" : "#34d399",
                            }}
                          >
                            {post.is_guest ? "비로그인" : "회원"}
                          </span>
                        )}
                      </div>
                      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                        <span className="muted" style={{ fontSize: 11.5 }}>
                          {formatDate(post.created_at)}
                        </span>
                        <button
                          type="button"
                          onClick={() => void handleDelete(post.id)}
                          className="muted"
                          style={{ fontSize: 11.5, textDecoration: "underline", cursor: "pointer" }}
                        >
                          삭제
                        </button>
                      </div>
                    </div>

                    <div style={{ fontSize: 15, fontWeight: 700, color: "var(--ink)", marginBottom: 4 }}>
                      {post.title}
                    </div>
                    <div style={{ fontSize: 13.5, lineHeight: 1.65, color: "var(--ink-soft)", whiteSpace: "pre-line" }}>
                      {post.content}
                    </div>

                    <div style={{ display: "flex", gap: 12, flexWrap: "wrap", marginTop: 8, fontSize: 12, color: "var(--muted)" }}>
                      {post.page_path && <span>페이지: {post.page_path}</span>}
                      {isAdmin && (
                        <span>
                          작성자:{" "}
                          {post.author_email ? <strong>{post.author_email}</strong> : "비로그인"}
                          {post.contact_type && post.contact_value
                            ? ` · ${CONTACT_LABELS[post.contact_type]}: ${post.contact_value}`
                            : ""}
                        </span>
                      )}
                    </div>

                    {!isAdmin && post.admin_reply && (
                      <div
                        style={{
                          marginTop: 10,
                          padding: "10px 12px",
                          borderRadius: 10,
                          borderLeft: "3px solid var(--accent)",
                          background: "var(--bg)",
                          fontSize: 13,
                          lineHeight: 1.6,
                          color: "var(--ink-soft)",
                        }}
                      >
                        <strong style={{ color: "var(--intel-accent-text)", marginRight: 6 }}>운영자 답변</strong>
                        {post.admin_reply}
                      </div>
                    )}

                    {isAdmin && (
                      <AdminReplyEditor
                        post={post}
                        onSaved={(updated) =>
                          setPosts((prev) => prev.map((item) => (item.id === updated.id ? updated : item)))
                        }
                      />
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

export default function FeedbackPage() {
  return (
    <Suspense fallback={<main className="page intelligence-page" />}>
      <FeedbackContent />
    </Suspense>
  );
}
