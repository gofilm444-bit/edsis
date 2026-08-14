"use client";

import { useSyncExternalStore } from "react";
import { rolePreviewStorageKey } from "./role-preview";

const subscribeToRolePreview = (callback: () => void) => {
  window.addEventListener("storage", callback);
  return () => window.removeEventListener("storage", callback);
};

const getRolePreviewSnapshot = () =>
  Boolean(sessionStorage.getItem(rolePreviewStorageKey));

const getServerRolePreviewSnapshot = () => false;

export function useRolePreviewFlag() {
  return useSyncExternalStore(
    subscribeToRolePreview,
    getRolePreviewSnapshot,
    getServerRolePreviewSnapshot
  );
}
