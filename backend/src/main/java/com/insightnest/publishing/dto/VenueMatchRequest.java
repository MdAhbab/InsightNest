package com.insightnest.publishing.dto;

import com.insightnest.publishing.VenueType;

public record VenueMatchRequest(
        String title,
        String abstractText,
        String keywords,
        VenueType venueType,
        Boolean openAccessOnly,
        Integer maxApcUsd,
        Integer limit
) {}
