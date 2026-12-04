package com.insightnest.aiworkflow;

import com.insightnest.aiworkflow.dto.ApplicationCriticRequest;
import com.insightnest.aiworkflow.dto.ApplicationCriticResponse;
import com.insightnest.aiworkflow.dto.CorrespondenceCopilotRequest;
import com.insightnest.aiworkflow.dto.CorrespondenceCopilotResponse;
import com.insightnest.aiworkflow.dto.ForumGroundingRequest;
import com.insightnest.aiworkflow.dto.ForumGroundingResponse;
import com.insightnest.aiworkflow.dto.GrantDiligenceRequest;
import com.insightnest.aiworkflow.dto.GrantDiligenceResponse;
import com.insightnest.aiworkflow.dto.PaperSynthesisRequest;
import com.insightnest.aiworkflow.dto.PaperSynthesisResponse;
import com.insightnest.aiworkflow.dto.RebuttalMatrixRequest;
import com.insightnest.aiworkflow.dto.RebuttalMatrixResponse;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/ai-workflows")
@PreAuthorize("isAuthenticated()")
public class AiWorkflowController {

    private final EmbeddedAgentWorkflowService workflowService;

    public AiWorkflowController(EmbeddedAgentWorkflowService workflowService) {
        this.workflowService = workflowService;
    }

    @PostMapping("/paper-synthesis")
    public PaperSynthesisResponse synthesizePaper(@RequestBody PaperSynthesisRequest request) {
        return workflowService.synthesizePaper(request);
    }

    @PostMapping("/correspondence-copilot")
    public CorrespondenceCopilotResponse correspondenceCopilot(@RequestBody CorrespondenceCopilotRequest request) {
        return workflowService.correspondenceCopilot(request);
    }

    @PostMapping("/application-critic")
    public ApplicationCriticResponse critiqueApplication(@RequestBody ApplicationCriticRequest request) {
        return workflowService.critiqueApplication(request);
    }

    @PostMapping("/grant-diligence")
    public GrantDiligenceResponse auditGrantDiligence(@RequestBody GrantDiligenceRequest request) {
        return workflowService.auditGrantDiligence(request);
    }

    @PostMapping("/forum-grounding")
    public ForumGroundingResponse groundForumThread(@RequestBody ForumGroundingRequest request) {
        return workflowService.groundForumThread(request);
    }

    @PostMapping("/rebuttal-matrix")
    public RebuttalMatrixResponse buildRebuttalMatrix(@RequestBody RebuttalMatrixRequest request) {
        return workflowService.buildRebuttalMatrix(request);
    }
}
