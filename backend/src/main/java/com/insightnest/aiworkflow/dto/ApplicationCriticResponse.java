package com.insightnest.aiworkflow.dto;

import java.util.List;

public record ApplicationCriticResponse(
        String providerUsed,
        List<String> agentSteps,
        int overallScore,
        int specificityScore,
        int alignmentScore,
        int evidenceScore,
        int mlReadinessPercent,
        List<RecommendedLabOrFacultyDto> recommendedFacultyOrLabs,
        List<String> strengths,
        List<String> revisionActions,
        String polishedOpeningExcerpt,
        Integer remainingCredits
) {
}
