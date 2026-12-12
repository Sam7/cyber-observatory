import type { z } from 'zod';
import type { IncidentTypeSchema } from './schema.ts';

export const incidentTypeLabels: Record<z.infer<typeof IncidentTypeSchema>, string> = {
  unauthorised_access: 'Unauthorised access', data_breach: 'Data breach', data_theft: 'Data theft',
  data_extortion: 'Data extortion', ransomware: 'Ransomware', service_disruption: 'Service disruption',
  ddos: 'Distributed denial of service', supply_chain_compromise: 'Supply-chain compromise',
  third_party_compromise: 'Third-party compromise', credential_compromise: 'Credential compromise',
  social_engineering: 'Social engineering', other: 'Other incident type',
};
