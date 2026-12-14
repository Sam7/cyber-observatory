import { z } from 'zod';
// Only enumerated structural fields. Never copy free text, victim identifiers or reference URLs.
const categories=['hacking','malware','social','misuse','physical','error','environmental','unknown'] as const;
const attributes=['confidentiality','integrity','availability','unknown'] as const;
const schema=z.object({action:z.record(z.string(),z.unknown()).optional(),attribute:z.record(z.string(),z.unknown()).optional(),victim:z.object({industry:z.string().nullish()}).optional()});
export function extractVcdbMetadata(raw:unknown){
 const value=schema.parse(raw);
 const industry=value.victim?.industry;
 return {actions:categories.filter(k=>Object.hasOwn(value.action??{},k)),attributes:attributes.filter(k=>Object.hasOwn(value.attribute??{},k)),industryCode:industry&&/^\d{2,6}$/.test(industry)?industry:null};
}
