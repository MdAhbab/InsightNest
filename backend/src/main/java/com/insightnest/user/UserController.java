package com.insightnest.user;

import com.insightnest.community.BlogPostRepository;
import com.insightnest.community.UserFollowRepository;
import com.insightnest.community.dto.BlogPostResponse;
import com.insightnest.exception.ApiException;
import com.insightnest.forum.ForumThreadRepository;
import com.insightnest.forum.dto.ThreadResponse;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.profile.ProfileService;
import com.insightnest.profile.UserProfile;
import com.insightnest.profile.dto.FacultyProfileResponse;
import com.insightnest.profile.dto.LearnerProfileResponse;
import com.insightnest.profile.dto.ScholarlyProfileDto;
import com.insightnest.profile.dto.UserPreferencesDto;
import com.insightnest.program.ProgramApplicationRepository;
import com.insightnest.program.dto.ProgramApplicationResponse;
import com.insightnest.saved.SavedItemService;
import com.insightnest.saved.dto.SavedItemResponse;
import com.insightnest.scholarship.ScholarshipApplicationRepository;
import com.insightnest.scholarship.dto.ScholarshipApplicationResponse;
import com.insightnest.user.dto.AccountDossierExportDto;
import com.insightnest.user.dto.AccountSettingsDto;
import com.insightnest.user.dto.DeactivateAccountRequest;
import com.insightnest.user.dto.PasswordChangeRequest;
import com.insightnest.user.dto.PublicUserResponse;
import com.insightnest.user.dto.UpdateAccountSettingsRequest;
import com.insightnest.user.dto.UpdateInstitutionRequest;
import com.insightnest.user.dto.UpdateUserRolesRequest;
import com.insightnest.user.dto.UserResponse;
import com.insightnest.user.dto.UserStatusRequest;
import com.insightnest.user.dto.UserSummary;
import jakarta.validation.Valid;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.Optional;

@RestController
@RequestMapping("/api/v1/users")
public class UserController {
    private final UserService userService;
    private final UserRepository userRepository;
    private final ProfileService profileService;
    private final LearnerProfileRepository learnerProfileRepository;
    private final FacultyProfileRepository facultyProfileRepository;
    private final UserFollowRepository userFollowRepository;
    private final SavedItemService savedItemService;
    private final ProgramApplicationRepository programApplicationRepository;
    private final ScholarshipApplicationRepository scholarshipApplicationRepository;
    private final BlogPostRepository blogPostRepository;
    private final ForumThreadRepository forumThreadRepository;

    public UserController(UserService userService,
                          UserRepository userRepository,
                          ProfileService profileService,
                          LearnerProfileRepository learnerProfileRepository,
                          FacultyProfileRepository facultyProfileRepository,
                          UserFollowRepository userFollowRepository,
                          SavedItemService savedItemService,
                          ProgramApplicationRepository programApplicationRepository,
                          ScholarshipApplicationRepository scholarshipApplicationRepository,
                          BlogPostRepository blogPostRepository,
                          ForumThreadRepository forumThreadRepository) {
        this.userService = userService;
        this.userRepository = userRepository;
        this.profileService = profileService;
        this.learnerProfileRepository = learnerProfileRepository;
        this.facultyProfileRepository = facultyProfileRepository;
        this.userFollowRepository = userFollowRepository;
        this.savedItemService = savedItemService;
        this.programApplicationRepository = programApplicationRepository;
        this.scholarshipApplicationRepository = scholarshipApplicationRepository;
        this.blogPostRepository = blogPostRepository;
        this.forumThreadRepository = forumThreadRepository;
    }

    @GetMapping("/me")
    public UserResponse getMe() {
        User current = userService.getCurrentUser();
        User fresh = userRepository.findById(current.getId()).orElse(current);
        return UserResponse.from(fresh);
    }

    @GetMapping("/me/settings")
    @Transactional(readOnly = true)
    public AccountSettingsDto getSettings() {
        User current = userService.getCurrentUser();
        User fresh = userRepository.findById(current.getId()).orElse(current);
        return buildAccountSettings(fresh);
    }

