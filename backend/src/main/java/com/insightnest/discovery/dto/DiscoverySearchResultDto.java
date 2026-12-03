package com.insightnest.discovery.dto;

import java.util.List;

public record DiscoverySearchResultDto(
        DiscoveryEntityType entityType,
        Long id,
        String title,
        String subtitle,
        String summary,
        String institution,
        String location,
        List<String> tags,
        int score,
        boolean exactKeywordMatch,
        List<String> matchedKeywords,
        String matchReason,
        String route
) {}
