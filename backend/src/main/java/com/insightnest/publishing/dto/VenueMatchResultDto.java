package com.insightnest.publishing.dto;

import java.util.List;

public record VenueMatchResultDto(
        int fitScore,
        List<String> matchedKeywords,
        String whyItFits,
        String scopeAdvice,
        AcademicVenueDto venue
) {}
