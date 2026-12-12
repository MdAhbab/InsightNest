package com.insightnest.scholarship;

import com.insightnest.common.events.ApplicationStatusChangedEvent;
import com.insightnest.common.events.AuditEvent;
import com.insightnest.exception.ApiException;
import com.insightnest.scholarship.dto.ScholarshipApplicationRequest;
import com.insightnest.scholarship.dto.ScholarshipRequest;
import com.insightnest.scholarship.dto.ScholarshipStatusRequest;
import com.insightnest.university.University;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Locale;

@Service
public class ScholarshipService {
    private final ScholarshipRepository scholarshipRepository;
    private final ScholarshipApplicationRepository scholarshipApplicationRepository;
    private final UserService userService;
    private final ApplicationEventPublisher eventPublisher;

    public ScholarshipService(ScholarshipRepository scholarshipRepository,
                              ScholarshipApplicationRepository scholarshipApplicationRepository,
                              UserService userService,
                              ApplicationEventPublisher eventPublisher) {
        this.scholarshipRepository = scholarshipRepository;
        this.scholarshipApplicationRepository = scholarshipApplicationRepository;
        this.userService = userService;
        this.eventPublisher = eventPublisher;
    }

    public Scholarship createScholarship(ScholarshipRequest request) {
        User actor = userService.getCurrentUser();
        Scholarship scholarship = new Scholarship();
        applyScholarship(scholarship, request, false);
        if (isScopedUniversityRep(actor)) {
            University represented = actor.getRepresentedUniversity();
            scholarship.setUniversityId(represented.getId());
            if (scholarship.getFunder() == null || scholarship.getFunder().isBlank()) {
                scholarship.setFunder(represented.getName());
            }
        }
        Scholarship saved = scholarshipRepository.save(scholarship);
        eventPublisher.publishEvent(new AuditEvent(actor, "SCHOLARSHIP_CREATED",
                "Scholarship", saved.getId(), saved.getTitle()));
        return saved;
    }

    public Scholarship updateScholarship(Long id, ScholarshipRequest request) {
        User actor = userService.getCurrentUser();
        Scholarship scholarship = scholarshipRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Scholarship not found"));
        enforceUniversityRepScope(actor, scholarship);
        applyScholarship(scholarship, request, true);
        if (isScopedUniversityRep(actor) && scholarship.getUniversityId() == null) {
            scholarship.setUniversityId(actor.getRepresentedUniversityId());
        }
        Scholarship saved = scholarshipRepository.save(scholarship);
        eventPublisher.publishEvent(new AuditEvent(actor, "SCHOLARSHIP_UPDATED",
                "Scholarship", saved.getId(), saved.getTitle()));
        return saved;
    }

    @Transactional
    public Scholarship setArchived(Long id, boolean archived) {
        User actor = userService.getCurrentUser();
        Scholarship scholarship = scholarshipRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Scholarship not found"));
        enforceUniversityRepScope(actor, scholarship);
        scholarship.setArchived(archived);
        Scholarship saved = scholarshipRepository.save(scholarship);
        eventPublisher.publishEvent(new AuditEvent(actor,
                archived ? "SCHOLARSHIP_ARCHIVED" : "SCHOLARSHIP_PUBLISHED",
                "Scholarship", saved.getId(), saved.getTitle()));
        return saved;
    }

