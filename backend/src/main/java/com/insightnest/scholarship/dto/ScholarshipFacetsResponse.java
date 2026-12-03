package com.insightnest.scholarship.dto;

import java.util.List;

public record ScholarshipFacetsResponse(
        List<String> regions,
        List<String> levels,
        List<String> currencies
) {
}
