/** Discovery contracts. No candidate constitutes identity or rights approval. */
export type OrganisationInput = { id: string; name: string; aliases?: string[] };
export function normaliseName(name: string) {
  return name.normalize('NFKC').trim().replace(/\s+/gu, ' ').toLowerCase();
}
export type CatalogueCandidate = {
  provider: 'simple-icons';
  name: string;
  matchedNames: string[];
  revision: string;
  catalogueUrl: string;
  upstreamSource: string;
  declaredLicence: string | null;
  guidelines: string | null;
};
