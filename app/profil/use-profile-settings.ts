"use client";

import { useEffect, useState, type FormEvent } from "react";
import { accountRequest, ApiError, api, apiData, jsonRequest } from "@/lib/client";
import { accountProfileSchema, avatarImageResponseSchema } from "@/lib/api-contracts";
import type { AccountProfile } from "@/lib/domain";
import { showToast } from "@/app/_components/toast";

const maxAvatarBytes = 5_000_000;
const allowedAvatarTypes = new Set(["image/jpeg", "image/png", "image/webp"]);

function errorText(cause: unknown, fallback: string) {
  return cause instanceof ApiError ? cause.message : fallback;
}

export function useProfileSettings(ownerId: string, initial: AccountProfile) {
  const [profile, setProfile] = useState(initial);
  const [name, setName] = useState(initial.name);
  const [nameBusy, setNameBusy] = useState(false);
  const [nameError, setNameError] = useState("");
  const [cropSource, setCropSource] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarError, setAvatarError] = useState("");
  const [passwordBusy, setPasswordBusy] = useState(false);
  const [passwordError, setPasswordError] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  useEffect(() => {
    if (!cropSource) return;
    return () => URL.revokeObjectURL(cropSource);
  }, [cropSource]);

  async function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (nameBusy) return;
    setNameBusy(true);
    setNameError("");
    try {
      const value = await apiData("profile", accountProfileSchema, accountRequest(ownerId, jsonRequest("PATCH", { name })));
      setProfile((current) => ({ ...current, name: value.name }));
      setName(value.name);
      showToast("Nama berhasil diperbarui.");
    } catch (cause) {
      setNameError(errorText(cause, "Nama belum dapat diperbarui."));
    } finally {
      setNameBusy(false);
    }
  }

  function chooseAvatar(file?: File) {
    setAvatarError("");
    if (!file) return;
    if (!allowedAvatarTypes.has(file.type)) {
      setAvatarError("Gunakan gambar JPEG, PNG, atau WebP.");
      return;
    }
    if (file.size > maxAvatarBytes) {
      setAvatarError("Ukuran gambar maksimal 5 MB.");
      return;
    }
    setCropSource(URL.createObjectURL(file));
  }

  function closeCropper() {
    setCropSource(null);
  }

  async function saveAvatar(blob: Blob) {
    if (avatarBusy) return;
    setAvatarBusy(true);
    setAvatarError("");
    try {
      const form = new FormData();
      form.set("image", blob, "avatar.webp");
      const saved = await apiData(
        "profile/avatar",
        avatarImageResponseSchema,
        accountRequest(ownerId, { method: "POST", body: form }),
      );
      setProfile((current) => ({ ...current, image: saved.image }));
      showToast("Foto profil berhasil diperbarui.");
      closeCropper();
    } catch (cause) {
      const message = errorText(cause, "Foto profil belum dapat disimpan.");
      throw new Error(message);
    } finally {
      setAvatarBusy(false);
    }
  }

  async function removeAvatar() {
    if (avatarBusy || !profile.image) return false;
    setAvatarBusy(true);
    setAvatarError("");
    try {
      await api("profile/avatar", accountRequest(ownerId, { method: "DELETE" }));
      setProfile((current) => ({ ...current, image: null }));
      showToast("Foto profil dihapus. Avatar inisial akan digunakan.");
      return true;
    } catch (cause) {
      setAvatarError(errorText(cause, "Foto profil belum dapat dihapus."));
      return false;
    } finally {
      setAvatarBusy(false);
    }
  }

  async function changePassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (passwordBusy) return;
    setPasswordError("");
    if (newPassword !== confirmPassword) {
      setPasswordError("Konfirmasi kata sandi baru belum cocok.");
      return;
    }
    setPasswordBusy(true);
    try {
      await api(
        "auth/change-password",
        accountRequest(ownerId, jsonRequest("POST", { currentPassword, newPassword, revokeOtherSessions: true })),
      );
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      showToast("Kata sandi diperbarui. Sesi akun di perangkat lain telah diakhiri.");
    } catch (cause) {
      setPasswordError(errorText(cause, "Kata sandi belum dapat diperbarui."));
    } finally {
      setPasswordBusy(false);
    }
  }

  return {
    profile,
    name,
    setName,
    nameBusy,
    nameError,
    cropSource,
    avatarBusy,
    avatarError,
    passwordBusy,
    passwordError,
    currentPassword,
    setCurrentPassword,
    newPassword,
    setNewPassword,
    confirmPassword,
    setConfirmPassword,
    saveName,
    chooseAvatar,
    closeCropper,
    saveAvatar,
    removeAvatar,
    changePassword,
  };
}
