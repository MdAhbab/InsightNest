package com.insightnest.scholarship;

import com.insightnest.common.ArchiveRequest;
import com.insightnest.exception.ApiException;
import com.insightnest.scholarship.dto.ScholarshipApplicationRequest;
import com.insightnest.scholarship.dto.ScholarshipApplicationResponse;
import com.insightnest.scholarship.dto.ScholarshipFacetsResponse;
import com.insightnest.scholarship.dto.ScholarshipRequest;
import com.insightnest.scholarship.dto.ScholarshipResponse;
import com.insightnest.scholarship.dto.ScholarshipStatusRequest;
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
@RequestMapping("/api/v1/scholarships")
public class ScholarshipController {
    private final ScholarshipRepository scholarshipRepository;
    private final ScholarshipService scholarshipService;

    public ScholarshipController(ScholarshipRepository scholarshipRepository, ScholarshipService scholarshipService) {
        this.scholarshipRepository = scholarshipRepository;
        this.scholarshipService = scholarshipService;
    }

    @GetMapping
    public Page<ScholarshipResponse> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String region,
            @RequestParam(required = false) String level,
            @RequestParam(required = false) Boolean openOnly,
            @RequestParam(required = false) Boolean includeArchived,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return scholarshipRepository.findAll(
                        ScholarshipSpecs.filter(q, region, level, openOnly, includeArchived),
                        pageable)
                .map(ScholarshipResponse::from);
    }

    @GetMapping("/facets")
    public ScholarshipFacetsResponse facets() {
        return new ScholarshipFacetsResponse(
                scholarshipRepository.findDistinctRegions(),
                scholarshipRepository.findDistinctLevels(),
                scholarshipRepository.findDistinctCurrencies()
        );
    }

    @GetMapping("/{id}")
    public ScholarshipResponse get(@PathVariable Long id) {
        return scholarshipRepository.findById(id)
                .map(ScholarshipResponse::from)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Scholarship not found"));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','UNIVERSITY_REP')")
    public ScholarshipResponse create(@Valid @RequestBody ScholarshipRequest request) {
        return ScholarshipResponse.from(scholarshipService.createScholarship(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','UNIVERSITY_REP')")
    public ScholarshipResponse update(@PathVariable Long id, @Valid @RequestBody ScholarshipRequest request) {
        return ScholarshipResponse.from(scholarshipService.updateScholarship(id, request));
    }

    @PatchMapping("/{id}/archive")
    @PreAuthorize("hasAnyRole('ADMIN','UNIVERSITY_REP')")
    public ScholarshipResponse setArchived(@PathVariable Long id, @RequestBody ArchiveRequest request) {
        boolean archived = request != null && request.isArchived();
        return ScholarshipResponse.from(scholarshipService.setArchived(id, archived));
    }

    @PostMapping("/{id}/apply")
    @PreAuthorize("hasRole('LEARNER')")
    public ScholarshipApplicationResponse apply(@PathVariable Long id,
                                                @Valid @RequestBody ScholarshipApplicationRequest request) {
        return ScholarshipApplicationResponse.from(scholarshipService.applyToScholarship(id, request));
    }

    @GetMapping("/applications/me")
    @PreAuthorize("hasRole('LEARNER')")
    public List<ScholarshipApplicationResponse> myApplications() {
        return scholarshipService.getMyApplications().stream().map(ScholarshipApplicationResponse::from).toList();
    }

    @PutMapping("/applications/{id}")
    @PreAuthorize("hasRole('LEARNER')")
    public ScholarshipApplicationResponse updateMyApplication(@PathVariable Long id,
                                                              @RequestBody ScholarshipApplicationRequest request) {
        return ScholarshipApplicationResponse.from(scholarshipService.updateMyApplication(id, request));
    }

    @PostMapping("/applications/{id}/withdraw")
    @PreAuthorize("hasRole('LEARNER')")
    public ScholarshipApplicationResponse withdraw(@PathVariable Long id) {
        return ScholarshipApplicationResponse.from(scholarshipService.withdrawApplication(id));
    }

    @GetMapping("/applications")
    @PreAuthorize("hasAnyRole('ADMIN','UNIVERSITY_REP')")
    public Page<ScholarshipApplicationResponse> allApplications(
            @RequestParam(required = false) ScholarshipApplicationStatus status,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return scholarshipService.getAllApplications(status, pageable).map(ScholarshipApplicationResponse::from);
    }

    @PatchMapping("/applications/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','UNIVERSITY_REP')")
    public ScholarshipApplicationResponse updateStatus(@PathVariable Long id,
                                                       @Valid @RequestBody ScholarshipStatusRequest request) {
        return ScholarshipApplicationResponse.from(scholarshipService.updateStatus(id, request));
    }
}
