package com.insightnest.research;

import com.insightnest.common.events.JoinRequestReviewedEvent;
import com.insightnest.common.events.JoinRequestSubmittedEvent;
import com.insightnest.exception.ApiException;
import com.insightnest.research.dto.ResearchJoinRequestDto;
import com.insightnest.research.dto.ResearchJoinStatusRequest;
import com.insightnest.research.dto.ResearchProjectRequest;
import com.insightnest.research.dto.ResearchProjectStatusRequest;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

import java.util.List;

@Service
public class ResearchService {
    private final ResearchProjectRepository projectRepository;
    private final ResearchJoinRequestRepository joinRequestRepository;
    private final UserService userService;
    private final ApplicationEventPublisher eventPublisher;

    public ResearchService(ResearchProjectRepository projectRepository,
                           ResearchJoinRequestRepository joinRequestRepository,
                           UserService userService,
                           ApplicationEventPublisher eventPublisher) {
        this.projectRepository = projectRepository;
        this.joinRequestRepository = joinRequestRepository;
        this.userService = userService;
        this.eventPublisher = eventPublisher;
    }

    public ResearchProject createProject(ResearchProjectRequest request) {
        User user = userService.getCurrentUser();
        ResearchProject project = new ResearchProject();
        applyRequest(project, request);
        project.setCreatedBy(user);
        return projectRepository.save(project);
    }

    private void applyRequest(ResearchProject project, ResearchProjectRequest request) {
        project.setTitle(request.getTitle());
        project.setDescription(request.getDescription());
        project.setRequiredSkills(request.getRequiredSkills());
        project.setTags(request.getTags());
        project.setLab(request.getLab());
        project.setImageUrl(request.getImageUrl());
        project.setInstitution(request.getInstitution());
        project.setOpenings(request.getOpenings());
        project.setField(request.getField());
        project.setDeadline(request.getDeadline());
    }

    public ResearchProject updateStatus(Long id, ResearchProjectStatusRequest request) {
        User user = userService.getCurrentUser();
        ResearchProject project = projectRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Project not found"));
        if (!project.getCreatedBy().getId().equals(user.getId())) {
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
        if (!joinRequest.getProject().getCreatedBy().getId().equals(user.getId())) {
            throw new ApiException(HttpStatus.FORBIDDEN, "Not project owner");
        }
        joinRequest.setStatus(request.getStatus());
        ResearchJoinRequest saved = joinRequestRepository.save(joinRequest);
        eventPublisher.publishEvent(new JoinRequestReviewedEvent(saved.getRequester(),
                saved.getProject().getTitle(), saved.getStatus().name()));
        return saved;
    }
}
