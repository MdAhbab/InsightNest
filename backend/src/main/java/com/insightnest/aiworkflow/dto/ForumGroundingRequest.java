package com.insightnest.aiworkflow.dto;

public record ForumGroundingRequest(
        Long threadId,
        String draftPerspective
) {
}
