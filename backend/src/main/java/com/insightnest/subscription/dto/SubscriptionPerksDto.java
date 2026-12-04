package com.insightnest.subscription.dto;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.insightnest.subscription.BillingCycle;
import com.insightnest.subscription.SubscriptionPlan;

import java.time.Instant;
import java.util.List;

public record SubscriptionPerksDto(
        SubscriptionPlan plan,
        BillingCycle billingCycle,
        boolean active,
        @JsonProperty("isPro") boolean isPro,
        boolean pppEligible,
        String pppReason,
        double monthlyPriceUsd,
        int aiCreditsUsed,
        Integer aiCreditsLimit,
        Integer aiCreditsRemaining,
        boolean unlimitedAi,
        boolean whatIfSimulatorUnlocked,
        boolean fullExportBundleUnlocked,
        boolean earlyAlertsUnlocked,
        boolean rebuttalMatrixUnlocked,
        Instant activatedAt,
        Instant renewsAt,
        List<String> perks
) {
}
