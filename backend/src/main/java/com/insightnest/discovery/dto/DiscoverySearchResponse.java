package com.insightnest.discovery.dto;

import java.util.List;
import java.util.Map;

public record DiscoverySearchResponse(
        String query,
        List<String> normalizedTokens,
        String engine,
        int totalResults,
        Map<String, Integer> countsByType,
        List<DiscoverySearchResultDto> results
) {}