    @PutMapping("/me/settings")
    @Transactional
    public AccountSettingsDto updateSettings(@RequestBody UpdateAccountSettingsRequest request) {
        User current = userService.getCurrentUser();
        User managed = userRepository.findById(current.getId())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));

        if (request != null) {
            if (request.getFullName() != null && !request.getFullName().isBlank()) {
                managed = userService.updateFullName(managed, request.getFullName());
            }
            if (request.getScholarlyProfile() != null) {
                profileService.updateScholarlyProfile(managed, request.getScholarlyProfile());
            }
            if (request.getLearnerProfile() != null && managed.getRoles().contains(Role.LEARNER)) {
                profileService.updateLearner(managed, request.getLearnerProfile());
            }
            if (request.getFacultyProfile() != null && managed.getRoles().contains(Role.FACULTY)) {
                profileService.updateFaculty(managed, request.getFacultyProfile());
            }
            if (request.getPreferences() != null) {
                profileService.updatePreferences(managed, request.getPreferences());
            }
        }
        return buildAccountSettings(managed);
    }

    @GetMapping("/me/export")
    @Transactional(readOnly = true)
    public AccountDossierExportDto exportMyDossier() {
        User current = userService.getCurrentUser();
        User fresh = userRepository.findById(current.getId()).orElse(current);
        UserProfile up = profileService.findUserProfile(fresh).orElse(null);
        LearnerProfile lp = learnerProfileRepository.findByUser(fresh).orElse(null);
        FacultyProfile fp = facultyProfileRepository.findByUser(fresh).orElse(null);
        UserPreferencesDto prefs = profileService.parsePreferences(up);

        List<SavedItemResponse> savedItems = savedItemService.listEnrichedForUser(fresh);
        List<ProgramApplicationResponse> programApps = programApplicationRepository.findByLearner(fresh).stream()
                .map(ProgramApplicationResponse::from)
                .toList();
        List<ScholarshipApplicationResponse> scholarshipApps = scholarshipApplicationRepository.findByLearner(fresh).stream()
                .map(ScholarshipApplicationResponse::from)
                .toList();

        long authorFollowers = fresh.getId() != null ? userFollowRepository.countByTargetId(fresh.getId()) : 0L;
        List<BlogPostResponse> blogPosts = blogPostRepository.findByAuthorIdOrderByCreatedAtDesc(fresh.getId()).stream()
                .map(post -> new BlogPostResponse(
                        post.getId(),
                        post.getTitle(),
                        post.getSummary(),
                        post.getBodyMarkdown(),
                        post.getCategory(),
                        post.getTags() == null || post.getTags().isBlank() ? List.of()
                                : Arrays.stream(post.getTags().split(",")).map(String::trim).filter(s -> !s.isEmpty()).toList(),
                        post.getReadMinutes(),
                        UserSummary.from(post.getAuthor()),
                        authorFollowers,
                        post.getInstitution(),
                        post.getLinkedProjectId(),
                        null,
                        post.getLinkedCampaignId(),
                        null,
                        post.getLikesCount(),
                        post.getCommentsCount(),
                        false,
                        false,
                        post.getCreatedAt(),
                        post.getUpdatedAt()
                ))
                .toList();

        List<ThreadResponse> forumThreads = forumThreadRepository.findByAuthorOrderByCreatedAtDesc(fresh).stream()
                .map(ThreadResponse::from)
                .toList();

        return new AccountDossierExportDto(
                Instant.now(),
                UserResponse.from(fresh),
                ScholarlyProfileDto.from(up),
                LearnerProfileResponse.from(lp),
                FacultyProfileResponse.from(fp),
                prefs,
                savedItems,
                programApps,
                scholarshipApps,
                blogPosts,
                forumThreads
        );
    }

    @PostMapping("/me/sessions/revoke-all")
    public Map<String, Integer> revokeAllSessions() {
        User current = userService.getCurrentUser();
        int revoked = userService.revokeAllSessions(current);
        return Map.of("revokedCount", revoked);
    }

    @PostMapping("/me/deactivate")
    public Map<String, String> deactivateAccount(@Valid @RequestBody DeactivateAccountRequest request) {
        User current = userService.getCurrentUser();
        userService.deactivateAccount(current, request.getCurrentPassword());
        return Map.of("status", "DEACTIVATED");
    }

    @PatchMapping("/me/institution")
    @PreAuthorize("hasAnyRole('UNIVERSITY_REP','ADMIN')")
    public UserResponse updateMyInstitution(@RequestBody UpdateInstitutionRequest request) {
        Long uniId = request != null ? request.getUniversityId() : null;
        return UserResponse.from(userService.updateMyInstitution(uniId));
    }

    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public Page<UserResponse> getAll(
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String role,
            @PageableDefault(size = 20, sort = "createdAt", direction = Sort.Direction.DESC) Pageable pageable) {
        return userService.getUsers(q, role, pageable).map(UserResponse::from);
    }

    @PatchMapping("/{id}/status")
    @PreAuthorize("hasRole('ADMIN')")
    public UserResponse updateStatus(@PathVariable Long id, @Valid @RequestBody UserStatusRequest request) {
        return UserResponse.from(userService.updateSuspended(id, request.getSuspended()));
    }

    @PatchMapping("/{id}/roles")
    @PreAuthorize("hasRole('ADMIN')")
    public UserResponse updateRoles(@PathVariable Long id, @Valid @RequestBody UpdateUserRolesRequest request) {
        return UserResponse.from(userService.updateRoles(id, request));
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasRole('ADMIN')")
    public void deleteUser(@PathVariable Long id) {
        userService.deleteUser(id);
    }

    @PostMapping("/me/password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void changePassword(@Valid @RequestBody PasswordChangeRequest request) {
        userService.changePassword(request.getCurrentPassword(), request.getNewPassword());
    }

    @GetMapping("/{id}/public")
    @Transactional(readOnly = true)
    public PublicUserResponse getPublicProfile(@PathVariable Long id) {
        User user = userRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "User not found"));
        if (!user.isEnabled() || user.isSuspended()) {
            throw new ApiException(HttpStatus.NOT_FOUND, "User not found");
        }
        UserProfile up = profileService.findUserProfile(user).orElse(null);
        UserPreferencesDto prefs = profileService.parsePreferences(up);
        Optional<User> viewer = userService.findCurrentUser();
        if ("MEMBERS_ONLY".equalsIgnoreCase(prefs.profileVisibility()) && viewer.isEmpty()) {
            throw new ApiException(HttpStatus.FORBIDDEN, "This scholar profile is visible to signed-in members only");
        }

        LearnerProfile learnerProfile = learnerProfileRepository.findByUser(user).orElse(null);
        FacultyProfile facultyProfile = facultyProfileRepository.findByUser(user).orElse(null);
        long followerCount = userFollowRepository.countByTargetId(id);
        long followingCount = userFollowRepository.countByFollowerId(id);
        boolean followedByMe = viewer.isPresent() && viewer.get().getId() != null
                && userFollowRepository.existsByFollowerIdAndTargetId(viewer.get().getId(), id);

        return PublicUserResponse.from(
                user,
                learnerProfile,
                facultyProfile,
                ScholarlyProfileDto.from(up),
                followerCount,
                followingCount,
                followedByMe
        );
    }

    private AccountSettingsDto buildAccountSettings(User user) {
        UserProfile up = profileService.findUserProfile(user).orElse(null);
        LearnerProfile lp = learnerProfileRepository.findByUser(user).orElse(null);
        FacultyProfile fp = facultyProfileRepository.findByUser(user).orElse(null);
        UserPreferencesDto prefs = profileService.parsePreferences(up);
        long activeSessions = userService.countActiveSessions(user);

        return new AccountSettingsDto(
                UserResponse.from(user),
                ScholarlyProfileDto.from(up),
                LearnerProfileResponse.from(lp),
                FacultyProfileResponse.from(fp),
                prefs,
                activeSessions
        );
    }
}
