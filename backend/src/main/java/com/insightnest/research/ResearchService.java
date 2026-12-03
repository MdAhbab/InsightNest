package com.insightnest.research;

import com.insightnest.common.events.AuditEvent;
import com.insightnest.common.events.JoinRequestReviewedEvent;
import com.insightnest.common.events.JoinRequestSubmittedEvent;
import com.insightnest.exception.ApiException;
import com.insightnest.faculty.FacultyGateService;
import com.insightnest.faculty.dto.CandidateReadinessDto;
import com.insightnest.research.dto.ResearchJoinRequestDto;
import com.insightnest.research.dto.ResearchJoinRequestResponse;
import com.insightnest.research.dto.ResearchJoinStatusRequest;
import com.insightnest.research.dto.ResearchProjectRequest;
import com.insightnest.research.dto.ResearchProjectStatusRequest;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

@Service
public class ResearchService {
    private final ResearchProjectRepository projectRepository;
    private final ResearchJoinRequestRepository joinRequestRepository;
    private final UserService userService;
    private final ApplicationEventPublisher eventPublisher;
    private final FacultyGateService facultyGateService;

    public ResearchService(ResearchProjectRepository projectRepository,
                           ResearchJoinRequestRepository joinRequestRepository,
                           UserService userService,
                           ApplicationEventPublisher eventPublisher) {
        this(projectRepository, joinRequestRepository, userService, eventPublisher, null);
    }

    @Autowired
    public ResearchService(ResearchProjectRepository projectRepository,
                           ResearchJoinRequestRepository joinRequestRepository,
                           UserService userService,
                           ApplicationEventPublisher eventPublisher,
                           FacultyGateService facultyGateService) {
        this.projectRepository = projectRepository;
        this.joinRequestRepository = joinRequestRepository;
        this.userService = userService;
        this.eventPublisher = eventPublisher;
        this.facultyGateService = facultyGateService;
    }

    public ResearchProject createProject(ResearchProjectRequest request) {
        User user = userService.getCurrentUser();
        ResearchProject project = new ResearchProject();
        applyRequest(project, request, false);
        project.setCreatedBy(user);
        return projectRepository.save(project);
    }

    @Transactional
    public ResearchProject updateProject(Long id, ResearchProjectRequest request) {
        User user = userService.getCurrentUser();
        ResearchProject project = projectRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Project not found"));
        boolean isOwner = project.getCreatedBy() != null && project.getCreatedBy().getId().equals(user.getId());
        boolean isAdmin = user.getRoles() != null && user.getRoles().contains(Role.ADMIN);
        if (!isOwner && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not project owner");
        }
        applyRequest(project, request, true);
        ResearchProject saved = projectRepository.save(project);
        eventPublisher.publishEvent(new AuditEvent(user, "RESEARCH_PROJECT_UPDATED",
                "ResearchProject", saved.getId(), saved.getTitle()));
        return saved;
    }

    private void applyRequest(ResearchProject project, ResearchProjectRequest request, boolean preserveImageIfNull) {
        project.setTitle(request.getTitle());
        project.setDescription(request.getDescription());
        project.setRequiredSkills(request.getRequiredSkills());
        project.setTags(request.getTags());
        project.setLab(request.getLab());
        if (!preserveImageIfNull || request.getImageUrl() != null) {
            project.setImageUrl(request.getImageUrl());
        }
        project.setInstitution(request.getInstitution());
        project.setOpenings(request.getOpenings());
        project.setField(request.getField());
        project.setDeadline(request.getDeadline());
    }

    public ResearchProject updateStatus(Long id, ResearchProjectStatusRequest request) {
        User user = userService.getCurrentUser();
        ResearchProject project = projectRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Project not found"));
        boolean isOwner = project.getCreatedBy() != null && project.getCreatedBy().getId().equals(user.getId());
        boolean isAdmin = user.getRoles() != null && user.getRoles().contains(Role.ADMIN);
        if (!isOwner && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not project owner");
        }
        project.setStatus(request.getStatus());
        return projectRepository.save(project);
    }

    public ResearchJoinRequest requestToJoin(Long projectId, ResearchJoinRequestDto request) {
        User user = userService.getCurrentUser();
        ResearchProject project = projectRepository.findById(projectId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Project not found"));
        if (joinRequestRepository.existsByProjectAndRequester(project, user)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Join request already submitted");
        }
        ResearchJoinRequest joinRequest = new ResearchJoinRequest();
        joinRequest.setProject(project);
        joinRequest.setRequester(user);
        joinRequest.setMessage(request.getMessage());
        joinRequest.setSkills(request.getSkills());
        joinRequest.setInterviewSessionId(request.getInterviewSessionId());
        ResearchJoinRequest saved = joinRequestRepository.save(joinRequest);
        eventPublisher.publishEvent(new JoinRequestSubmittedEvent(project.getCreatedBy(),
                project.getTitle(), user.getFullName()));
        return saved;
    }

    public List<ResearchJoinRequest> getOwnedRequests() {
        User user = userService.getCurrentUser();
        return joinRequestRepository.findByProjectCreatedBy(user);
    }

    public ResearchJoinRequest updateJoinRequest(Long id, ResearchJoinStatusRequest request) {
        User user = userService.getCurrentUser();
        ResearchJoinRequest joinRequest = joinRequestRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Join request not found"));
        boolean isOwner = joinRequest.getProject().getCreatedBy() != null
                && joinRequest.getProject().getCreatedBy().getId().equals(user.getId());
        boolean isAdmin = user.getRoles() != null && user.getRoles().contains(Role.ADMIN);
        if (!isOwner && !isAdmin) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not project owner");
        }
        joinRequest.setStatus(request.getStatus());
        ResearchJoinRequest saved = joinRequestRepository.save(joinRequest);
        eventPublisher.publishEvent(new JoinRequestReviewedEvent(saved.getRequester(),
                saved.getProject().getTitle(), saved.getStatus().name()));
        return saved;
    }

    @Transactional(readOnly = true)
    public ResearchJoinRequestResponse toJoinResponse(ResearchJoinRequest req) {
        if (req == null) {
            return null;
        }
        CandidateReadinessDto readiness = null;
        if (facultyGateService != null
                && req.getProject() != null
                && req.getProject().getCreatedBy() != null
                && req.getProject().getCreatedBy().getRoles() != null
                && req.getProject().getCreatedBy().getRoles().contains(Role.FACULTY)
                && req.getRequester() != null) {
            readiness = facultyGateService.buildCandidateReadiness(
                    req.getRequester(),
                    req.getProject().getCreatedBy(),
                    req.getInterviewSessionId()
            );
        }
        return ResearchJoinRequestResponse.from(req, readiness);
    }
}
