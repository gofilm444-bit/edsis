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

type QuestionType = "MULTIPLE_CHOICE" | "MULTIPLE_SELECT" | "TRUE_FALSE" | "ESSAY";
type QuestionDifficulty = "EASY" | "MEDIUM" | "HARD";
type QuestionStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED";

interface QuestionOption {
  id?: string;
  label: string;
  text: string;
  isCorrect: boolean;
}

interface QuestionBankItem {
  id: string;
  subject: string;
  gradeLevel?: string | null;
  topic?: string | null;
  type: QuestionType;
  difficulty: QuestionDifficulty;
  status: QuestionStatus;
  prompt: string;
  explanation?: string | null;
  points: number;
  tags: string[];
  createdAt: string;
  options: QuestionOption[];
  creator?: { fullName: string; email: string } | null;
}

interface QuestionForm {
  subject: string;
  gradeLevel: string;
  topic: string;
  type: QuestionType;
  difficulty: QuestionDifficulty;
  status: QuestionStatus;
  prompt: string;
  explanation: string;
  points: string;
  tags: string;
  options: QuestionOption[];
}

const emptyOptions = (): QuestionOption[] => [
  { label: "A", text: "", isCorrect: true },
  { label: "B", text: "", isCorrect: false },
  { label: "C", text: "", isCorrect: false },
  { label: "D", text: "", isCorrect: false }
];

const trueFalseOptions = (): QuestionOption[] => [
  { label: "A", text: "Benar", isCorrect: true },
  { label: "B", text: "Salah", isCorrect: false }
];

const initialForm = (): QuestionForm => ({
  subject: "",
  gradeLevel: "",
  topic: "",
  type: "MULTIPLE_CHOICE",
  difficulty: "MEDIUM",
  status: "DRAFT",
  prompt: "",
  explanation: "",
  points: "1",
  tags: "",
  options: emptyOptions()
});

const typeLabels: Record<QuestionType, string> = {
  MULTIPLE_CHOICE: "Pilihan Ganda",
  MULTIPLE_SELECT: "Multi Jawaban",
  TRUE_FALSE: "Benar/Salah",
  ESSAY: "Esai"
};

const difficultyLabels: Record<QuestionDifficulty, string> = {
  EASY: "Mudah",
  MEDIUM: "Sedang",
  HARD: "Sulit"
};

const statusLabels: Record<QuestionStatus, string> = {
  DRAFT: "Draf",
  PUBLISHED: "Publikasi",
  ARCHIVED: "Arsip"
};

function toForm(item: QuestionBankItem): QuestionForm {
  return {
    subject: item.subject,
    gradeLevel: item.gradeLevel ?? "",
    topic: item.topic ?? "",
    type: item.type,
    difficulty: item.difficulty,
    status: item.status,
    prompt: item.prompt,
    explanation: item.explanation ?? "",
    points: String(item.points),
    tags: item.tags.join(", "),
    options: item.options.length > 0 ? item.options : emptyOptions()
  };
}

function toPayload(form: QuestionForm) {
  const type = form.type;
  return {
    subject: form.subject,
    gradeLevel: form.gradeLevel || undefined,
    topic: form.topic || undefined,
    type,
    difficulty: form.difficulty,
    status: form.status,
    prompt: form.prompt,
    explanation: form.explanation || undefined,
    points: Number(form.points || 1),
    tags: form.tags.split(",").map((tag) => tag.trim()).filter(Boolean),
    options: type === "ESSAY"
      ? []
      : form.options
          .map((option) => ({
            label: option.label,
            text: option.text,
            isCorrect: option.isCorrect
          }))
          .filter((option) => option.label && option.text)
  };
}

function buildQuestionBankPath(input: {
  page: number;
  search: string;
  subject: string;
  type: string;
  difficulty: string;
  status: string;
}) {
  const params = new URLSearchParams({
    page: String(input.page),
    limit: "20",
    ...(input.search ? { search: input.search } : {}),
    ...(input.subject ? { subject: input.subject } : {}),
    ...(input.type ? { type: input.type } : {}),
    ...(input.difficulty ? { difficulty: input.difficulty } : {}),
    ...(input.status ? { status: input.status } : {})
  });
  return `/tenant/question-bank?${params}`;
}

