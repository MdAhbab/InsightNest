package com.insightnest.research;

import com.insightnest.exception.ApiException;
import com.insightnest.research.dto.ResearchJoinRequestDto;
import com.insightnest.research.dto.ResearchJoinRequestResponse;
import com.insightnest.research.dto.ResearchJoinStatusRequest;
import com.insightnest.research.dto.ResearchProjectRequest;
import com.insightnest.research.dto.ResearchProjectResponse;
import com.insightnest.research.dto.ResearchProjectStatusRequest;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/research")
public class ResearchController {
    private final ResearchProjectRepository projectRepository;
    private final ResearchService researchService;

    public ResearchController(ResearchProjectRepository projectRepository, ResearchService researchService) {
        this.projectRepository = projectRepository;
        this.researchService = researchService;
    }

    @GetMapping("/projects")
    public Page<ResearchProjectResponse> listProjects(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) ResearchProjectStatus status,
            @RequestParam(required = false) String field,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return projectRepository.findAll(ResearchSpecs.filter(q, status, field), pageable)
                .map(ResearchProjectResponse::from);
    }

    @GetMapping("/projects/{id}")
    public ResearchProjectResponse getProject(@PathVariable Long id) {
        return projectRepository.findById(id)
                .map(ResearchProjectResponse::from)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Project not found"));
    }

    @PostMapping("/projects")
    @PreAuthorize("hasAnyRole('LEARNER','FACULTY','ADMIN')")
    public ResearchProjectResponse createProject(@Valid @RequestBody ResearchProjectRequest request) {
        return ResearchProjectResponse.from(researchService.createProject(request));
    }

    @PutMapping("/projects/{id}")
    @PreAuthorize("hasAnyRole('LEARNER','FACULTY','ADMIN')")
    public ResearchProjectResponse updateProject(@PathVariable Long id,
                                                 @Valid @RequestBody ResearchProjectRequest request) {
        return ResearchProjectResponse.from(researchService.updateProject(id, request));
    }

    @PatchMapping("/projects/{id}/status")
    @PreAuthorize("hasAnyRole('LEARNER','FACULTY','ADMIN')")
    public ResearchProjectResponse updateProjectStatus(@PathVariable Long id,
                                                       @Valid @RequestBody ResearchProjectStatusRequest request) {
        return ResearchProjectResponse.from(researchService.updateStatus(id, request));
    }

    @PostMapping("/projects/{id}/join")
    @PreAuthorize("hasRole('LEARNER')")
    public ResearchJoinRequestResponse requestToJoin(@PathVariable Long id,
                                                     @Valid @RequestBody ResearchJoinRequestDto request) {
        return researchService.toJoinResponse(researchService.requestToJoin(id, request));
    }

    @GetMapping("/requests/owned")
    @PreAuthorize("hasAnyRole('LEARNER','FACULTY','ADMIN')")
    public List<ResearchJoinRequestResponse> getOwnedRequests() {
        return researchService.getOwnedRequests().stream().map(researchService::toJoinResponse).toList();
    }

    @PatchMapping("/requests/{id}")
    @PreAuthorize("hasAnyRole('LEARNER','FACULTY','ADMIN')")
    public ResearchJoinRequestResponse updateJoinRequest(@PathVariable Long id,
                                                         @Valid @RequestBody ResearchJoinStatusRequest request) {
        return researchService.toJoinResponse(researchService.updateJoinRequest(id, request));
    }
}
