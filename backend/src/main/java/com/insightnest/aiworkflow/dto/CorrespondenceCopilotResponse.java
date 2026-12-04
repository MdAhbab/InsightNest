package com.insightnest.aiworkflow.dto;

import java.util.List;

public record CorrespondenceCopilotResponse(
        String mode,
        String providerUsed,
        List<String> agentSteps,
        String headlineSummary,
        String suggestedSubject,
        String draftedMessage,
        List<String> talkingPoints,
        Integer remainingCredits
) {
}
