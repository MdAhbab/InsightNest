package com.insightnest.webinar;

import com.insightnest.common.Specs;
import com.insightnest.exception.ApiException;
import com.insightnest.webinar.dto.WebinarRegistrationResponse;
import com.insightnest.webinar.dto.WebinarRequest;
import com.insightnest.webinar.dto.WebinarResponse;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/v1/webinars")
public class WebinarController {
    private static final int MAX_PAGE_SIZE = 100;
    private static final int DEFAULT_PAGE_SIZE = 20;

    private final WebinarRepository webinarRepository;
    private final WebinarService webinarService;

    public WebinarController(WebinarRepository webinarRepository, WebinarService webinarService) {
        this.webinarRepository = webinarRepository;
        this.webinarService = webinarService;
    }

    @GetMapping
    public Page<WebinarResponse> list(
            @RequestParam(required = false) String q,
            @PageableDefault(size = 20, sort = "scheduledAt", direction = Sort.Direction.ASC) Pageable pageable) {
        Pageable safePageable = sanitizePageable(pageable);
        if (q == null || q.isBlank()) {
            return webinarRepository.findAll(safePageable).map(WebinarResponse::from);
        }
        return webinarRepository.findAll(
                Specs.containsAny(q, "title", "description", "speakerAffiliation"),
                safePageable
        ).map(WebinarResponse::from);
    }

    @GetMapping("/{id}")
    public WebinarResponse get(@PathVariable Long id) {
        if (id == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Webinar id is required");
        }
        return webinarRepository.findById(id)
                .map(WebinarResponse::from)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Webinar not found"));
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('FACULTY','ADMIN','UNIVERSITY_REP')")
    public WebinarResponse create(@Valid @RequestBody WebinarRequest request) {
        return WebinarResponse.from(webinarService.create(request));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasAnyRole('FACULTY','ADMIN','UNIVERSITY_REP')")
    public WebinarResponse update(@PathVariable Long id, @Valid @RequestBody WebinarRequest request) {
        return WebinarResponse.from(webinarService.update(id, request));
    }

    @PostMapping("/{id}/register")
    @PreAuthorize("hasRole('LEARNER')")
    public WebinarRegistrationResponse register(@PathVariable Long id) {
        return WebinarRegistrationResponse.from(webinarService.register(id));
    }

    @PostMapping("/{id}/cancel")
    @PreAuthorize("hasRole('LEARNER')")
    public WebinarRegistrationResponse cancel(@PathVariable Long id) {
        return WebinarRegistrationResponse.from(webinarService.cancel(id));
    }

    @GetMapping("/registrations/me")
    @PreAuthorize("hasRole('LEARNER')")
    public List<WebinarRegistrationResponse> myRegistrations() {
        return webinarService.getMyRegistrations().stream().map(WebinarRegistrationResponse::from).toList();
    }

    public Page<WebinarResponse> list(Pageable pageable) {
        return list(null, pageable);
    }

    private static Pageable sanitizePageable(Pageable pageable) {
        Sort defaultSort = Sort.by(Sort.Direction.ASC, "scheduledAt");
        if (pageable == null || pageable.isUnpaged()) {
            return PageRequest.of(0, DEFAULT_PAGE_SIZE, defaultSort);
        }
        int page = Math.max(0, pageable.getPageNumber());
        int rawSize = pageable.getPageSize();
        int size = rawSize <= 0 ? DEFAULT_PAGE_SIZE : Math.min(MAX_PAGE_SIZE, rawSize);
        Sort sort = pageable.getSort().isSorted() ? pageable.getSort() : defaultSort;
        return PageRequest.of(page, size, sort);
    }
}
