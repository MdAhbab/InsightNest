package com.insightnest.discovery.dto;

import java.util.List;

public record RecommendedProfessorDto(
        Long userId,
        String fullName,
        String department,
        String expertise,
        String researchInterests,
        String labName,
        int activeProjectCount,
        int matchScore,
        List<String> matchedKeywords,
        String reason
) {}
