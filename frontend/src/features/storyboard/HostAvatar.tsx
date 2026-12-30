"use client";

import { Character, type CharacterSpec, SPECIES, type Species } from "@video/mascot/Character";
import type { Pose } from "@video/mascot/pose";

import type { HostRig, Look } from "@/lib/types";

const isSpecies = (v?: string | null): v is Species => Boolean(v && (SPECIES as readonly string[]).includes(v));

/** Chuẩn hoá thông số nhân vật cho component `<Character />` từ dữ liệu storyboard. */
export function hostSpecOf(hostRig?: HostRig | null, hostSpecies?: string | null): CharacterSpec {
  const species: Species = isSpecies(hostRig?.species) ? hostRig.species : isSpecies(hostSpecies) ? hostSpecies : "parrot";
  const stick = species === "stickman";
  return {
    species,
    color: hostRig?.color ?? (stick ? "#1F2937" : "#FAD85D"),
    accent: hostRig?.accent ?? (stick ? "#E63946" : "#2BB673"),
    accessory: hostRig?.accessory ?? "none",
    expression: hostRig?.expression ?? (stick ? "cheeky" : "happy"),
    outfit: hostRig?.outfit ?? "none",
    outfitColor: hostRig?.outfitColor ?? null,
    hair: hostRig?.hair ?? (stick ? "short" : "none"),
  };
}

/** Ảnh thu nhỏ nhân vật thật (vẽ bằng vector rig của video, không dùng ảnh Vẹt cố định). */
export function HostAvatar({
  hostRig,
  hostSpecies,
  look,
  pose = "wave",
  action,
  size = 44,
  frameClass = "",
}: {
  hostRig?: HostRig | null;
  hostSpecies?: string | null;
  look?: Look | null;
  pose?: Pose;
  action?: string | null;
  size?: number;
  frameClass?: string;
}) {
  const spec = hostSpecOf(hostRig, hostSpecies);
  const board = look === "whiteboard" || look === "mono" || spec.species === "stickman";
  return (
    <span
      data-testid={`host-avatar-${spec.species}`}
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${board ? "border border-border/80 bg-[#FEFEFC]" : "bg-[#111827]"} ${frameClass}`}
      aria-hidden
    >
      <Character spec={spec} t={0} pose={pose} size={size} action={action} look={board ? (look === "mono" ? "mono" : "whiteboard") : look} />
    </span>
  );
}
