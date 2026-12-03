export function UniversityRecommendations({
  universityId,
  universityName,
}: {
  universityId: number;
  universityName: string;
}) {
  return <section data-university-id={universityId} aria-label={`Recommendations for ${universityName}`} />;
}
