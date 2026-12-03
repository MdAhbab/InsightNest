package com.insightnest.funding.dto;

public record DisclosurePillarDto(
        String key,
        int level,
        String label,
        int maxPoints,
        int earnedPoints,
        boolean disclosed,
        boolean ndaProtected,
        String detail
) {
}
