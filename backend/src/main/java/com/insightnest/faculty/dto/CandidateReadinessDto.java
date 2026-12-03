package com.insightnest.faculty.dto;

public record CandidateReadinessDto(
        int gateReadCount,
        int gateRequiredCount,
        boolean dmUnlocked,
        Integer bestInterviewScore,
        Integer literatureScore,
        Integer technicalScore,
        Integer alignmentScore,
        String readinessBrief,
        Long interviewSessionId
) {
}