export default function QuestionBankPage() {
  const [items, setItems] = useState<QuestionBankItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [subject, setSubject] = useState("");
  const [type, setType] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [status, setStatus] = useState("");
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState<QuestionBankItem | null>(null);
  const [form, setForm] = useState<QuestionForm>(initialForm);
  const [saving, setSaving] = useState(false);
  const [archiveTarget, setArchiveTarget] = useState<QuestionBankItem | null>(null);
  const readOnlyPreview = useRolePreviewFlag();

  async function loadItems() {
    setLoading(true);
    setError("");
    try {
      const response = await apiRequest<QuestionBankItem[]>(buildQuestionBankPath({
        page,
        search,
        subject,
        type,
        difficulty,
        status
      }));
      setItems(response.data);
      setTotalPages(Number(response.meta?.totalPages ?? 1));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Bank soal gagal dimuat");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    apiRequest<QuestionBankItem[]>(buildQuestionBankPath({
      page,
      search,
      subject,
      type,
      difficulty,
      status
    }))
      .then((response) => {
        if (!active) return;
        setItems(response.data);
        setTotalPages(Number(response.meta?.totalPages ?? 1));
      })
      .catch((loadError) => {
        if (!active) return;
        setError(loadError instanceof Error ? loadError.message : "Bank soal gagal dimuat");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [difficulty, page, search, status, subject, type]);

  function openCreate() {
    setEditing(null);
    setForm(initialForm());
    setEditorOpen(true);
    setError("");
    setSuccess("");
  }

  function openEdit(item: QuestionBankItem) {
    setEditing(item);
    setForm(toForm(item));
    setEditorOpen(true);
    setError("");
    setSuccess("");
  }

  function updateOption(index: number, patch: Partial<QuestionOption>) {
    setForm((current) => ({
      ...current,
      options: current.options.map((option, optionIndex) =>
        optionIndex === index ? { ...option, ...patch } : option
      )
    }));
  }

  function setSingleCorrect(index: number) {
    setForm((current) => ({
      ...current,
      options: current.options.map((option, optionIndex) => ({
        ...option,
        isCorrect: optionIndex === index
      }))
    }));
  }

  async function saveQuestion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnlyPreview) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const payload = toPayload(form);
      if (editing) {
        await apiRequest(`/tenant/question-bank/${editing.id}`, {
          method: "PATCH",
          body: JSON.stringify(payload)
        });
        setSuccess("Soal berhasil diperbarui.");
      } else {
        await apiRequest("/tenant/question-bank", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        setSuccess("Soal berhasil ditambahkan.");
      }
      setEditorOpen(false);
      await loadItems();
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Soal gagal disimpan");
    } finally {
      setSaving(false);
    }
  }

  async function publishQuestion(item: QuestionBankItem) {
    if (readOnlyPreview) return;
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/tenant/question-bank/${item.id}/publish`, { method: "POST" });
      setSuccess("Soal berhasil dipublikasikan.");
      await loadItems();
    } catch (publishError) {
      setError(publishError instanceof Error ? publishError.message : "Soal gagal dipublikasikan");
    }
  }

  async function archiveQuestion() {
    if (!archiveTarget || readOnlyPreview) return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/tenant/question-bank/${archiveTarget.id}`, { method: "DELETE" });
      setSuccess("Soal berhasil diarsipkan.");
      setArchiveTarget(null);
      await loadItems();
    } catch (archiveError) {
      setError(archiveError instanceof Error ? archiveError.message : "Soal gagal diarsipkan");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell area="tenant">
      <PageHeader
        title="Bank Soal"
        description="Kelola soal, opsi jawaban, tingkat kesulitan, dan status publikasi."
        action={<Button disabled={readOnlyPreview} onClick={openCreate}>Tambah Soal</Button>}
      />
      {readOnlyPreview ? <Alert>Mode pratinjau hanya untuk memantau data. Aksi tambah, edit, publish, dan arsip dinonaktifkan.</Alert> : null}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <div className="filter-panel question-filter">
        <Input
          placeholder="Cari soal, mapel, topik..."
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
        <Select value={type} onChange={(event) => { setType(event.target.value); setPage(1); }}>
          <option value="">Semua tipe</option>
          {Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <Select value={difficulty} onChange={(event) => { setDifficulty(event.target.value); setPage(1); }}>
          <option value="">Semua level</option>
          {Object.entries(difficultyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
        <Select value={status} onChange={(event) => { setStatus(event.target.value); setPage(1); }}>
          <option value="">Semua status</option>
          {Object.entries(statusLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </Select>
      </div>

      {loading ? <LoadingState /> : items.length === 0 ? (
        <EmptyState title="Bank soal masih kosong" description="Tambahkan soal pertama agar siap dipakai modul CBT berikutnya." />
      ) : (
        <>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Soal</th>
                  <th>Mapel</th>
                  <th>Tipe</th>
                  <th>Level</th>
                  <th>Status</th>
                  <th>Aksi</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td>
                      <strong>{item.prompt}</strong>
                      <p className="muted-line">
                        {item.topic || "Tanpa topik"} - {item.points} poin
                      </p>
                    </td>
                    <td>{item.subject}{item.gradeLevel ? ` / ${item.gradeLevel}` : ""}</td>
                    <td>{typeLabels[item.type]}</td>
                    <td>{difficultyLabels[item.difficulty]}</td>
                    <td><Badge>{statusLabels[item.status]}</Badge></td>
                    <td>
                      <div className="action-row">
                        <Button className="button-secondary" onClick={() => openEdit(item)}>Edit</Button>
                        {item.status !== "PUBLISHED" ? (
                          <Button
                            className="button-secondary"
                            disabled={readOnlyPreview}
                            onClick={() => void publishQuestion(item)}
                          >
                            Publish
                          </Button>
                        ) : null}
                        <Button
                          className="button-danger"
                          disabled={readOnlyPreview}
                          onClick={() => setArchiveTarget(item)}
                        >
                          Arsip
                        </Button>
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
        title={editing ? "Edit Soal" : "Tambah Soal"}
        description="Lengkapi informasi soal dan opsi jawabannya."
        onClose={() => setEditorOpen(false)}
      >
        <form className="stack" onSubmit={(event) => void saveQuestion(event)}>
          <div className="form-grid">
            <div className="field">
              <label>Mapel</label>
              <Input required value={form.subject} onChange={(event) => setForm({ ...form, subject: event.target.value })} />
            </div>
            <div className="field">
              <label>Kelas/Level</label>
              <Input value={form.gradeLevel} onChange={(event) => setForm({ ...form, gradeLevel: event.target.value })} />
            </div>
            <div className="field">
              <label>Topik</label>
              <Input value={form.topic} onChange={(event) => setForm({ ...form, topic: event.target.value })} />
            </div>
            <div className="field">
              <label>Poin</label>
              <Input min={1} max={100} type="number" value={form.points} onChange={(event) => setForm({ ...form, points: event.target.value })} />
            </div>
            <div className="field">
              <label>Tipe Soal</label>
              <Select
                value={form.type}
                onChange={(event) => {
                  const nextType = event.target.value as QuestionType;
                  setForm({
                    ...form,
                    type: nextType,
                    options: nextType === "TRUE_FALSE" ? trueFalseOptions() : form.options
                  });
                }}
              >
                {Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            </div>
            <div className="field">
              <label>Kesulitan</label>
              <Select value={form.difficulty} onChange={(event) => setForm({ ...form, difficulty: event.target.value as QuestionDifficulty })}>
                {Object.entries(difficultyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </Select>
            </div>
          </div>
          <div className="field">
            <label>Pertanyaan</label>
            <Textarea required value={form.prompt} onChange={(event) => setForm({ ...form, prompt: event.target.value })} />
          </div>
          <div className="field">
            <label>Pembahasan</label>
            <Textarea value={form.explanation} onChange={(event) => setForm({ ...form, explanation: event.target.value })} />
          </div>
          <div className="field">
            <label>Tag</label>
            <Input placeholder="pisahkan dengan koma" value={form.tags} onChange={(event) => setForm({ ...form, tags: event.target.value })} />
          </div>
          {form.type !== "ESSAY" ? (
            <div className="field">
              <label>Opsi Jawaban</label>
              <div className="option-list">
                {form.options.map((option, index) => (
                  <div className="option-row" key={`${option.label}-${index}`}>
                    <Input
                      aria-label="Label opsi"
                      value={option.label}
                      onChange={(event) => updateOption(index, { label: event.target.value })}
                    />
                    <Input
                      aria-label="Teks opsi"
                      value={option.text}
                      onChange={(event) => updateOption(index, { text: event.target.value })}
                    />
                    <label className="correct-toggle">
                      <input
                        type={form.type === "MULTIPLE_SELECT" ? "checkbox" : "radio"}
                        name="correct-answer"
                        checked={option.isCorrect}
                        onChange={(event) => {
                          if (form.type === "MULTIPLE_SELECT") {
                            updateOption(index, { isCorrect: event.target.checked });
                          } else {
                            setSingleCorrect(index);
                          }
                        }}
                      />
                      Benar
                    </label>
                  </div>
                ))}
              </div>
            </div>
          ) : null}
          <div className="modal-actions">
            <Button className="button-secondary" type="button" onClick={() => setEditorOpen(false)}>Batal</Button>
            <Button disabled={saving || readOnlyPreview} type="submit">{saving ? "Menyimpan..." : "Simpan Soal"}</Button>
          </div>
        </form>
      </Modal>

      <ConfirmationDialog
        open={Boolean(archiveTarget)}
        title="Arsipkan soal?"
        description="Soal akan disembunyikan dari daftar aktif, tetapi riwayat audit tetap tersimpan."
        confirmLabel="Arsipkan"
        busy={saving}
        onConfirm={() => void archiveQuestion()}
        onClose={() => setArchiveTarget(null)}
      />
    </AppShell>
  );
}
