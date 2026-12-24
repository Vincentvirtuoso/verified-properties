import { PopulatedProperty } from "@/types";

export * from "@affilhomes/shared/utils/helpers";

export const isBoosted = (item: PopulatedProperty) =>
  !!item.boostEndsAt && new Date(item.boostEndsAt).getTime() > Date.now();

export const formatBoostEnd = (iso: string) =>
  new Date(iso).toLocaleDateString("en-NG", {
    timeZone: "Africa/Lagos",
    day: "numeric",
    month: "long",
  });

export const boostDaysLeft = (iso: string) =>
  Math.max(1, Math.ceil((new Date(iso).getTime() - Date.now()) / 86_400_000));
