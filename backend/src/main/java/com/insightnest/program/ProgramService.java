package com.insightnest.program;

import com.insightnest.common.events.ApplicationStatusChangedEvent;
import com.insightnest.common.events.AuditEvent;
import com.insightnest.exception.ApiException;
import com.insightnest.program.dto.ApplicationStatusRequest;
import com.insightnest.program.dto.ProgramApplicationRequest;
import com.insightnest.program.dto.ProgramRequest;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import jakarta.persistence.criteria.Predicate;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

@Service
public class ProgramService {
    private final ProgramRepository programRepository;
    private final ProgramApplicationRepository programApplicationRepository;
    private final UniversityRepository universityRepository;
    private final UserService userService;
    private final ApplicationEventPublisher eventPublisher;

    public ProgramService(ProgramRepository programRepository,
                          ProgramApplicationRepository programApplicationRepository,
                          UniversityRepository universityRepository,
                          UserService userService,
                          ApplicationEventPublisher eventPublisher) {
        this.programRepository = programRepository;
        this.programApplicationRepository = programApplicationRepository;
        this.universityRepository = universityRepository;
        this.userService = userService;
        this.eventPublisher = eventPublisher;
    }

    public Program createProgram(ProgramRequest request) {
        User actor = userService.getCurrentUser();
        University university = universityRepository.findById(request.getUniversityId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "University not found"));
        enforceUniversityRepScope(actor, university);
        Program program = new Program();
        applyProgram(program, request, university, false);
        Program saved = programRepository.save(program);
        eventPublisher.publishEvent(new AuditEvent(actor, "PROGRAM_CREATED",
                "Program", saved.getId(), saved.getName()));
        return saved;
    }

    public Program updateProgram(Long id, ProgramRequest request) {
        User actor = userService.getCurrentUser();
        Program program = programRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Program not found"));
        enforceUniversityRepScope(actor, program.getUniversity());
        University university = universityRepository.findById(request.getUniversityId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "University not found"));
        enforceUniversityRepScope(actor, university);
        applyProgram(program, request, university, true);
        Program saved = programRepository.save(program);
        eventPublisher.publishEvent(new AuditEvent(actor, "PROGRAM_UPDATED",
                "Program", saved.getId(), saved.getName()));
        return saved;
    }

    @Transactional
    public Program setArchived(Long id, boolean archived) {
        User actor = userService.getCurrentUser();
        Program program = programRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Program not found"));
        enforceUniversityRepScope(actor, program.getUniversity());
        program.setArchived(archived);
        Program saved = programRepository.save(program);
        eventPublisher.publishEvent(new AuditEvent(actor,
                archived ? "PROGRAM_ARCHIVED" : "PROGRAM_PUBLISHED",
                "Program", saved.getId(), saved.getName()));
        return saved;
    }

    public ProgramApplication applyToProgram(Long programId, ProgramApplicationRequest request) {
        User user = userService.getCurrentUser();
        if (!user.getRoles().contains(Role.LEARNER)) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Only learners can apply");
        }
        Program program = programRepository.findById(programId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Program not found"));
        if (program.getApplicationDeadline() != null && program.getApplicationDeadline().isBefore(LocalDate.now())) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Application deadline has passed");
        }
        if (programApplicationRepository.existsByProgramAndLearner(program, user)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Duplicate application not allowed");
        }

        ProgramApplication application = new ProgramApplication();
        application.setProgram(program);
        application.setLearner(user);
        application.setEducationSummary(request.getEducationSummary());
        application.setStatementOfPurpose(request.getStatementOfPurpose());
        application.setSupportingDocumentPath(request.getSupportingDocumentPath());
        application.setNotes(request.getNotes());
        return programApplicationRepository.save(application);
    }

    @Transactional
    public ProgramApplication updateMyApplication(Long id, ProgramApplicationRequest request) {
        User user = userService.getCurrentUser();
        ProgramApplication application = programApplicationRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Application not found"));
        if (!application.getLearner().getId().equals(user.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only update your own application");
        }
        if (application.getStatus() != ProgramApplicationStatus.PENDING
                && application.getStatus() != ProgramApplicationStatus.NEEDS_INFO) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Can only edit applications in PENDING or NEEDS_INFO status");
        }
        if (request.getEducationSummary() != null) {
            application.setEducationSummary(request.getEducationSummary());
        }
        if (request.getStatementOfPurpose() != null) {
            application.setStatementOfPurpose(request.getStatementOfPurpose());
        }
        if (request.getSupportingDocumentPath() != null) {
            application.setSupportingDocumentPath(request.getSupportingDocumentPath());
        }
        boolean resubmitted = application.getStatus() == ProgramApplicationStatus.NEEDS_INFO;
        if (resubmitted) {
            application.setStatus(ProgramApplicationStatus.PENDING);
        }
        ProgramApplication saved = programApplicationRepository.save(application);
        eventPublisher.publishEvent(new AuditEvent(user,
                resubmitted ? "PROGRAM_APPLICATION_RESUBMITTED" : "PROGRAM_APPLICATION_UPDATED",
                "ProgramApplication", saved.getId(), saved.getProgram().getName()));
        return saved;
    }

    public List<ProgramApplication> getMyApplications() {
        User user = userService.getCurrentUser();
        return programApplicationRepository.findByLearner(user);
    }

    public Page<ProgramApplication> getAllApplications(Pageable pageable) {
        return getAllApplications(null, null, pageable);
    }

    public Page<ProgramApplication> getAllApplications(Long universityId, ProgramApplicationStatus status, Pageable pageable) {
        Long effectiveUniversityId = universityId;
        User actor = userService.findCurrentUser().orElse(null);
        if (isScopedUniversityRep(actor)) {
            Long repUniversityId = actor.getRepresentedUniversityId();
            if (universityId != null && !repUniversityId.equals(universityId)) {
                throw new ApiException(HttpStatus.FORBIDDEN,
                        "University representatives can only view applications for their bound institution");
            }
            effectiveUniversityId = repUniversityId;
        }
        if (effectiveUniversityId == null && status == null) {
            return programApplicationRepository.findAll(pageable);
        }
        Long targetUniversityId = effectiveUniversityId;
        Specification<ProgramApplication> spec = (root, query, cb) -> {
            List<Predicate> predicates = new ArrayList<>();
            if (targetUniversityId != null) {
                predicates.add(cb.equal(root.get("program").get("university").get("id"), targetUniversityId));
            }
            if (status != null) {
                predicates.add(cb.equal(root.get("status"), status));
            }
            return cb.and(predicates.toArray(new Predicate[0]));
        };
        return programApplicationRepository.findAll(spec, pageable);
    }

    public ProgramApplication withdrawApplication(Long id) {
        User user = userService.getCurrentUser();
        ProgramApplication application = programApplicationRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Application not found"));
        if (!application.getLearner().getId().equals(user.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "You can only withdraw your own application");
        }
        if (application.getStatus() != ProgramApplicationStatus.PENDING
                && application.getStatus() != ProgramApplicationStatus.NEEDS_INFO) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY,
                    "Can only withdraw applications in PENDING or NEEDS_INFO status");
        }
        application.setStatus(ProgramApplicationStatus.WITHDRAWN);
        ProgramApplication saved = programApplicationRepository.save(application);
        eventPublisher.publishEvent(new ApplicationStatusChangedEvent(saved.getLearner(),
                "Program application", saved.getProgram().getName(), saved.getStatus().name()));
        eventPublisher.publishEvent(new AuditEvent(user, "PROGRAM_APPLICATION_WITHDRAWN",
                "ProgramApplication", saved.getId(), saved.getProgram().getName()));
        return saved;
    }

    public ProgramApplication updateApplicationStatus(Long id, ApplicationStatusRequest request) {
        User actor = userService.getCurrentUser();
        ProgramApplication application = programApplicationRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Application not found"));
        University programUniversity = application.getProgram() != null ? application.getProgram().getUniversity() : null;
        enforceUniversityRepScope(actor, programUniversity);
        application.setStatus(request.getStatus());
        if (request.getNotes() != null) {
            application.setNotes(request.getNotes());
        }
        ProgramApplication saved = programApplicationRepository.save(application);
        eventPublisher.publishEvent(new ApplicationStatusChangedEvent(saved.getLearner(),
                "Program application", saved.getProgram().getName(), saved.getStatus().name()));
        eventPublisher.publishEvent(new AuditEvent(actor, "PROGRAM_APPLICATION_REVIEWED",
                "ProgramApplication", saved.getId(), saved.getStatus().name()));
        return saved;
    }

    private boolean isScopedUniversityRep(User actor) {
        return actor != null
                && actor.getRoles() != null
                && !actor.getRoles().contains(Role.ADMIN)
                && actor.getRoles().contains(Role.UNIVERSITY_REP)
                && actor.getRepresentedUniversityId() != null;
    }

    private void enforceUniversityRepScope(User actor, University targetUniversity) {
        if (!isScopedUniversityRep(actor)) {
            return;
        }
        Long repUniversityId = actor.getRepresentedUniversityId();
        Long targetId = targetUniversity != null ? targetUniversity.getId() : null;
        if (!repUniversityId.equals(targetId)) {
            throw new ApiException(HttpStatus.FORBIDDEN,
                    "University representatives can only manage programs for their bound institution");
        }
    }

    private void applyProgram(Program program, ProgramRequest request, University university, boolean preserveImageIfNull) {
        program.setName(request.getName());
        program.setType(request.getType());
        program.setDepartment(request.getDepartment());
        program.setDuration(request.getDuration());
        program.setDescription(request.getDescription());
        program.setApplicationDeadline(request.getApplicationDeadline());
        program.setTuition(request.getTuition());
        if (!preserveImageIfNull || request.getImageUrl() != null) {
            program.setImageUrl(request.getImageUrl());
        }
        program.setUniversity(university);
        program.setArchived(request.isArchived());
    }
}