    public ScholarshipApplication applyToScholarship(Long scholarshipId, ScholarshipApplicationRequest request) {
        User user = userService.getCurrentUser();
        if (!user.getRoles().contains(Role.LEARNER)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only learners can apply");
        }
        Scholarship scholarship = scholarshipRepository.findById(scholarshipId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Scholarship not found"));
        if (scholarship.getDeadline() != null && scholarship.getDeadline().isBefore(LocalDate.now())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Scholarship deadline has passed");
        }
        if (scholarshipApplicationRepository.existsByScholarshipAndLearner(scholarship, user)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Duplicate application not allowed");
        }
        ScholarshipApplication application = new ScholarshipApplication();
        application.setScholarship(scholarship);
        application.setLearner(user);
        application.setEducationSummary(request.getEducationSummary());
        application.setPersonalStatement(request.getPersonalStatement());
        application.setSupportingDocumentPath(request.getSupportingDocumentPath());
        application.setNotes(request.getNotes());
        return scholarshipApplicationRepository.save(application);
    }

    @Transactional
    public ScholarshipApplication updateMyApplication(Long id, ScholarshipApplicationRequest request) {
        User user = userService.getCurrentUser();
        ScholarshipApplication application = scholarshipApplicationRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Application not found"));
        if (!application.getLearner().getId().equals(user.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only update your own application");
        }
        if (application.getStatus() != ScholarshipApplicationStatus.PENDING
                && application.getStatus() != ScholarshipApplicationStatus.NEEDS_INFO) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Can only edit applications in PENDING or NEEDS_INFO status");
        }
        if (request.getEducationSummary() != null) {
            application.setEducationSummary(request.getEducationSummary());
        }
        if (request.getPersonalStatement() != null) {
            application.setPersonalStatement(request.getPersonalStatement());
        }
        if (request.getSupportingDocumentPath() != null) {
            application.setSupportingDocumentPath(request.getSupportingDocumentPath());
        }
        boolean resubmitted = application.getStatus() == ScholarshipApplicationStatus.NEEDS_INFO;
        if (resubmitted) {
            application.setStatus(ScholarshipApplicationStatus.PENDING);
        }
        ScholarshipApplication saved = scholarshipApplicationRepository.save(application);
        eventPublisher.publishEvent(new AuditEvent(user,
                resubmitted ? "SCHOLARSHIP_APPLICATION_RESUBMITTED" : "SCHOLARSHIP_APPLICATION_UPDATED",
                "ScholarshipApplication", saved.getId(), saved.getScholarship().getTitle()));
        return saved;
    }

    public List<ScholarshipApplication> getMyApplications() {
        User user = userService.getCurrentUser();
        return scholarshipApplicationRepository.findByLearner(user);
    }

    public Page<ScholarshipApplication> getAllApplications(Pageable pageable) {
        return getAllApplications(null, pageable);
    }

    public Page<ScholarshipApplication> getAllApplications(ScholarshipApplicationStatus status, Pageable pageable) {
        if (status == null) {
            return scholarshipApplicationRepository.findAll(pageable);
        }
        Specification<ScholarshipApplication> spec = (root, query, cb) -> cb.equal(root.get("status"), status);
        return scholarshipApplicationRepository.findAll(spec, pageable);
    }

    public ScholarshipApplication withdrawApplication(Long id) {
        User user = userService.getCurrentUser();
        ScholarshipApplication application = scholarshipApplicationRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Application not found"));
        if (!application.getLearner().getId().equals(user.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only withdraw your own application");
        }
        if (application.getStatus() != ScholarshipApplicationStatus.PENDING
                && application.getStatus() != ScholarshipApplicationStatus.NEEDS_INFO) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Can only withdraw applications in PENDING or NEEDS_INFO status");
        }
        application.setStatus(ScholarshipApplicationStatus.WITHDRAWN);
        ScholarshipApplication saved = scholarshipApplicationRepository.save(application);
        eventPublisher.publishEvent(new ApplicationStatusChangedEvent(saved.getLearner(),
                "Scholarship application", saved.getScholarship().getTitle(), saved.getStatus().name()));
        eventPublisher.publishEvent(new AuditEvent(user, "SCHOLARSHIP_APPLICATION_WITHDRAWN",
                "ScholarshipApplication", saved.getId(), saved.getScholarship().getTitle()));
        return saved;
    }

    public ScholarshipApplication updateStatus(Long id, ScholarshipStatusRequest request) {
        User actor = userService.getCurrentUser();
        ScholarshipApplication application = scholarshipApplicationRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Application not found"));
        enforceUniversityRepScope(actor, application.getScholarship());
        application.setStatus(request.getStatus());
        if (request.getNotes() != null) {
            application.setNotes(request.getNotes());
        }
        ScholarshipApplication saved = scholarshipApplicationRepository.save(application);
        eventPublisher.publishEvent(new ApplicationStatusChangedEvent(saved.getLearner(),
                "Scholarship application", saved.getScholarship().getTitle(), saved.getStatus().name()));
        eventPublisher.publishEvent(new AuditEvent(actor, "SCHOLARSHIP_APPLICATION_REVIEWED",
                "ScholarshipApplication", saved.getId(), saved.getStatus().name()));
        return saved;
    }

    private boolean isScopedUniversityRep(User actor) {
        return actor != null
                && actor.getRoles() != null
                && !actor.getRoles().contains(Role.ADMIN)
                && actor.getRoles().contains(Role.UNIVERSITY_REP)
                && actor.getRepresentedUniversityId() != null;
    }

    private void enforceUniversityRepScope(User actor, Scholarship scholarship) {
        if (!isScopedUniversityRep(actor) || scholarship == null) {
            return;
        }
        Long repUniversityId = actor.getRepresentedUniversityId();
        if (scholarship.getUniversityId() != null) {
            if (!repUniversityId.equals(scholarship.getUniversityId())) {
                throw new ApiException(HttpStatus.FORBIDDEN,
                        "University representatives can only manage scholarships for their bound institution");
            }
            return;
        }
        University represented = actor.getRepresentedUniversity();
        String uniName = represented != null ? represented.getName() : null;
        if (!matchesInstitutionName(scholarship, uniName)) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "University representatives can only manage scholarships for their bound institution");
        }
    }

    private static boolean matchesInstitutionName(Scholarship scholarship, String universityName) {
        if (universityName == null || universityName.isBlank()) {
            return false;
        }
        String normUni = universityName.trim().toLowerCase(Locale.ROOT);
        String funder = scholarship.getFunder() != null ? scholarship.getFunder().trim().toLowerCase(Locale.ROOT) : "";
        String title = scholarship.getTitle() != null ? scholarship.getTitle().trim().toLowerCase(Locale.ROOT) : "";
        return funder.contains(normUni) || title.contains(normUni);
    }

    private void applyScholarship(Scholarship scholarship, ScholarshipRequest request, boolean preserveImageIfNull) {
        scholarship.setTitle(request.getTitle());
        scholarship.setDescription(request.getDescription());
        scholarship.setEligibility(request.getEligibility());
        scholarship.setDeadline(request.getDeadline());
        scholarship.setFunder(request.getFunder());
        if (!preserveImageIfNull || request.getImageUrl() != null) {
            scholarship.setImageUrl(request.getImageUrl());
        }
        scholarship.setAmount(request.getAmount());
        scholarship.setCurrency(request.getCurrency());
        scholarship.setRegion(request.getRegion());
        scholarship.setLevel(request.getLevel());
        scholarship.setArchived(request.isArchived());
    }
}
