package com.insightnest.discovery.dto;

import java.util.List;

public record UniversityRecommendationsDto(
        Long universityId,
        String universityName,
        boolean personalized,
        String engine,
        String profileSummary,
        List<RecommendedSubjectDto> subjects,
        List<RecommendedResearchDto> research,
        List<RecommendedProfessorDto> professors
) {}
