package com.insightnest.program;

import com.insightnest.common.ArchiveRequest;
import com.insightnest.exception.ApiException;
import com.insightnest.program.dto.ApplicationStatusRequest;
import com.insightnest.program.dto.ProgramApplicationRequest;
import com.insightnest.program.dto.ProgramApplicationResponse;
import com.insightnest.program.dto.ProgramFacetsResponse;
import com.insightnest.program.dto.ProgramRequest;
import com.insightnest.program.dto.ProgramResponse;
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
@RequestMapping("/api/v1/programs")
public class ProgramController {
    private final ProgramRepository programRepository;
    private final ProgramService programService;

    public ProgramController(ProgramRepository programRepository, ProgramService programService) {
        this.programRepository = programRepository;
        this.programService = programService;
    }

    @GetMapping
    public Page<ProgramResponse> list(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String department,
            @RequestParam(required = false) String country,
            @RequestParam(required = false) Boolean openOnly,
            @RequestParam(required = false) Boolean includeArchived,
            @RequestParam(required = false) Long universityId,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return programRepository.findAll(
                        ProgramSpecs.filter(q, type, department, universityId, country, openOnly, includeArchived),
                        pageable)
                .map(ProgramResponse::from);
    }

    @GetMapping("/facets")
    public ProgramFacetsResponse facets() {
        return new ProgramFacetsResponse(
                programRepository.findDistinctTypes(),
                programRepository.findDistinctDepartments(),
                programRepository.findDistinctCountries()
        );
    }

    @GetMapping("/{id}")
    public ProgramResponse get(@PathVariable Long id) {
        return programRepository.findById(id)
                .map(ProgramResponse::from)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Program not found"));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('ADMIN','UNIVERSITY_REP')")
    public ProgramResponse create(@Valid @RequestBody ProgramRequest request) {
        return ProgramResponse.from(programService.createProgram(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','UNIVERSITY_REP')")
    public ProgramResponse update(@PathVariable Long id, @Valid @RequestBody ProgramRequest request) {
        return ProgramResponse.from(programService.updateProgram(id, request));
    }

    @PatchMapping("/{id}/archive")
    @PreAuthorize("hasAnyRole('ADMIN','UNIVERSITY_REP')")
    public ProgramResponse setArchived(@PathVariable Long id, @RequestBody ArchiveRequest request) {
        boolean archived = request != null && request.isArchived();
        return ProgramResponse.from(programService.setArchived(id, archived));
    }

    @PostMapping("/{id}/apply")
    @PreAuthorize("hasRole('LEARNER')")
    public ProgramApplicationResponse apply(@PathVariable Long id,
                                            @Valid @RequestBody ProgramApplicationRequest request) {
        return ProgramApplicationResponse.from(programService.applyToProgram(id, request));
    }

    @GetMapping("/applications/me")
    @PreAuthorize("hasRole('LEARNER')")
    public List<ProgramApplicationResponse> myApplications() {
        return programService.getMyApplications().stream().map(ProgramApplicationResponse::from).toList();
    }

    @PutMapping("/applications/{id}")
    @PreAuthorize("hasRole('LEARNER')")
    public ProgramApplicationResponse updateMyApplication(@PathVariable Long id,
                                                          @RequestBody ProgramApplicationRequest request) {
        return ProgramApplicationResponse.from(programService.updateMyApplication(id, request));
    }

    @PostMapping("/applications/{id}/withdraw")
    @PreAuthorize("hasRole('LEARNER')")
    public ProgramApplicationResponse withdraw(@PathVariable Long id) {
        return ProgramApplicationResponse.from(programService.withdrawApplication(id));
    }

    @GetMapping("/applications")
    @PreAuthorize("hasAnyRole('ADMIN','UNIVERSITY_REP')")
    public Page<ProgramApplicationResponse> allApplications(
            @RequestParam(required = false) Long universityId,
            @RequestParam(required = false) ProgramApplicationStatus status,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return programService.getAllApplications(universityId, status, pageable).map(ProgramApplicationResponse::from);
    }

    @PatchMapping("/applications/{id}")
    @PreAuthorize("hasAnyRole('ADMIN','UNIVERSITY_REP')")
    public ProgramApplicationResponse updateStatus(@PathVariable Long id,
                                                   @Valid @RequestBody ApplicationStatusRequest request) {
        return ProgramApplicationResponse.from(programService.updateApplicationStatus(id, request));
    }
}
