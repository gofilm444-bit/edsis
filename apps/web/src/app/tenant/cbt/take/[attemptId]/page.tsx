"use client";

import {
  Alert,
  Badge,
  Button,
  ConfirmationDialog,
  LoadingState,
  PageHeader,
  Textarea
} from "@edsis/ui";
import { useParams, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { apiRequest } from "@/lib/api";

type QuestionType = "MULTIPLE_CHOICE" | "MULTIPLE_SELECT" | "TRUE_FALSE" | "ESSAY";
type AttemptStatus = "IN_PROGRESS" | "SUBMITTED" | "AUTO_SUBMITTED";

interface AttemptQuestion {
  id: string;
  order: number;
  prompt: string;
  type: QuestionType;
  points: number;
  options: { id: string; label: string; text: string; order: number }[];
  selectedOptionIds: string[];
  textAnswer?: string | null;
}

interface AttemptDetail {
  id: string;
  attemptNumber: number;
  status: AttemptStatus;
  startedAt: string;
  expiresAt: string;
  submittedAt?: string | null;
  remainingSeconds: number;
  exam: {
    title: string;
    description?: string | null;
    subject?: string | null;
    gradeLevel?: string | null;
    durationMinutes: number;
    showResult: boolean;
  };
  questions: AttemptQuestion[];
  result?: {
    visible: boolean;
    score?: number | null;
    objectiveScore?: number | null;
    maxScore?: number;
    requiresManualGrading: boolean;
  } | null;
}

function formatRemaining(totalSeconds: number) {
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return [hours, minutes, seconds]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

export default function CbtAttemptPage() {
  const params = useParams<{ attemptId: string }>();
  const router = useRouter();
  const [attempt, setAttempt] = useState<AttemptDetail | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remaining, setRemaining] = useState(0);
  const [loading, setLoading] = useState(true);
  const [savingQuestionId, setSavingQuestionId] = useState("");
  const [error, setError] = useState("");
  const [submitOpen, setSubmitOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const autoSubmitting = useRef(false);

  useEffect(() => {
    let active = true;
    apiRequest<AttemptDetail>(`/tenant/cbt-attempts/${params.attemptId}`)
      .then((response) => {
        if (!active) return;
        setAttempt(response.data);
        setRemaining(response.data.remainingSeconds);
      })
      .catch((loadError) => {
        if (active) {
          setError(
            loadError instanceof Error ? loadError.message : "Attempt gagal dimuat"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [params.attemptId]);

  const submitAttempt = useCallback(
    async (automatic = false) => {
      if (submitting || autoSubmitting.current) return;
      if (automatic) autoSubmitting.current = true;
      setSubmitting(true);
      setError("");
      try {
        const response = await apiRequest<AttemptDetail>(
          `/tenant/cbt-attempts/${params.attemptId}/submit`,
          { method: "POST" }
        );
        setAttempt(response.data);
        setRemaining(0);
        setSubmitOpen(false);
      } catch (submitError) {
        setError(
          submitError instanceof Error
            ? submitError.message
            : "Attempt gagal dikumpulkan"
        );
      } finally {
        setSubmitting(false);
        autoSubmitting.current = false;
      }
    },
    [params.attemptId, submitting]
  );

  useEffect(() => {
    if (!attempt || attempt.status !== "IN_PROGRESS") return;
    const timer = window.setInterval(() => {
      setRemaining((current) => {
        if (current <= 1) {
          window.clearInterval(timer);
          void submitAttempt(true);
          return 0;
        }
        return current - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [attempt, submitAttempt]);

  async function saveAnswer(
    question: AttemptQuestion,
    patch: { selectedOptionIds?: string[]; textAnswer?: string }
  ) {
    if (!attempt || attempt.status !== "IN_PROGRESS") return;
    setSavingQuestionId(question.id);
    setError("");
    setAttempt((current) =>
      current
        ? {
            ...current,
            questions: current.questions.map((item) =>
              item.id === question.id ? { ...item, ...patch } : item
            )
          }
        : current
    );
    try {
      await apiRequest(
        `/tenant/cbt-attempts/${attempt.id}/answers/${question.id}`,
        {
          method: "PATCH",
          body: JSON.stringify(patch)
        }
      );
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Jawaban gagal disimpan"
      );
    } finally {
      setSavingQuestionId("");
    }
  }

  if (loading) {
    return (
      <AppShell area="tenant">
        <LoadingState />
      </AppShell>
    );
  }

  if (!attempt) {
    return (
      <AppShell area="tenant">
        <Alert tone="danger">{error || "Attempt tidak ditemukan"}</Alert>
      </AppShell>
    );
  }

  const question = attempt.questions[currentIndex];
  const answeredCount = attempt.questions.filter(
    (item) => item.selectedOptionIds.length > 0 || Boolean(item.textAnswer?.trim())
  ).length;
  const completed = attempt.status !== "IN_PROGRESS";

  return (
    <AppShell area="tenant">
      <PageHeader
        title={attempt.exam.title}
        description={`${attempt.exam.subject || "CBT"} - Attempt ${attempt.attemptNumber}`}
        action={
          completed ? (
            <Button onClick={() => router.push("/tenant/cbt/take")}>
              Kembali
            </Button>
          ) : (
            <div className="cbt-timer">
              <span>Sisa Waktu</span>
              <strong>{formatRemaining(remaining)}</strong>
            </div>
          )
        }
      />
      {error ? <Alert tone="danger">{error}</Alert> : null}

      {completed ? (
        <section className="card result-card">
          <Badge>
            {attempt.status === "AUTO_SUBMITTED"
              ? "WAKTU HABIS"
              : "DIKUMPULKAN"}
          </Badge>
          <h2>Ujian telah selesai</h2>
          {attempt.result?.visible ? (
            attempt.result.requiresManualGrading ? (
              <p>
                Jawaban objektif sudah dinilai. Hasil akhir menunggu koreksi
                jawaban esai.
              </p>
            ) : (
              <div className="result-score">
                {attempt.result.score ?? 0}/{attempt.result.maxScore ?? 0}
              </div>
            )
          ) : (
            <p>Hasil ujian tidak ditampilkan oleh pengelola ujian.</p>
          )}
        </section>
      ) : question ? (
        <div className="cbt-workspace">
          <aside className="question-nav card">
            <strong>
              Terjawab {answeredCount}/{attempt.questions.length}
            </strong>
            <div className="question-nav-grid">
              {attempt.questions.map((item, index) => {
                const answered =
                  item.selectedOptionIds.length > 0 ||
                  Boolean(item.textAnswer?.trim());
                return (
                  <button
                    type="button"
                    key={item.id}
                    className={`${index === currentIndex ? "active" : ""} ${answered ? "answered" : ""}`}
                    onClick={() => setCurrentIndex(index)}
                  >
                    {index + 1}
                  </button>
                );
              })}
            </div>
          </aside>

          <section className="card question-work-card">
            <div className="question-work-heading">
              <Badge>Soal {currentIndex + 1}</Badge>
              <span>{question.points} poin</span>
            </div>
            <h2>{question.prompt}</h2>

            {question.type === "ESSAY" ? (
              <Textarea
                className="essay-answer"
                value={question.textAnswer ?? ""}
                placeholder="Tulis jawaban Anda..."
                onChange={(event) => {
                  const textAnswer = event.target.value;
                  setAttempt((current) =>
                    current
                      ? {
                          ...current,
                          questions: current.questions.map((item) =>
                            item.id === question.id
                              ? { ...item, textAnswer }
                              : item
                          )
                        }
                      : current
                  );
                }}
                onBlur={(event) =>
                  void saveAnswer(question, { textAnswer: event.target.value })
                }
              />
            ) : (
              <div className="answer-options">
                {question.options.map((option) => {
                  const checked = question.selectedOptionIds.includes(option.id);
                  return (
                    <label
                      className={`answer-option ${checked ? "selected" : ""}`}
                      key={option.id}
                    >
                      <input
                        type={
                          question.type === "MULTIPLE_SELECT"
                            ? "checkbox"
                            : "radio"
                        }
                        name={`answer-${question.id}`}
                        checked={checked}
                        onChange={(event) => {
                          const selectedOptionIds =
                            question.type === "MULTIPLE_SELECT"
                              ? event.target.checked
                                ? [...question.selectedOptionIds, option.id]
                                : question.selectedOptionIds.filter(
                                    (id) => id !== option.id
                                  )
                              : [option.id];
                          void saveAnswer(question, { selectedOptionIds });
                        }}
                      />
                      <strong>{option.label}</strong>
                      <span>{option.text}</span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="question-work-actions">
              <Button
                className="button-secondary"
                disabled={currentIndex === 0}
                onClick={() => setCurrentIndex((current) => current - 1)}
              >
                Sebelumnya
              </Button>
              <span>
                {savingQuestionId === question.id
                  ? "Menyimpan..."
                  : "Jawaban tersimpan otomatis"}
              </span>
              {currentIndex < attempt.questions.length - 1 ? (
                <Button
                  onClick={() => setCurrentIndex((current) => current + 1)}
                >
                  Berikutnya
                </Button>
              ) : (
                <Button onClick={() => setSubmitOpen(true)}>
                  Kumpulkan Ujian
                </Button>
              )}
            </div>
          </section>
        </div>
      ) : (
        <Alert tone="danger">Ujian tidak memiliki soal.</Alert>
      )}

      <ConfirmationDialog
        open={submitOpen}
        title="Kumpulkan ujian?"
        description={`${answeredCount} dari ${attempt.questions.length} soal telah dijawab. Setelah dikumpulkan, jawaban tidak dapat diubah.`}
        confirmLabel="Kumpulkan"
        busy={submitting}
        onConfirm={() => void submitAttempt(false)}
        onClose={() => setSubmitOpen(false)}
      />
    </AppShell>
  );
}
