package com.insightnest.publishing.dto;

import java.util.List;

public record VenueMatchResponse(
        String engine,
        List<String> extractedKeywords,
        int totalCandidatesEvaluated,
        List<VenueMatchResultDto> matches
) {}
