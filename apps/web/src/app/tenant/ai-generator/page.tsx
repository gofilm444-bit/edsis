"use client";

import {
  Alert,
  Badge,
  Button,
  EmptyState,
  Input,
  LoadingState,
  PageHeader,
  Pagination,
  Select,
  Textarea
} from "@edsis/ui";
import { FormEvent, useEffect, useState } from "react";
import { AppShell } from "@/components/app-shell";
import { apiRequest } from "@/lib/api";
import { useRolePreviewFlag } from "@/lib/use-role-preview";

type QuestionType =
  | "MULTIPLE_CHOICE"
  | "MULTIPLE_SELECT"
  | "TRUE_FALSE"
  | "ESSAY";
type QuestionDifficulty = "EASY" | "MEDIUM" | "HARD";
type GenerationStatus = "PENDING" | "COMPLETED" | "FAILED";
type DraftStatus = "DRAFT" | "IMPORTED" | "REJECTED";

interface DraftOption {
  label: string;
  text: string;
  isCorrect: boolean;
}

interface AiDraft {
  id: string;
  prompt: string;
  explanation?: string | null;
  type: QuestionType;
  difficulty: QuestionDifficulty;
  points: number;
  tags: string[];
  options: DraftOption[];
  status: DraftStatus;
  importedQuestion?: {
    id: string;
    prompt: string;
    status: string;
  } | null;
}

interface AiGeneration {
  id: string;
  subject: string;
  gradeLevel?: string | null;
  topic: string;
  questionType: QuestionType;
  difficulty: QuestionDifficulty;
  questionCount: number;
  instructions?: string | null;
  provider: string;
  model: string;
  status: GenerationStatus;
  errorMessage?: string | null;
  createdAt: string;
  completedAt?: string | null;
  importedCount?: number;
  _count?: { drafts: number };
  requestedBy?: { fullName: string; email: string };
  drafts?: AiDraft[];
}

interface GeneratorForm {
  subject: string;
  gradeLevel: string;
  topic: string;
  questionType: QuestionType;
  difficulty: QuestionDifficulty;
  questionCount: string;
  instructions: string;
}

const initialForm: GeneratorForm = {
  subject: "",
  gradeLevel: "",
  topic: "",
  questionType: "MULTIPLE_CHOICE",
  difficulty: "MEDIUM",
  questionCount: "5",
  instructions: ""
};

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

const generationLabels: Record<GenerationStatus, string> = {
  PENDING: "Diproses",
  COMPLETED: "Selesai",
  FAILED: "Gagal"
};

const draftLabels: Record<DraftStatus, string> = {
  DRAFT: "Perlu Ditinjau",
  IMPORTED: "Masuk Bank Soal",
  REJECTED: "Ditolak"
};

function generationPath(page: number, search: string, status: string) {
  const params = new URLSearchParams({
    page: String(page),
    limit: "20",
    ...(search ? { search } : {}),
    ...(status ? { status } : {})
  });
  return `/tenant/ai-generator?${params}`;
}

function normalizedOptions(value: unknown): DraftOption[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(
      (option): option is Record<string, unknown> =>
        typeof option === "object" && option !== null
    )
    .map((option) => ({
      label: String(option.label ?? ""),
      text: String(option.text ?? ""),
      isCorrect: Boolean(option.isCorrect)
    }));
}

