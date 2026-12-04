package com.insightnest.aiworkflow.dto;

import java.util.List;

public record GrantDiligenceResponse(
        Long campaignId,
        String providerUsed,
        List<String> agentSteps,
        String diligenceVerdict,
        int verifiabilityScore,
        String budgetEfficiencyNote,
        List<String> strengths,
        List<String> riskFlags,
        List<GrantMilestoneCheckDto> milestoneChecks,
        List<String> funderQuestions,
        List<ComparableCampaignDto> comparableCampaigns,
        Integer remainingCredits
) {
}
