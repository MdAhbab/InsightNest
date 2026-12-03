package com.insightnest.funding;

import com.insightnest.funding.dto.FunderWorkspaceResponse;
import com.insightnest.funding.dto.FundingCampaignDetailResponse;
import com.insightnest.funding.dto.FundingCampaignRequest;
import com.insightnest.funding.dto.FundingCampaignStatusRequest;
import com.insightnest.funding.dto.FundingCampaignSummaryResponse;
import com.insightnest.funding.dto.FundingLabUpdateRequest;
import com.insightnest.funding.dto.FundingLabUpdateResponse;
import com.insightnest.funding.dto.FundingPledgeRequest;
import com.insightnest.funding.dto.FundingPledgeResponse;
import com.insightnest.funding.dto.MyFundingPortfolioResponse;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/funding")
public class FundingController {

    private final FundingDisclosureService fundingService;

    public FundingController(FundingDisclosureService fundingService) {
        this.fundingService = fundingService;
    }

    @GetMapping("/campaigns")
    public List<FundingCampaignSummaryResponse> listCampaigns(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String field,
            @RequestParam(required = false) Integer minDisclosure,
            @RequestParam(required = false, defaultValue = "disclosure") String sort
    ) {
        return fundingService.listCampaigns(q, field, minDisclosure, sort);
    }

    @GetMapping("/campaigns/{id}")
    public FundingCampaignDetailResponse getCampaign(@PathVariable Long id) {
        return fundingService.getCampaignDetail(id);
    }

    @PostMapping("/campaigns")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAnyRole('FACULTY','LEARNER','ADMIN')")
    public FundingCampaignDetailResponse createCampaign(@Valid @RequestBody FundingCampaignRequest request) {
        return fundingService.createCampaign(request);
    }

    @PatchMapping("/campaigns/{id}/status")
    @PreAuthorize("isAuthenticated()")
    public FundingCampaignDetailResponse updateCampaignStatus(
            @PathVariable Long id,
            @Valid @RequestBody FundingCampaignStatusRequest request
    ) {
        return fundingService.updateCampaignStatus(id, request.getStatus());
    }

    @PostMapping("/campaigns/{id}/pledge")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("isAuthenticated()")
    public FundingPledgeResponse createPledge(
            @PathVariable Long id,
            @Valid @RequestBody FundingPledgeRequest request
    ) {
        return fundingService.createPledge(id, request);
    }

    @PostMapping("/campaigns/{id}/unlock-nda")
    @PreAuthorize("isAuthenticated()")
    public FundingCampaignDetailResponse unlockNda(@PathVariable Long id) {
        return fundingService.unlockNda(id);
    }

    @PostMapping("/campaigns/{id}/updates")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("isAuthenticated()")
    public FundingLabUpdateResponse publishLabUpdate(
            @PathVariable Long id,
            @Valid @RequestBody FundingLabUpdateRequest request
    ) {
        return fundingService.publishLabUpdate(id, request);
    }

    @GetMapping("/pledges/me")
    @PreAuthorize("isAuthenticated()")
    public MyFundingPortfolioResponse getMyPortfolio() {
        return fundingService.getMyPortfolio();
    }

    @GetMapping("/workspace/me")
    @PreAuthorize("isAuthenticated()")
    public FunderWorkspaceResponse getMyWorkspace() {
        return fundingService.getMyWorkspace();
    }
}
