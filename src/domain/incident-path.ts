/** Stable, portable path component for the lowercase domain ID grammar. */
export function incidentPageSlug(id: string): string {
  if (!/^[a-z0-9][a-z0-9._:-]*$/.test(id)) throw new Error('Invalid incident ID');
  return `incident-${id.replaceAll(':', '~3a')}-record`;
}
