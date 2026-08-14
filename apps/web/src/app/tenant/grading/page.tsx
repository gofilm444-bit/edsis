"use client";

import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Pagination,
  Select,
  Textarea
} from "@edsis/ui";
import { useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { apiRequest } from "@/lib/api";
import { useRolePreviewFlag } from "@/lib/use-role-preview";

interface GradingItem {
  id: string;
  attemptNumber: number;
  submittedAt: string;
  score?: number | null;
  maxScore: number;
  objectiveScore?: number | null;
  requiresManualGrading: boolean;
  essayCount: number;
  pendingEssayCount: number;
  questionCount: number;
  user: { id: string; fullName: string; email: string };
  exam: {
    id: string;
    title: string;
    subject?: string | null;
    gradeLevel?: string | null;
  };
}

interface GradingExam {
  id: string;
  title: string;
  subject?: string | null;
}

interface GradingAnswer {
  id: string;
  pointsPossible: number;
  textAnswer?: string | null;
  awardedPoints?: number | null;
  feedback?: string | null;
  gradedAt?: string | null;
  grader?: { fullName: string; email: string } | null;
  question: {
    prompt: string;
    type: "MULTIPLE_CHOICE" | "MULTIPLE_SELECT" | "TRUE_FALSE" | "ESSAY";
  };
}

interface GradingDetail extends GradingItem {
  answers: GradingAnswer[];
}

interface GradeDraft {
  awardedPoints: string;
  feedback: string;
}

function buildGradingPath(input: {
  page: number;
  search: string;
  examId: string;
  gradingStatus: string;
}) {
  const params = new URLSearchParams({
    page: String(input.page),
    limit: "20",
    ...(input.search ? { search: input.search } : {}),
    ...(input.examId ? { examId: input.examId } : {}),
    ...(input.gradingStatus ? { gradingStatus: input.gradingStatus } : {})
  });
  return `/tenant/grading?${params}`;
}

export default function GradingPage() {
  const [items, setItems] = useState<GradingItem[]>([]);
  const [exams, setExams] = useState<GradingExam[]>([]);
  const [detail, setDetail] = useState<GradingDetail | null>(null);
  const [drafts, setDrafts] = useState<Record<string, GradeDraft>>({});
  const [loading, setLoading] = useState(true);
  const [detailLoading, setDetailLoading] = useState(false);
  const [savingId, setSavingId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [examId, setExamId] = useState("");
  const [gradingStatus, setGradingStatus] = useState("PENDING");
  const readOnlyPreview = useRolePreviewFlag();

  async function loadItems() {
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest<GradingItem[]>(
        buildGradingPath({ page, search, examId, gradingStatus })
      );
      setItems(response.data);
      setTotalPages(Number(response.meta?.totalPages ?? 1));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Daftar penilaian gagal dimuat"
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiRequest<GradingItem[]>(
      buildGradingPath({ page, search, examId, gradingStatus })
    )
      .then((response) => {
        if (!active) return;
        setItems(response.data);
        setTotalPages(Number(response.meta?.totalPages ?? 1));
      })
      .catch((loadError) => {
        if (active) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Daftar penilaian gagal dimuat"
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [examId, gradingStatus, page, search]);

  useEffect(() => {
    let active = true;
    apiRequest<GradingExam[]>("/tenant/grading/exams")
      .then((response) => {
        if (active) setExams(response.data);
      })
      .catch(() => {
        if (active) setExams([]);
      });
    return () => {
      active = false;
    };
  }, []);

  async function openDetail(item: GradingItem) {
    setDetailLoading(true);
    setError("");
    setSuccess("");
    try {
      const response = await apiRequest<GradingDetail>(
        `/tenant/grading/${item.id}`
      );
      setDetail(response.data);
      setDrafts(
        Object.fromEntries(
          response.data.answers
            .filter(({ question }) => question.type === "ESSAY")
            .map((answer) => [
              answer.id,
              {
                awardedPoints:
                  answer.awardedPoints === null ||
                  answer.awardedPoints === undefined
                    ? ""
                    : String(answer.awardedPoints),
                feedback: answer.feedback ?? ""
              }
            ])
        )
      );
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Detail penilaian gagal dimuat"
      );
    } finally {
      setDetailLoading(false);
    }
  }

  async function saveGrade(answer: GradingAnswer) {
    if (!detail || readOnlyPreview) return;
    const draft = drafts[answer.id];
    const awardedPoints = Number(draft?.awardedPoints);
    if (
      !draft ||
      draft.awardedPoints === "" ||
      Number.isNaN(awardedPoints) ||
      awardedPoints < 0 ||
      awardedPoints > answer.pointsPossible
    ) {
      setError(`Nilai harus antara 0 dan ${answer.pointsPossible}.`);
      return;
    }
    setSavingId(answer.id);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/tenant/grading/${detail.id}/answers/${answer.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          awardedPoints,
          feedback: draft.feedback || undefined
        })
      });
      setSuccess("Nilai esai berhasil disimpan.");
      const refreshed = await apiRequest<GradingDetail>(
        `/tenant/grading/${detail.id}`
      );
      setDetail(refreshed.data);
      await loadItems();
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Nilai gagal disimpan"
      );
    } finally {
      setSavingId("");
    }
  }

  return (
    <AppShell area="tenant">
      <PageHeader
        title="Penilaian"
        description="Koreksi jawaban esai dan finalisasi nilai CBT peserta."
      />
      {readOnlyPreview ? (
        <Alert>
          Mode pratinjau hanya untuk memantau antrean penilaian. Perubahan nilai
          dinonaktifkan.
        </Alert>
      ) : null}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <div className="filter-panel grading-filter">
        <Input
          placeholder="Cari peserta atau ujian..."
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <Select
          value={examId}
          onChange={(event) => {
            setExamId(event.target.value);
            setPage(1);
          }}
        >
          <option value="">Semua ujian</option>
          {exams.map((exam) => (
            <option value={exam.id} key={exam.id}>
              {exam.title}
            </option>
          ))}
        </Select>
        <Select
          value={gradingStatus}
          onChange={(event) => {
            setGradingStatus(event.target.value);
            setPage(1);
          }}
        >
          <option value="">Semua status</option>
          <option value="PENDING">Perlu Koreksi</option>
          <option value="COMPLETED">Selesai</option>
          <option value="ALL_RESULTS">Semua Hasil CBT</option>
        </Select>
      </div>

      {loading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          title="Tidak ada antrean penilaian"
          description={
            gradingStatus === "PENDING"
              ? "Hanya attempt dengan jawaban esai yang perlu dikoreksi muncul di filter ini. Untuk hasil pilihan ganda yang sudah dinilai otomatis, pilih Semua Hasil CBT."
              : "Belum ada attempt CBT yang sesuai dengan filter ini."
          }
        />
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Peserta</th>
                  <th>Ujian</th>
                  <th>Attempt</th>
                  <th>Soal</th>
                  <th>Nilai</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.user.fullName}</strong>
                      <p className="muted-line">{item.user.email}</p>
                    </td>
                    <td>
                      <strong>{item.exam.title}</strong>
                      <p className="muted-line">{item.exam.subject || "-"}</p>
                    </td>
                    <td>{item.attemptNumber}</td>
                    <td>
                      {item.essayCount > 0
                        ? `${item.essayCount - item.pendingEssayCount}/${item.essayCount} esai`
                        : `${item.questionCount} objektif`}
                    </td>
                    <td>
                      {item.score === null || item.score === undefined
                        ? `Objektif: ${item.objectiveScore ?? 0}`
                        : `${item.score}/${item.maxScore}`}
                    </td>
                    <td>
                      <Badge>
                        {item.requiresManualGrading
                          ? "PERLU KOREKSI"
                          : "SELESAI"}
                      </Badge>
                    </td>
                    <td>
                      {item.essayCount > 0 ? (
                        <Button
                          className="button-secondary"
                          disabled={detailLoading}
                          onClick={() => void openDetail(item)}
                        >
                          Koreksi
                        </Button>
                      ) : (
                        <span>-</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            page={page}
            totalPages={totalPages}
            onPageChange={setPage}
          />
        </>
      )}

      <Modal
        open={Boolean(detail)}
        title={detail?.exam.title ?? "Koreksi Esai"}
        description={
          detail
            ? `${detail.user.fullName} - Attempt ${detail.attemptNumber}`
            : undefined
        }
        onClose={() => setDetail(null)}
      >
        {detail ? (
          <div className="stack">
            <div className="detail-grid">
              <div className="detail-item">
                <span>Skor Objektif</span>
                <strong>{detail.objectiveScore ?? 0}</strong>
              </div>
              <div className="detail-item">
                <span>Skor Final</span>
                <strong>
                  {detail.score === null || detail.score === undefined
                    ? "Belum final"
                    : `${detail.score}/${detail.maxScore}`}
                </strong>
              </div>
            </div>
            {detail.answers
              .filter(({ question }) => question.type === "ESSAY")
              .map((answer, index) => {
                const draft = drafts[answer.id] ?? {
                  awardedPoints: "",
                  feedback: ""
                };
                return (
                  <section className="essay-grading-card" key={answer.id}>
                    <div className="question-work-heading">
                      <Badge>Esai {index + 1}</Badge>
                      <span>Maksimal {answer.pointsPossible} poin</span>
                    </div>
                    <h3>{answer.question.prompt}</h3>
                    <div className="essay-response">
                      {answer.textAnswer || "Peserta tidak mengisi jawaban."}
                    </div>
                    <div className="form-grid">
                      <div className="field">
                        <label>Nilai</label>
                        <Input
                          type="number"
                          min={0}
                          max={answer.pointsPossible}
                          step="0.01"
                          disabled={readOnlyPreview}
                          value={draft.awardedPoints}
                          onChange={(event) =>
                            setDrafts((current) => ({
                              ...current,
                              [answer.id]: {
                                ...draft,
                                awardedPoints: event.target.value
                              }
                            }))
                          }
                        />
                      </div>
                      <div className="field">
                        <label>Penilai Terakhir</label>
                        <Input
                          disabled
                          value={answer.grader?.fullName ?? "Belum dinilai"}
                        />
                      </div>
                    </div>
                    <div className="field">
                      <label>Umpan Balik</label>
                      <Textarea
                        disabled={readOnlyPreview}
                        value={draft.feedback}
                        onChange={(event) =>
                          setDrafts((current) => ({
                            ...current,
                            [answer.id]: {
                              ...draft,
                              feedback: event.target.value
                            }
                          }))
                        }
                      />
                    </div>
                    <div className="modal-actions">
                      <Button
                        disabled={
                          readOnlyPreview || savingId === answer.id
                        }
                        onClick={() => void saveGrade(answer)}
                      >
                        {savingId === answer.id
                          ? "Menyimpan..."
                          : "Simpan Nilai"}
                      </Button>
                    </div>
                  </section>
                );
              })}
          </div>
        ) : null}
      </Modal>
    </AppShell>
  );
}
