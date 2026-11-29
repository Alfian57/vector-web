import { createHash } from "node:crypto";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { processAvatarImage, profileAvatarUrl } from "../../lib/server/profile";
import type { DatabaseTransaction } from "../../lib/server/db";
import { administrator, farmer, officer, ago, demoAccounts } from "./shared";

const defaultAvatarSource = "public/demo-avatars/default.webp";
const seedAvatarSources = new Map([
  [farmer.id, "public/demo-avatars/petani.webp"],
  [officer.id, "public/demo-avatars/petugas.webp"],
  [administrator.id, "public/demo-avatars/admin.webp"],
]);

export async function prepareSeedAvatars() {
  const uploadDirectory = resolve(process.cwd(), "uploads", "avatars");
  await mkdir(uploadDirectory, { recursive: true });
  const avatars = new Map<string, { image: Buffer; imageUrl: string }>();
  const defaultAvatarPath = join(uploadDirectory, "default.webp");
  await copyFile(resolve(process.cwd(), defaultAvatarSource), defaultAvatarPath);
  await writeFile(defaultAvatarPath, await processAvatarImage(await readFile(defaultAvatarPath)));

  for (const { id } of demoAccounts) {
    const uploadPath = join(uploadDirectory, `${id}.webp`);
    await copyFile(resolve(process.cwd(), seedAvatarSources.get(id) ?? defaultAvatarSource), uploadPath);
    const image = await processAvatarImage(await readFile(uploadPath));
    await writeFile(uploadPath, image);
    const version = createHash("sha256").update(image).digest("hex").slice(0, 16);
    avatars.set(id, { image, imageUrl: profileAvatarUrl(version) });
  }

  return avatars;
}

export async function seedAccounts(
  client: DatabaseTransaction,
  passwordHash: string,
  avatars: Map<string, { image: Buffer; imageUrl: string }>,
) {
  for (const { phoneNumber, ...account } of demoAccounts) {
    const avatar = avatars.get(account.id);
    if (!avatar) throw new Error("Avatar demo belum disiapkan.");
    const existing = await client.user.findUnique({ where: { email: account.email }, select: { id: true } });
    if (existing && existing.id !== account.id) {
      throw new Error(`Email ${account.email} sudah digunakan oleh akun lain.`);
    }
    if (phoneNumber) {
      const phoneOwner = await client.user.findUnique({ where: { phoneNumber }, select: { id: true } });
      if (phoneOwner && phoneOwner.id !== account.id) throw new Error("Nomor WhatsApp demo sudah digunakan akun lain.");
    }
    const verifiedPhone = phoneNumber ? { phoneNumber, phoneNumberVerified: true } : {};
    await client.user.upsert({
      where: { id: account.id },
      create: { ...account, ...verifiedPhone, emailVerified: true, image: avatar.imageUrl },
      update: {
        email: account.email,
        name: account.name,
        emailVerified: true,
        ...verifiedPhone,
        role: account.role,
        image: avatar.imageUrl,
      },
    });
    await client.account.upsert({
      where: { id: account.id },
      create: {
        id: account.id,
        userId: account.id,
        accountId: account.id,
        providerId: "credential",
        password: passwordHash,
      },
      update: { password: passwordHash, updatedAt: ago(0) },
    });
    await client.userAvatar.upsert({
      where: { userId: account.id },
      create: {
        userId: account.id,
        mimeType: "image/webp",
        image: Uint8Array.from(avatar.image),
        width: 512,
        height: 512,
      },
      update: {
        mimeType: "image/webp",
        image: Uint8Array.from(avatar.image),
        width: 512,
        height: 512,
        updatedAt: ago(0),
      },
    });
  }
}
