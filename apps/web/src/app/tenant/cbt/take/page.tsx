"use client";

import {
  Alert,
  Badge,
  Button,
  EmptyState,
  LoadingState,
  PageHeader
} from "@edsis/ui";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { apiRequest } from "@/lib/api";
import { useRolePreviewFlag } from "@/lib/use-role-preview";

interface AvailableExam {
  id: string;
  title: string;
  description?: string | null;
  subject?: string | null;
  gradeLevel?: string | null;
  durationMinutes: number;
  startAt?: string | null;
  endAt?: string | null;
  maxAttempts: number;
  questionCount: number;
  attemptsUsed: number;
  latestAttempt?: {
    id: string;
    status: "IN_PROGRESS" | "SUBMITTED" | "AUTO_SUBMITTED";
    expiresAt: string;
  } | null;
}

interface AttemptHistory {
  id: string;
  attemptNumber: number;
  status: "IN_PROGRESS" | "SUBMITTED" | "AUTO_SUBMITTED";
  startedAt: string;
  submittedAt?: string | null;
  exam: {
    title: string;
    subject?: string | null;
    showResult: boolean;
  };
  result?: {
    visible: boolean;
    score?: number | null;
    maxScore?: number;
    requiresManualGrading: boolean;
  } | null;
}

const attemptLabels = {
  IN_PROGRESS: "Sedang Dikerjakan",
  SUBMITTED: "Dikumpulkan",
  AUTO_SUBMITTED: "Waktu Habis"
};

export default function CbtTakePage() {
  const router = useRouter();
  const [exams, setExams] = useState<AvailableExam[]>([]);
  const [history, setHistory] = useState<AttemptHistory[]>([]);
  const [loading, setLoading] = useState(true);
  const [startingId, setStartingId] = useState("");
  const [error, setError] = useState("");
  const readOnlyPreview = useRolePreviewFlag();

  useEffect(() => {
    let active = true;
    Promise.all([
      apiRequest<AvailableExam[]>("/tenant/cbt-attempts/available"),
      apiRequest<AttemptHistory[]>("/tenant/cbt-attempts/mine")
    ])
      .then(([availableResponse, historyResponse]) => {
        if (!active) return;
        setExams(availableResponse.data);
        setHistory(historyResponse.data);
      })
      .catch((loadError) => {
        if (active) {
          setError(
            loadError instanceof Error ? loadError.message : "Ujian gagal dimuat"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  async function startExam(exam: AvailableExam) {
    if (readOnlyPreview) return;
    setStartingId(exam.id);
    setError("");
    try {
      const response = await apiRequest<{ id: string }>(
        `/tenant/cbt-attempts/exams/${exam.id}/start`,
        { method: "POST" }
      );
      router.push(`/tenant/cbt/take/${response.data.id}`);
    } catch (startError) {
      setError(
        startError instanceof Error ? startError.message : "Ujian gagal dimulai"
      );
      setStartingId("");
    }
  }

  return (
    <AppShell area="tenant">
      <PageHeader
        title="Ujian Saya"
        description="Ujian CBT yang sedang tersedia dan riwayat pengerjaan Anda."
      />
      {readOnlyPreview ? (
        <Alert>
          Mode pratinjau hanya menampilkan ujian. Super Admin tidak dapat memulai
          attempt sebagai peserta.
        </Alert>
      ) : null}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {loading ? (
        <LoadingState />
      ) : (
        <>
          <div className="section-heading">
            <h2>Ujian Tersedia</h2>
          </div>
          {exams.length === 0 ? (
            <EmptyState
              title="Belum ada ujian tersedia"
              description="Ujian akan muncul saat sudah dipublikasikan dan memasuki jadwal."
            />
          ) : (
            <div className="card-grid">
              {exams.map((exam) => {
                const activeAttempt =
                  exam.latestAttempt?.status === "IN_PROGRESS"
                    ? exam.latestAttempt
                    : null;
                const exhausted =
                  !activeAttempt && exam.attemptsUsed >= exam.maxAttempts;
                return (
                  <article className="card" key={exam.id}>
                    <Badge>{exam.subject || "Ujian CBT"}</Badge>
                    <h3>{exam.title}</h3>
                    <p>{exam.description || "Tanpa deskripsi."}</p>
                    <p className="muted-line">
                      {exam.questionCount} soal - {exam.durationMinutes} menit
                    </p>
                    <p className="muted-line">
                      Attempt {exam.attemptsUsed}/{exam.maxAttempts}
                    </p>
                    <div className="exam-card-action">
                      <Button
                        disabled={
                          readOnlyPreview || exhausted || startingId === exam.id
                        }
                        onClick={() =>
                          activeAttempt
                            ? router.push(`/tenant/cbt/take/${activeAttempt.id}`)
                            : void startExam(exam)
                        }
                      >
                        {startingId === exam.id
                          ? "Memulai..."
                          : activeAttempt
                            ? "Lanjutkan"
                            : exhausted
                              ? "Attempt Habis"
                              : "Mulai Ujian"}
                      </Button>
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <div className="section-heading">
            <h2>Riwayat Attempt</h2>
          </div>
          {history.length === 0 ? (
            <EmptyState
              title="Belum ada riwayat"
              description="Riwayat akan muncul setelah Anda memulai ujian."
            />
          ) : (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Ujian</th>
                    <th>Attempt</th>
                    <th>Status</th>
                    <th>Mulai</th>
                    <th>Hasil</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {history.map((attempt) => (
                    <tr key={attempt.id}>
                      <td>
                        <strong>{attempt.exam.title}</strong>
                        <p className="muted-line">
                          {attempt.exam.subject || "-"}
                        </p>
                      </td>
                      <td>{attempt.attemptNumber}</td>
                      <td><Badge>{attemptLabels[attempt.status]}</Badge></td>
                      <td>{new Date(attempt.startedAt).toLocaleString("id-ID")}</td>
                      <td>
                        {attempt.result?.visible
                          ? attempt.result.requiresManualGrading
                            ? "Menunggu koreksi esai"
                            : `${attempt.result.score ?? 0}/${attempt.result.maxScore ?? 0}`
                          : attempt.status === "IN_PROGRESS"
                            ? "-"
                            : "Hasil disembunyikan"}
                      </td>
                      <td>
                        <Button
                          className="button-secondary"
                          onClick={() =>
                            router.push(`/tenant/cbt/take/${attempt.id}`)
                          }
                        >
                          {attempt.status === "IN_PROGRESS" ? "Lanjutkan" : "Lihat"}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </AppShell>
  );
}
