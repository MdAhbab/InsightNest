package com.insightnest.discovery.dto;

import java.util.List;

public record RecommendedSubjectDto(
        Long programId,
        String name,
        String department,
        String type,
        String duration,
        String tuition,
        String deadline,
        int matchScore,
        List<String> matchedKeywords,
        String reason
) {}
