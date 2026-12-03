package com.insightnest.funding.dto;

import java.math.BigDecimal;

public record BudgetItemDto(
        String category,
        BigDecimal amountUsd,
        String rationale
) {
}
