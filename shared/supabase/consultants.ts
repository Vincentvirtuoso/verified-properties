// packages/shared/supabase/consultants.ts
export interface ConsultantSummary {
  id: string;
  name: string;
  firmName: string;
  verified: boolean;
  practiceAreas: string[];
  propertyTypes: string[];
  serviceStates: string[];
}

export async function listConsultants(): Promise<ConsultantSummary[]> {
  return [];
}

export async function requestConsultant(_input: {
  enquiryId: string;
  consultantId: string;
  reason: string;
  consentVersion: string;
}): Promise<void> {
  throw new Error("Legal consultants are not available yet.");
}