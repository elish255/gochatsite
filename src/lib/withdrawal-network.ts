export const WITHDRAWAL_NETWORKS = [
  { value: "vodacom", label: "M-Pesa (Vodacom)" },
  { value: "airtel", label: "Airtel Money" },
  { value: "yas", label: "Mixx by Yas" },
  { value: "halotel", label: "HaloPesa" },
] as const;

export type WithdrawalNetwork = (typeof WITHDRAWAL_NETWORKS)[number]["value"];

export function getWithdrawalNetworkLabel(value: string | null | undefined) {
  return WITHDRAWAL_NETWORKS.find((network) => network.value === value)?.label ?? "Haijachaguliwa";
}
