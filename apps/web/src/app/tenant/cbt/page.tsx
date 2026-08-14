"use client";

import {
  Alert,
  Badge,
  Button,
  ConfirmationDialog,
  EmptyState,
  Input,
  LoadingState,
  Modal,
  PageHeader,
  Pagination,
  Select,
  Textarea
} from "@edsis/ui";
import { FormEvent, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { apiRequest } from "@/lib/api";
import { useRolePreviewFlag } from "@/lib/use-role-preview";

type CbtExamStatus = "DRAFT" | "PUBLISHED" | "CLOSED" | "ARCHIVED";

interface QuestionBankItem {
  id: string;
  subject: string;
  gradeLevel?: string | null;
  topic?: string | null;
  prompt: string;
  points: number;
}

interface CbtExamQuestion {
  questionId: string;
  question: QuestionBankItem;
}

interface CbtExam {
  id: string;
  title: string;
  description?: string | null;
  subject?: string | null;
  gradeLevel?: string | null;
  durationMinutes: number;
  startAt?: string | null;
  endAt?: string | null;
  status: CbtExamStatus;
  shuffleQuestions: boolean;
  showResult: boolean;
  maxAttempts: number;
  _count?: { questions: number };
  questions?: CbtExamQuestion[];
}

interface ExamForm {
  title: string;
  description: string;
  subject: string;
  gradeLevel: string;
  durationMinutes: string;
  startAt: string;
  endAt: string;
  status: CbtExamStatus;
  shuffleQuestions: boolean;
  showResult: boolean;
  maxAttempts: string;
  questionIds: string[];
}

const statusLabels: Record<CbtExamStatus, string> = {
  DRAFT: "Draf",
  PUBLISHED: "Publikasi",
  CLOSED: "Ditutup",
  ARCHIVED: "Arsip"
};

const initialForm = (): ExamForm => ({
  title: "",
  description: "",
  subject: "",
  gradeLevel: "",
  durationMinutes: "60",
  startAt: "",
  endAt: "",
  status: "DRAFT",
  shuffleQuestions: false,
  showResult: false,
  maxAttempts: "1",
  questionIds: []
});

function toDateTimeLocal(value?: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const offset = date.getTimezoneOffset() * 60_000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function toIso(value: string) {
  return value ? new Date(value).toISOString() : undefined;
}

function toPayload(form: ExamForm) {
  return {
    title: form.title,
    description: form.description || undefined,
    subject: form.subject || undefined,
    gradeLevel: form.gradeLevel || undefined,
    durationMinutes: Number(form.durationMinutes || 60),
    startAt: toIso(form.startAt),
    endAt: toIso(form.endAt),
    status: form.status,
    shuffleQuestions: form.shuffleQuestions,
    showResult: form.showResult,
    maxAttempts: Number(form.maxAttempts || 1),
    questionIds: form.questionIds
  };
}

function toForm(exam: CbtExam): ExamForm {
  return {
    title: exam.title,
    description: exam.description ?? "",
    subject: exam.subject ?? "",
    gradeLevel: exam.gradeLevel ?? "",
    durationMinutes: String(exam.durationMinutes),
    startAt: toDateTimeLocal(exam.startAt),
    endAt: toDateTimeLocal(exam.endAt),
    status: exam.status,
    shuffleQuestions: exam.shuffleQuestions,
    showResult: exam.showResult,
    maxAttempts: String(exam.maxAttempts),
    questionIds: exam.questions?.map((item) => item.questionId) ?? []
  };
}

function buildCbtPath(input: {
  page: number;
  search: string;
  subject: string;
  status: string;
}) {
  const params = new URLSearchParams({
    page: String(input.page),
    limit: "20",
    ...(input.search ? { search: input.search } : {}),
    ...(input.subject ? { subject: input.subject } : {}),
    ...(input.status ? { status: input.status } : {})
  });
  return `/tenant/cbt?${params}`;
}

export default function CbtPage() {
  const [items, setItems] = useState<CbtExam[]>([]);
  const [questions, setQuestions] = useState<QuestionBankItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [questionLoading, setQuestionLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [status, setStatus] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<CbtExam | null>(null);
  const [form, setForm] = useState<ExamForm>(initialForm);
  const [saving, setSaving] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<CbtExam | null>(null);
  const readOnlyPreview = useRolePreviewFlag();

  async function loadExams() {
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest<CbtExam[]>(buildCbtPath({ page, search, subject, status }));
      setItems(response.data);
      setTotalPages(Number(response.meta?.totalPages ?? 1));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Ujian CBT gagal dimuat");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiRequest<CbtExam[]>(buildCbtPath({ page, search, subject, status }))
      .then((response) => {
        if (!active) return;
        setItems(response.data);
        setTotalPages(Number(response.meta?.totalPages ?? 1));
      })
      .catch((loadError) => {
        if (!active) return;
        setError(loadError instanceof Error ? loadError.message : "Ujian CBT gagal dimuat");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, search, status, subject]);

  useEffect(() => {
    let active = true;
    apiRequest<QuestionBankItem[]>("/tenant/question-bank?status=PUBLISHED&limit=100")
      .then((response) => {
        if (active) setQuestions(response.data);
      })
      .catch(() => {
        if (active) setQuestions([]);
      })
      .finally(() => {
        if (active) setQuestionLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  function openCreate() {
    setEditing(null);
    setForm(initialForm());
    setEditorOpen(true);
    setError("");
    setSuccess("");
  }

  async function openEdit(exam: CbtExam) {
    setError("");
    setSuccess("");
    try {
      const response = await apiRequest<CbtExam>(`/tenant/cbt/${exam.id}`);
      setEditing(response.data);
      setForm(toForm(response.data));
      setEditorOpen(true);
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Detail ujian gagal dimuat");
    }
  }

  function toggleQuestion(questionId: string) {
    setForm((current) => ({
      ...current,
      questionIds: current.questionIds.includes(questionId)
        ? current.questionIds.filter((id) => id !== questionId)
        : [...current.questionIds, questionId]
    }));
  }

  async function saveExam(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnlyPreview) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload = toPayload(form);
      if (editing) {
        await apiRequest(`/tenant/cbt/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
        setSuccess("Ujian CBT berhasil diperbarui.");
      } else {
        await apiRequest("/tenant/cbt", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        setSuccess("Ujian CBT berhasil dibuat.");
      }
      setEditorOpen(false);
      await loadExams();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Ujian CBT gagal disimpan");
    } finally {
      setSaving(false);
    }
  }

  async function publishExam(exam: CbtExam) {
    if (readOnlyPreview) return;
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/tenant/cbt/${exam.id}/publish`, { method: "POST" });
      setSuccess("Ujian CBT berhasil dipublikasikan.");
      await loadExams();
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "Ujian CBT gagal dipublikasikan");
    }
  }

  async function archiveExam() {
    if (!archiveTarget || readOnlyPreview) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/tenant/cbt/${archiveTarget.id}`, { method: "DELETE" });
      setArchiveTarget(null);
      setSuccess("Ujian CBT berhasil diarsipkan.");
      await loadExams();
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : "Ujian CBT gagal diarsipkan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell area="tenant">
      <PageHeader
        title="CBT"
        description="Susun paket ujian berbasis Bank Soal, jadwal, durasi, dan status publikasi."
        action={<Button disabled={readOnlyPreview} onClick={openCreate}>Tambah Ujian</Button>}
      />
      {readOnlyPreview ? <Alert>Mode pratinjau hanya untuk memantau data. Aksi tambah, edit, publish, dan arsip dinonaktifkan.</Alert> : null}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <div className="filter-panel cbt-filter">
        <Input
          placeholder="Cari judul, deskripsi, mapel..."
          value={search}
          onChange={(event) => {
            setSearch(event.target.value);
            setPage(1);
          }}
        />
        <Input
          placeholder="Mapel"
          value={subject}
          onChange={(event) => {
            setSubject(event.target.value);
            setPage(1);
          }}
        />
        <Select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">Semua status</option>
          {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      </div>

      {loading ? <LoadingState /> : items.length === 0 ? (
        <EmptyState title="Belum ada ujian CBT" description="Buat paket ujian dari soal yang sudah dipublikasikan di Bank Soal." />
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Ujian</th>
                  <th>Mapel</th>
                  <th>Jadwal</th>
                  <th>Durasi</th>
                  <th>Soal</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.title}</strong>
                      <p className="muted-line">{item.description || "Tanpa deskripsi"}</p>
                    </td>
                    <td>{item.subject || "-"}{item.gradeLevel ? ` / ${item.gradeLevel}` : ""}</td>
                    <td>{item.startAt ? new Date(item.startAt).toLocaleString("id-ID") : "Belum dijadwalkan"}</td>
                    <td>{item.durationMinutes} menit</td>
                    <td>{item._count?.questions ?? 0}</td>
                    <td><Badge>{statusLabels[item.status]}</Badge></td>
                    <td>
                      <div className="action-row">
                        <Button className="button-secondary" onClick={() => void openEdit(item)}>Edit</Button>
                        {item.status !== "PUBLISHED" ? (
                          <Button
                            className="button-secondary"
                            disabled={readOnlyPreview}
                            onClick={() => void publishExam(item)}
                          >
                            Publish
                          </Button>
                        ) : null}
                        <Button className="button-danger" disabled={readOnlyPreview} onClick={() => setArchiveTarget(item)}>Arsip</Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination page={page} totalPages={totalPages} onPageChange={setPage} />
        </>
      )}

      <Modal
        open={editorOpen}
        title={editing ? "Edit Ujian CBT" : "Tambah Ujian CBT"}
        description="Pilih soal published dari Bank Soal sebagai isi paket ujian."
        onClose={() => setEditorOpen(false)}
      >
        <form className="stack" onSubmit={(event) => void saveExam(event)}>
          <div className="field">
            <label>Judul Ujian</label>
            <Input required value={form.title} onChange={(event) => setForm({ ...form, title: event.target.value })} />
          </div>
          <div className="field">
            <label>Deskripsi</label>
            <Textarea value={form.description} onChange={(event) => setForm({ ...form, description: event.target.value })} />
          </div>
          <div className="form-grid">
            <div className="field">
              <label>Mapel</label>
              <Input value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} />
            </div>
            <div className="field">
              <label>Kelas/Level</label>
              <Input value={form.gradeLevel} onChange={(event) => setForm({ ...form, gradeLevel: event.target.value })} />
            </div>
            <div className="field">
              <label>Durasi (menit)</label>
              <Input min={1} max={600} type="number" value={form.durationMinutes} onChange={(event) => setForm({ ...form, durationMinutes: event.target.value })} />
            </div>
            <div className="field">
              <label>Maks. Attempt</label>
              <Input min={1} max={10} type="number" value={form.maxAttempts} onChange={(event) => setForm({ ...form, maxAttempts: event.target.value })} />
            </div>
            <div className="field">
              <label>Mulai</label>
              <Input type="datetime-local" value={form.startAt} onChange={(event) => setForm({ ...form, startAt: event.target.value })} />
            </div>
            <div className="field">
              <label>Selesai</label>
              <Input type="datetime-local" value={form.endAt} onChange={(event) => setForm({ ...form, endAt: event.target.value })} />
            </div>
            <div className="field">
              <label>Status</label>
              <Select value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value as CbtExamStatus })}>
                {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            </div>
          </div>
          <div className="checkbox-grid">
            <label className="checkbox-item">
              <input
                type="checkbox"
                checked={form.shuffleQuestions}
                onChange={(event) => setForm({ ...form, shuffleQuestions: event.target.checked })}
              />
              <span>Acak soal</span>
            </label>
            <label className="checkbox-item">
              <input
                type="checkbox"
                checked={form.showResult}
                onChange={(event) => setForm({ ...form, showResult: event.target.checked })}
              />
              <span>Tampilkan hasil setelah ujian</span>
            </label>
          </div>
          <div className="field">
            <label>Soal Ujian ({form.questionIds.length} dipilih)</label>
            {questionLoading ? <LoadingState /> : questions.length === 0 ? (
              <EmptyState title="Belum ada soal published" description="Publish soal di Bank Soal terlebih dahulu agar bisa dipakai di CBT." />
            ) : (
              <div className="question-picker">
                {questions.map((question) => (
                  <label className="question-picker-item" key={question.id}>
                    <input
                      type="checkbox"
                      checked={form.questionIds.includes(question.id)}
                      onChange={() => toggleQuestion(question.id)}
                    />
                    <span>
                      <strong>{question.prompt}</strong>
                      <small>{question.subject}{question.topic ? ` / ${question.topic}` : ""} - {question.points} poin</small>
                    </span>
                  </label>
                ))}
              </div>
            )}
          </div>
          <div className="modal-actions">
            <Button className="button-secondary" type="button" onClick={() => setEditorOpen(false)}>Batal</Button>
            <Button disabled={saving || readOnlyPreview} type="submit">{saving ? "Menyimpan..." : "Simpan Ujian"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(archiveTarget)}
        title="Arsipkan ujian CBT?"
        description="Ujian akan disembunyikan dari daftar aktif. Riwayat audit tetap tersimpan."
        confirmLabel="Arsipkan"
        busy={saving}
        onConfirm={() => void archiveExam()}
        onClose={() => setArchiveTarget(null)}
      />
    </AppShell>
  );
}
