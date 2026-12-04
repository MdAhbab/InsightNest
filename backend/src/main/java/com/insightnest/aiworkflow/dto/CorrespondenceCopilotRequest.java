package com.insightnest.aiworkflow.dto;

public record CorrespondenceCopilotRequest(
        String mode,
        Long facultyId,
        Long conversationId,
        String draftContext
) {
}
