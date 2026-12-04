package com.insightnest.aiworkflow.dto;

import java.util.List;

public record ForumGroundingResponse(
        Long threadId,
        String providerUsed,
        List<String> agentSteps,
        String synthesizedReply,
        List<String> methodologicalChecklist,
        List<CitedArchiveSourceDto> citedSources,
        Integer remainingCredits
) {
}
