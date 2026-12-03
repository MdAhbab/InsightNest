package com.insightnest.funding.dto;

import java.math.BigDecimal;

public record MilestoneItemDto(
        String phase,
        String title,
        BigDecimal targetAmountUsd,
        String deliverable,
        boolean completed
) {
}
