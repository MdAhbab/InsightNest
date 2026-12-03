package com.insightnest.faculty.dto;

import java.time.Instant;
import java.util.List;

public record FacultyInboxPriorityDto(
        boolean priorityQualified,
        int priorityScore,
        String badgeLabel,
        int gateReadCount,
        int gateRequiredCount,
        int reflectionCount,
        Integer vivaScore,
        Integer literatureScore,
        Integer technicalScore,
        Integer alignmentScore,
        Long interviewSessionId,
        Instant vivaCompletedAt,
        List<String> matchedFacultyNeeds,
        String taskCompletionSummary
) {
}
