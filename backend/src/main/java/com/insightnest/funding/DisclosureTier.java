package com.insightnest.funding;

public enum DisclosureTier {
    BASIC,
    STRUCTURED,
    VERIFIED,
    OPEN_SCIENCE;

    public static DisclosureTier fromScore(int score) {
        if (score >= 90) {
            return OPEN_SCIENCE;
        }
        if (score >= 70) {
            return VERIFIED;
        }
        if (score >= 40) {
            return STRUCTURED;
        }
        return BASIC;
    }
}
