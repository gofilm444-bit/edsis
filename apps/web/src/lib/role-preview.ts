export const rolePreviewStorageKey = "edsis_preview_role";

export const roleLabels: Record<string, string> = {
  ADMIN_INSTITUSI: "Administrator Institusi",
  GURU_DOSEN: "Guru / Dosen",
  OPERATOR: "Operator",
  PESERTA: "Peserta"
};

export const roleDescriptions: Record<string, string> = {
  ADMIN_INSTITUSI: "Melihat pengaturan, pengguna, role, dan seluruh kontrol institusi.",
  GURU_DOSEN: "Melihat dashboard dan daftar pengguna sesuai akses pengajar.",
  OPERATOR: "Memantau dashboard serta operasional pengelolaan pengguna.",
  PESERTA: "Melihat pengalaman paling terbatas dari sisi peserta."
};
