export type DimensionAssignments = {
  dimensionIds?: string[];
  domain?: string;
  secondaryDomain?: string;
};

export function dimensionIdsFor({ dimensionIds, domain, secondaryDomain }: DimensionAssignments): string[] {
  // An explicit empty selection leaves the record unclassified.
  return [...new Set((dimensionIds ?? [domain, secondaryDomain]).filter(
    (id): id is string => typeof id === 'string' && id.trim().length > 0,
  ))];
}