export default function AiGeneratorPage() {
  const [items, setItems] = useState<AiGeneration[]>([]);
  const [selected, setSelected] = useState<AiGeneration | null>(null);
  const [form, setForm] = useState<GeneratorForm>(initialForm);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [busyDraftId, setBusyDraftId] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const readOnlyPreview = useRolePreviewFlag();

  async function loadHistory() {
    setLoading(true);
    try {
      const response = await apiRequest<AiGeneration[]>(
        generationPath(page, search, status)
      );
      setItems(response.data);
      setTotalPages(Number(response.meta?.totalPages ?? 1));
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Riwayat AI Generator gagal dimuat"
      );
    } finally {
      setLoading(false);
    }
  }

  async function loadDetail(id: string) {
    setError("");
    try {
      const response = await apiRequest<AiGeneration>(
        `/tenant/ai-generator/${id}`
      );
      setSelected({
        ...response.data,
        drafts: response.data.drafts?.map((draft) => ({
          ...draft,
          options: normalizedOptions(draft.options)
        }))
      });
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : "Detail hasil AI gagal dimuat"
      );
    }
  }

  useEffect(() => {
    let active = true;
    apiRequest<AiGeneration[]>(generationPath(page, search, status))
      .then((response) => {
        if (!active) return;
        setItems(response.data);
        setTotalPages(Number(response.meta?.totalPages ?? 1));
      })
      .catch((loadError) => {
        if (!active) return;
        setError(
          loadError instanceof Error
            ? loadError.message
            : "Riwayat AI Generator gagal dimuat"
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [page, search, status]);

  async function generateQuestions(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (readOnlyPreview) return;
    setGenerating(true);
    setError("");
    setSuccess("");
    try {
      const response = await apiRequest<AiGeneration>(
        "/tenant/ai-generator/generate",
        {
          method: "POST",
          body: JSON.stringify({
            ...form,
            gradeLevel: form.gradeLevel || undefined,
            instructions: form.instructions || undefined,
            questionCount: Number(form.questionCount)
          })
        }
      );
      setSuccess(
        "Draf berhasil dibuat. Tinjau setiap soal sebelum mengimpornya."
      );
      setForm((current) => ({ ...initialForm, subject: current.subject }));
      setPage(1);
      await loadHistory();
      await loadDetail(response.data.id);
    } catch (generateError) {
      setError(
        generateError instanceof Error
          ? generateError.message
          : "Draf soal gagal dibuat"
      );
    } finally {
      setGenerating(false);
    }
  }

  function updateDraftLocal(
    draftId: string,
    patch: Partial<AiDraft>
  ) {
    setSelected((current) =>
      current
        ? {
            ...current,
            drafts: current.drafts?.map((draft) =>
              draft.id === draftId ? { ...draft, ...patch } : draft
            )
          }
        : current
    );
  }

  function updateOption(
    draftId: string,
    optionIndex: number,
    patch: Partial<DraftOption>
  ) {
    const draft = selected?.drafts?.find((item) => item.id === draftId);
    if (!draft) return;
    let options = draft.options.map((option, index) =>
      index === optionIndex ? { ...option, ...patch } : option
    );
    if (
      patch.isCorrect &&
      draft.type !== "MULTIPLE_SELECT"
    ) {
      options = options.map((option, index) => ({
        ...option,
        isCorrect: index === optionIndex
      }));
    }
    updateDraftLocal(draftId, { options });
  }

  async function saveDraft(draft: AiDraft) {
    if (readOnlyPreview) return;
    setBusyDraftId(draft.id);
    setError("");
    setSuccess("");
    try {
      await apiRequest(`/tenant/ai-generator/drafts/${draft.id}`, {
        method: "PATCH",
        body: JSON.stringify({
          prompt: draft.prompt,
          explanation: draft.explanation || "",
          type: draft.type,
          difficulty: draft.difficulty,
          points: Number(draft.points),
          tags: draft.tags,
          options: draft.type === "ESSAY" ? [] : draft.options
        })
      });
      setSuccess("Perubahan draf berhasil disimpan.");
      if (selected) await loadDetail(selected.id);
    } catch (saveError) {
      setError(
        saveError instanceof Error ? saveError.message : "Draf gagal disimpan"
      );
    } finally {
      setBusyDraftId("");
    }
  }

  async function processDraft(
    draft: AiDraft,
    action: "reject" | "import"
  ) {
    if (readOnlyPreview) return;
    setBusyDraftId(draft.id);
    setError("");
    setSuccess("");
    try {
      await apiRequest(
        `/tenant/ai-generator/drafts/${draft.id}/${action}`,
        { method: "POST" }
      );
      setSuccess(
        action === "import"
          ? "Soal masuk ke Bank Soal sebagai Draf."
          : "Draf AI telah ditolak."
      );
      if (selected) await loadDetail(selected.id);
      await loadHistory();
    } catch (processError) {
      setError(
        processError instanceof Error
          ? processError.message
          : "Draf gagal diproses"
      );
    } finally {
      setBusyDraftId("");
    }
  }

  return (
    <AppShell area="tenant">
      <PageHeader
        title="AI Generator Soal"
        description="Buat draf soal, tinjau hasilnya, lalu pilih soal yang layak masuk ke Bank Soal."
      />
      {readOnlyPreview ? (
        <Alert>
          Mode pratinjau hanya untuk memantau. Pembuatan, perubahan, penolakan,
          dan impor draf dinonaktifkan.
        </Alert>
      ) : null}
      {error ? <Alert tone="danger">{error}</Alert> : null}
      {success ? <Alert tone="success">{success}</Alert> : null}

      <div className="ai-generator-layout">
        <form
          className="card ai-generator-form"
          onSubmit={(event) => void generateQuestions(event)}
        >
          <h2>Buat Draf Baru</h2>
          <p>
            AI hanya membantu menyusun draf. Pengajar tetap wajib memeriksa isi
            dan kunci jawaban.
          </p>
          <div className="form-grid">
            <div className="field">
              <label>Mata Pelajaran</label>
              <Input
                required
                maxLength={120}
                value={form.subject}
                onChange={(event) =>
                  setForm({ ...form, subject: event.target.value })
                }
              />
            </div>
            <div className="field">
              <label>Kelas/Level</label>
              <Input
                maxLength={60}
                value={form.gradeLevel}
                onChange={(event) =>
                  setForm({ ...form, gradeLevel: event.target.value })
                }
              />
            </div>
          </div>
          <div className="field">
            <label>Topik</label>
            <Input
              required
              maxLength={160}
              value={form.topic}
              onChange={(event) =>
                setForm({ ...form, topic: event.target.value })
              }
            />
          </div>
          <div className="form-grid">
            <div className="field">
              <label>Tipe Soal</label>
              <Select
                value={form.questionType}
                onChange={(event) =>
                  setForm({
                    ...form,
                    questionType: event.target.value as QuestionType
                  })
                }
              >
                {Object.entries(typeLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
            <div className="field">
              <label>Kesulitan</label>
              <Select
                value={form.difficulty}
                onChange={(event) =>
                  setForm({
                    ...form,
                    difficulty: event.target.value as QuestionDifficulty
                  })
                }
              >
                {Object.entries(difficultyLabels).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </Select>
            </div>
          </div>
          <div className="field">
            <label>Jumlah Soal</label>
            <Input
              required
              type="number"
              min={1}
              max={10}
              value={form.questionCount}
              onChange={(event) =>
                setForm({ ...form, questionCount: event.target.value })
              }
            />
          </div>
          <div className="field">
            <label>Instruksi Tambahan</label>
            <Textarea
              maxLength={2000}
              placeholder="Contoh: gunakan konteks kehidupan sehari-hari dan bahasa sederhana."
              value={form.instructions}
              onChange={(event) =>
                setForm({ ...form, instructions: event.target.value })
              }
            />
          </div>
          <div className="ai-provider-note">
            Mode development menggunakan provider mock sehingga dapat diuji tanpa
            biaya API. Provider OpenAI-compatible dapat diaktifkan melalui
            konfigurasi environment.
          </div>
          <Button disabled={generating || readOnlyPreview} type="submit">
            {generating ? "Menyusun Draf..." : "Buat Draf Soal"}
          </Button>
        </form>

        <section className="ai-history">
          <div className="filter-panel cbt-filter">
            <Input
              placeholder="Cari mapel, topik, atau pembuat..."
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setPage(1);
              }}
            />
            <Select
              value={status}
              onChange={(event) => {
                setStatus(event.target.value);
                setPage(1);
              }}
            >
              <option value="">Semua status</option>
              {Object.entries(generationLabels).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          </div>
          {loading ? (
            <LoadingState />
          ) : items.length === 0 ? (
            <EmptyState
              title="Belum ada riwayat AI"
              description="Isi formulir untuk membuat kumpulan draf soal pertama."
            />
          ) : (
            <>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Materi</th>
                      <th>Tipe</th>
                      <th>Hasil</th>
                      <th>Status</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.id}>
                        <td>
                          <strong>{item.subject}</strong>
                          <p className="muted-line">
                            {item.topic}
                            {item.gradeLevel ? ` / ${item.gradeLevel}` : ""}
                          </p>
                        </td>
                        <td>{typeLabels[item.questionType]}</td>
                        <td>
                          {item.importedCount ?? 0}/{item._count?.drafts ?? 0}{" "}
                          diimpor
                        </td>
                        <td>
                          <Badge>{generationLabels[item.status]}</Badge>
                        </td>
                        <td>
                          <Button
                            className="button-secondary"
                            onClick={() => void loadDetail(item.id)}
                          >
                            Tinjau
                          </Button>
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
        </section>
      </div>

      {selected ? (
        <section className="card ai-review">
          <div className="ai-review-heading">
            <div>
              <h2>Tinjau Hasil: {selected.topic}</h2>
              <p>
                {selected.subject}
                {selected.gradeLevel ? ` / ${selected.gradeLevel}` : ""} -{" "}
                {selected.provider} / {selected.model}
              </p>
            </div>
            <Button
              className="button-secondary"
              onClick={() => setSelected(null)}
            >
              Tutup
            </Button>
          </div>
          {selected.errorMessage ? (
            <Alert tone="danger">{selected.errorMessage}</Alert>
          ) : null}
          {!selected.drafts?.length ? (
            <EmptyState
              title="Tidak ada draf"
              description="Provider tidak menghasilkan draf yang dapat ditinjau."
            />
          ) : (
            <div className="ai-draft-list">
              {selected.drafts.map((draft, index) => {
                const editable = draft.status === "DRAFT";
                const busy = busyDraftId === draft.id;
                return (
                  <article
                    className={`ai-draft-card ${
                      editable ? "" : "ai-draft-card-processed"
                    }`}
                    key={draft.id}
                  >
                    <div className="ai-draft-header">
                      <h3>Draf {index + 1}</h3>
                      <Badge>{draftLabels[draft.status]}</Badge>
                    </div>
                    <div className="field">
                      <label>Pertanyaan</label>
                      <Textarea
                        disabled={!editable || readOnlyPreview}
                        value={draft.prompt}
                        onChange={(event) =>
                          updateDraftLocal(draft.id, {
                            prompt: event.target.value
                          })
                        }
                      />
                    </div>
                    <div className="form-grid">
                      <div className="field">
                        <label>Tipe</label>
                        <Select
                          disabled={!editable || readOnlyPreview}
                          value={draft.type}
                          onChange={(event) =>
                            updateDraftLocal(draft.id, {
                              type: event.target.value as QuestionType
                            })
                          }
                        >
                          {Object.entries(typeLabels).map(([value, label]) => (
                            <option key={value} value={value}>
                              {label}
                            </option>
                          ))}
                        </Select>
                      </div>
                      <div className="field">
                        <label>Kesulitan</label>
                        <Select
                          disabled={!editable || readOnlyPreview}
                          value={draft.difficulty}
                          onChange={(event) =>
                            updateDraftLocal(draft.id, {
                              difficulty: event.target
                                .value as QuestionDifficulty
                            })
                          }
                        >
                          {Object.entries(difficultyLabels).map(
                            ([value, label]) => (
                              <option key={value} value={value}>
                                {label}
                              </option>
                            )
                          )}
                        </Select>
                      </div>
                      <div className="field">
                        <label>Poin</label>
                        <Input
                          disabled={!editable || readOnlyPreview}
                          type="number"
                          min={1}
                          max={100}
                          value={draft.points}
                          onChange={(event) =>
                            updateDraftLocal(draft.id, {
                              points: Number(event.target.value)
                            })
                          }
                        />
                      </div>
                      <div className="field">
                        <label>Tag</label>
                        <Input
                          disabled={!editable || readOnlyPreview}
                          value={draft.tags.join(", ")}
                          onChange={(event) =>
                            updateDraftLocal(draft.id, {
                              tags: event.target.value
                                .split(",")
                                .map((tag) => tag.trim())
                                .filter(Boolean)
                            })
                          }
                        />
                      </div>
                    </div>
                    <div className="field">
                      <label>Pembahasan</label>
                      <Textarea
                        disabled={!editable || readOnlyPreview}
                        value={draft.explanation ?? ""}
                        onChange={(event) =>
                          updateDraftLocal(draft.id, {
                            explanation: event.target.value
                          })
                        }
                      />
                    </div>
                    {draft.type !== "ESSAY" ? (
                      <div className="field">
                        <label>Opsi dan Kunci Jawaban</label>
                        <div className="option-list">
                          {draft.options.map((option, optionIndex) => (
                            <div
                              className="ai-option-row"
                              key={`${draft.id}-${optionIndex}`}
                            >
                              <Input
                                aria-label="Label opsi"
                                disabled={!editable || readOnlyPreview}
                                value={option.label}
                                onChange={(event) =>
                                  updateOption(draft.id, optionIndex, {
                                    label: event.target.value
                                  })
                                }
                              />
                              <Input
                                aria-label="Teks opsi"
                                disabled={!editable || readOnlyPreview}
                                value={option.text}
                                onChange={(event) =>
                                  updateOption(draft.id, optionIndex, {
                                    text: event.target.value
                                  })
                                }
                              />
                              <label className="correct-toggle">
                                <input
                                  checked={option.isCorrect}
                                  disabled={!editable || readOnlyPreview}
                                  name={`correct-${draft.id}`}
                                  type={
                                    draft.type === "MULTIPLE_SELECT"
                                      ? "checkbox"
                                      : "radio"
                                  }
                                  onChange={(event) =>
                                    updateOption(draft.id, optionIndex, {
                                      isCorrect: event.target.checked
                                    })
                                  }
                                />
                                Benar
                              </label>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : null}
                    {draft.importedQuestion ? (
                      <Alert>
                        Tersimpan di Bank Soal sebagai{" "}
                        {draft.importedQuestion.status}.
                      </Alert>
                    ) : null}
                    {editable ? (
                      <div className="action-row">
                        <Button
                          className="button-secondary"
                          disabled={busy || readOnlyPreview}
                          onClick={() => void saveDraft(draft)}
                        >
                          {busy ? "Memproses..." : "Simpan Perubahan"}
                        </Button>
                        <Button
                          disabled={busy || readOnlyPreview}
                          onClick={() => void processDraft(draft, "import")}
                        >
                          Impor ke Bank Soal
                        </Button>
                        <Button
                          className="button-danger"
                          disabled={busy || readOnlyPreview}
                          onClick={() => void processDraft(draft, "reject")}
                        >
                          Tolak Draf
                        </Button>
                      </div>
                    ) : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : null}
    </AppShell>
  );
}
