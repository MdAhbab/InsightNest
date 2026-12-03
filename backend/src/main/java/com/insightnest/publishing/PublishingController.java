package com.insightnest.publishing;

import com.insightnest.publishing.dto.AcademicVenueDto;
import com.insightnest.publishing.dto.CreateSubmissionPlanRequest;
import com.insightnest.publishing.dto.ResearcherAssistRequest;
import com.insightnest.publishing.dto.ResearcherAssistResponse;
import com.insightnest.publishing.dto.SubmissionPlanDto;
import com.insightnest.publishing.dto.UpdateSubmissionPlanRequest;
import com.insightnest.publishing.dto.VenueMatchRequest;
import com.insightnest.publishing.dto.VenueMatchResponse;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/v1/publishing")
public class PublishingController {

    private final VenueMatcherService venueMatcherService;
    private final SubmissionPlanService submissionPlanService;
    private final ResearcherAssistService researcherAssistService;

    public PublishingController(
            VenueMatcherService venueMatcherService,
            SubmissionPlanService submissionPlanService,
            ResearcherAssistService researcherAssistService
    ) {
        this.venueMatcherService = venueMatcherService;
        this.submissionPlanService = submissionPlanService;
        this.researcherAssistService = researcherAssistService;
    }

    @GetMapping("/venues")
    public List<AcademicVenueDto> listVenues(
            @RequestParam(name = "q", required = false) String q,
            @RequestParam(name = "venueType", required = false) VenueType venueType,
            @RequestParam(name = "field", required = false) String field,
            @RequestParam(name = "openAccessOnly", required = false) Boolean openAccessOnly
    ) {
        return venueMatcherService.listVenues(q, venueType, field, openAccessOnly);
    }

    @PostMapping("/match")
    public VenueMatchResponse matchVenues(@RequestBody VenueMatchRequest request) {
        return venueMatcherService.matchVenues(request);
    }

    @PostMapping("/plans")
    public ResponseEntity<SubmissionPlanDto> createPlan(@RequestBody CreateSubmissionPlanRequest request) {
        return ResponseEntity.status(HttpStatus.CREATED).body(submissionPlanService.createPlan(request));
    }

    @GetMapping("/plans/me")
    public List<SubmissionPlanDto> listMyPlans() {
        return submissionPlanService.listMyPlans();
    }

    @PatchMapping("/plans/{id}")
    public SubmissionPlanDto updatePlan(
            @PathVariable("id") Long id,
            @RequestBody UpdateSubmissionPlanRequest request
    ) {
        return submissionPlanService.updatePlan(id, request);
    }

    @DeleteMapping("/plans/{id}")
    public ResponseEntity<Void> deletePlan(@PathVariable("id") Long id) {
        submissionPlanService.deletePlan(id);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/assist")
    public ResearcherAssistResponse assist(@RequestBody ResearcherAssistRequest request) {
        return researcherAssistService.assist(request);
    }
}
