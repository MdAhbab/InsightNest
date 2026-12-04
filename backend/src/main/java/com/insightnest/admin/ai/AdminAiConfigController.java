package com.insightnest.admin.ai;

import com.insightnest.admin.ai.dto.AdminAiConfigDto;
import com.insightnest.admin.ai.dto.AdminAiProbeResponse;
import com.insightnest.admin.ai.dto.UpdateAdminAiConfigRequest;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Admin AI & Models governance endpoints ({@code /api/v1/admin/ai-config}).
 * Restricted strictly to {@code ROLE_ADMIN}. Never exposes raw API keys in responses.
 */
@RestController
@RequestMapping("/api/v1/admin/ai-config")
@PreAuthorize("hasRole('ADMIN')")
public class AdminAiConfigController {

    private final AiProviderCascadeService cascadeService;

    public AdminAiConfigController(AiProviderCascadeService cascadeService) {
        this.cascadeService = cascadeService;
    }

    @GetMapping
    public AdminAiConfigDto getConfig() {
        return cascadeService.getAdminConfig();
    }

    @PutMapping
    public AdminAiConfigDto updateConfig(
            @RequestBody(required = false) UpdateAdminAiConfigRequest request
    ) {
        return cascadeService.updateAdminConfig(request);
    }

    @PostMapping("/test")
    public AdminAiProbeResponse testLiveCascade() {
        return cascadeService.probeLiveCascade();
    }
}
