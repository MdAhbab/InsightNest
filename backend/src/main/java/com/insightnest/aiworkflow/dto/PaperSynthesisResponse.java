package com.insightnest.aiworkflow.dto;

import java.util.List;

public record PaperSynthesisResponse(
        Long materialId,
        String materialTitle,
        String providerUsed,
        List<String> agentSteps,
        String methodologicalThesis,
        List<String> keyAssumptions,
        List<String> vulnerableEdgeCases,
        List<String> vivaPrepQuestions,
        List<RelatedLibraryItemDto> relatedLibraryResources,
        Integer remainingCredits
) {
}
