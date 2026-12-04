package com.insightnest.aiworkflow.dto;

import java.util.List;

public record RebuttalMatrixResponse(
        String providerUsed,
        List<String> agentSteps,
        String executiveSummary,
        List<RebuttalRowDto> rows,
        String coverNoteToEditor,
        Integer remainingCredits
) {
}
