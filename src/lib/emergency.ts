// Moroccan emergency numbers (PLAN.md: the permanent emergency strip).
// Shared by the app and the server, so no React Native imports here.

export const EMERGENCY_SERVICES = [
  "police",
  "gendarmerie",
  "ambulance",
  "fire",
] as const;
export type EmergencyService = (typeof EMERGENCY_SERVICES)[number];

export const EMERGENCY_NUMBERS: Record<EmergencyService, string> = {
  police: "19",
  gendarmerie: "177",
  ambulance: "15",
  fire: "150",
};
