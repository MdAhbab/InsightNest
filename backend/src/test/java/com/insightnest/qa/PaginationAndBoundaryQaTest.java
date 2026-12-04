package com.insightnest.qa;

import com.insightnest.common.ArchiveRequest;
import com.insightnest.common.Specs;
import com.insightnest.common.events.AuditEvent;
import com.insightnest.community.BlogController;
import com.insightnest.community.BlogCommentRepository;
import com.insightnest.community.BlogLikeRepository;
import com.insightnest.community.BlogPost;
import com.insightnest.community.BlogPostRepository;
import com.insightnest.community.CommunityService;
import com.insightnest.community.UserFollow;
import com.insightnest.community.UserFollowRepository;
import com.insightnest.community.dto.BlogCommentResponse;
import com.insightnest.community.dto.BlogPostRequest;
import com.insightnest.community.dto.BlogPostResponse;
import com.insightnest.contact.ContactController;
import com.insightnest.contact.ContactRepository;
import com.insightnest.contact.ContactRequest;
import com.insightnest.contact.dto.ContactResponse;
import com.insightnest.exception.ApiException;
import com.insightnest.exception.GlobalExceptionHandler;
import com.insightnest.faq.FaqController;
import com.insightnest.faq.FaqRepository;
import com.insightnest.faq.dto.FaqResponse;
import com.insightnest.forum.ForumCommentRepository;
import com.insightnest.forum.ForumController;
import com.insightnest.forum.ForumQaService;
import com.insightnest.forum.ForumThread;
import com.insightnest.forum.ForumThreadRepository;
import com.insightnest.forum.ForumThreadUpvoteRepository;
import com.insightnest.forum.dto.CommentResponse;
import com.insightnest.forum.dto.ThreadRequest;
import com.insightnest.forum.dto.ThreadResponse;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.notification.NotificationService;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.program.Program;
import com.insightnest.program.ProgramApplicationRepository;
import com.insightnest.program.ProgramController;
import com.insightnest.program.ProgramRepository;
import com.insightnest.program.ProgramService;
import com.insightnest.program.dto.ProgramResponse;
import com.insightnest.publishing.AcademicVenueRepository;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.resource.LibraryResourceRepository;
import com.insightnest.saved.SavedItem;
import com.insightnest.saved.SavedItemRepository;
import com.insightnest.saved.SavedItemService;
import com.insightnest.saved.SavedItemType;
import com.insightnest.saved.dto.SavedItemRequest;
import com.insightnest.saved.dto.SavedItemResponse;
import com.insightnest.scholarship.Scholarship;
import com.insightnest.scholarship.ScholarshipApplicationRepository;
import com.insightnest.scholarship.ScholarshipController;
import com.insightnest.scholarship.ScholarshipRepository;
import com.insightnest.scholarship.ScholarshipService;
import com.insightnest.scholarship.dto.ScholarshipResponse;
import com.insightnest.university.University;
import com.insightnest.university.UniversityController;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import com.insightnest.user.dto.UserSummary;
import com.insightnest.webinar.Webinar;
import com.insightnest.webinar.WebinarController;
import com.insightnest.webinar.WebinarRegistration;
import com.insightnest.webinar.WebinarRegistrationRepository;
import com.insightnest.webinar.WebinarRegistrationStatus;
import com.insightnest.webinar.WebinarRepository;
import com.insightnest.webinar.WebinarService;
import com.insightnest.webinar.dto.WebinarRegistrationResponse;
import com.insightnest.webinar.dto.WebinarRequest;
import com.insightnest.webinar.dto.WebinarResponse;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.web.PageableHandlerMethodArgumentResolver;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Boundary, pagination, null-safety, validation, archive-flag, and idempotency QA suite.
 */
@ExtendWith(MockitoExtension.class)
class PaginationAndBoundaryQaTest {

    @Mock private ForumThreadRepository forumThreadRepository;
    @Mock private ForumCommentRepository forumCommentRepository;
    @Mock private ForumThreadUpvoteRepository forumUpvoteRepository;
    @Mock private BlogPostRepository blogPostRepository;
    @Mock private BlogCommentRepository blogCommentRepository;
    @Mock private BlogLikeRepository blogLikeRepository;
    @Mock private UserFollowRepository userFollowRepository;
    @Mock private WebinarRepository webinarRepository;
    @Mock private WebinarRegistrationRepository webinarRegistrationRepository;
    @Mock private SavedItemRepository savedItemRepository;
    @Mock private ContactRepository contactRepository;
    @Mock private FaqRepository faqRepository;
    @Mock private UniversityRepository universityRepository;
    @Mock private ProgramRepository programRepository;
    @Mock private ProgramApplicationRepository programApplicationRepository;
    @Mock private ScholarshipRepository scholarshipRepository;
    @Mock private ScholarshipApplicationRepository scholarshipApplicationRepository;
    @Mock private ResearchProjectRepository researchProjectRepository;
    @Mock private LibraryResourceRepository libraryResourceRepository;
    @Mock private FundingCampaignRepository fundingCampaignRepository;
    @Mock private AcademicVenueRepository academicVenueRepository;
    @Mock private FacultyProfileRepository facultyProfileRepository;
    @Mock private LearnerProfileRepository learnerProfileRepository;
    @Mock private UserRepository userRepository;
    @Mock private UserService userService;
    @Mock private NotificationService notificationService;
    @Mock private ApplicationEventPublisher eventPublisher;

    private ForumQaService forumService;
    private CommunityService communityService;
    private WebinarService webinarService;
    private SavedItemService savedItemService;

    @BeforeEach
    void setUp() {
        forumService = new ForumQaService(
                forumThreadRepository, forumCommentRepository, forumUpvoteRepository, userService, notificationService
        );
        communityService = new CommunityService(
                blogPostRepository, blogCommentRepository, blogLikeRepository, userFollowRepository,
                userRepository, facultyProfileRepository, learnerProfileRepository,
                researchProjectRepository, fundingCampaignRepository, userService,
                notificationService, eventPublisher
        );
        webinarService = new WebinarService(webinarRepository, webinarRegistrationRepository, userService);
        savedItemService = new SavedItemService(
                savedItemRepository, userService, universityRepository, programRepository,
                scholarshipRepository, researchProjectRepository, webinarRepository,
                libraryResourceRepository, blogPostRepository, fundingCampaignRepository,
                academicVenueRepository
        );
    }

    private User makeUser(Long id, String name, Role role) {
        User u = new User();
        ReflectionTestUtils.setField(u, "id", id);
        u.setFullName(name);
        u.setEmail(name.toLowerCase().replace(" ", ".") + "@insightnest.com");
        u.setRoles(Set.of(role));
        return u;
    }

    /** Custom Pageable test stub allowing negative page numbers or 0/oversized page sizes. */
    private static Pageable rawPageable(int page, int size) {
        return new Pageable() {
            @Override public int getPageNumber() { return page; }
            @Override public int getPageSize() { return size; }
            @Override public long getOffset() { return (long) Math.max(0, page) * Math.max(1, size); }
            @Override public Sort getSort() { return Sort.unsorted(); }
            @Override public Pageable next() { return this; }
            @Override public Pageable previousOrFirst() { return this; }
            @Override public Pageable first() { return this; }
            @Override public Pageable withPage(int pageNumber) { return this; }
            @Override public boolean hasPrevious() { return page > 0; }
        };
    }

    @Test
    void extremePaginationBounds_clampNegativePagesZeroSizesOversizedRequestsAndUnpagedInputs() throws Exception {
        lenient().when(userService.findCurrentUser()).thenReturn(Optional.empty());
        when(forumThreadRepository.findAll(any(Pageable.class))).thenAnswer(inv -> {
            Pageable p = inv.getArgument(0);
            return new PageImpl<>(List.of(), p, 0);
        });

        // 1. Direct service calls with page < 0, size = 0, size > 100, unpaged, and null Pageable
        ArgumentCaptor<Pageable> forumCaptor = ArgumentCaptor.forClass(Pageable.class);

        forumService.listThreads(null, null, null, null, null, rawPageable(-7, 5000));
        forumService.listThreads("   ", "ALL", "   ", "", "upvotes", rawPageable(-1, 0));
        forumService.listThreads(null, null, null, null, "oldest", Pageable.unpaged());
        forumService.listThreads(null, null, null, null, null, null);

        verify(forumThreadRepository, times(4)).findAll(forumCaptor.capture());
        List<Pageable> captured = forumCaptor.getAllValues();
        assertEquals(0, captured.get(0).getPageNumber());
        assertEquals(100, captured.get(0).getPageSize(), "size > 100 must clamp to 100");
        assertEquals(0, captured.get(1).getPageNumber());
        assertEquals(20, captured.get(1).getPageSize(), "size <= 0 must fall back to default 20");
        assertEquals(0, captured.get(2).getPageNumber());
        assertEquals(20, captured.get(2).getPageSize());
        assertEquals(0, captured.get(3).getPageNumber());
        assertEquals(20, captured.get(3).getPageSize());

        // 2. WebinarController & ContactController pagination clamping
        WebinarController webinarController = new WebinarController(webinarRepository, webinarService);
        ContactController contactController = new ContactController(contactRepository);

        when(webinarRepository.findAll(any(Pageable.class))).thenAnswer(inv -> {
            Pageable p = inv.getArgument(0);
            return new PageImpl<>(List.of(), p, 0);
        });
        when(contactRepository.findAll(any(Pageable.class))).thenAnswer(inv -> {
            Pageable p = inv.getArgument(0);
            return new PageImpl<>(List.of(), p, 0);
        });

        var webPage = webinarController.list("   ", rawPageable(-4, 999));
        assertEquals(0, webPage.getNumber());
        assertEquals(100, webPage.getSize());

        var contactPage = contactController.list(rawPageable(-2, 450));
        assertEquals(0, contactPage.getNumber());
        assertEquals(100, contactPage.getSize());

        // 3. MockMvc HTTP query-param binding (?page=-10&size=99999) with maxPageSize=100
        PageableHandlerMethodArgumentResolver pageableResolver = new PageableHandlerMethodArgumentResolver();
        pageableResolver.setMaxPageSize(100);
        MockMvc mockMvc = MockMvcBuilders
                .standaloneSetup(new ForumController(forumService), webinarController)
                .setCustomArgumentResolvers(pageableResolver)
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();

        mockMvc.perform(get("/api/v1/forums/threads")
                        .param("page", "-10")
                        .param("size", "99999")
                        .param("q", "   ")
                        .param("category", "ALL"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(100))
                .andExpect(jsonPath("$.number").value(0));

        mockMvc.perform(get("/api/v1/webinars")
                        .param("page", "-3")
                        .param("size", "500")
                        .param("q", ""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.size").value(100))
                .andExpect(jsonPath("$.number").value(0));
    }

    @Test
    @SuppressWarnings("unchecked")
    void blankQueriesWildcardsAndTagBoundaries_handleEmptyFiltersEscapeSqlWildcardsAndTruncateOver500Chars() {
        // 1. Specs factories return null on null/blank inputs so Specification.allOf skips them cleanly
        assertNull(Specs.containsAny(null, "title"));
        assertNull(Specs.containsAny("", "title"));
        assertNull(Specs.containsAny("   ", "title"));
        assertNull(Specs.equalsIgnoreCase("country", null));
        assertNull(Specs.equalsIgnoreCase("country", "  "));
        assertNull(Specs.joinedIdEquals("university", null));
        assertNotNull(Specs.containsAny("100%_reproducible\\ml", "title", "description"));

        // 2. WebinarController routes non-blank q to Specification overload
        WebinarController webinarController = new WebinarController(webinarRepository, webinarService);
        when(webinarRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.of()));
        var filteredWebinars = webinarController.list("hydrology", PageRequest.of(0, 10));
        assertEquals(0, filteredWebinars.getTotalElements());
        verify(webinarRepository, times(1)).findAll(any(Specification.class), any(Pageable.class));

        // 3. CommunityService listBlogs handles null/blank parameters, unknown category, and empty repository
        when(userService.findCurrentUser()).thenReturn(Optional.empty());
        when(blogPostRepository.findAll()).thenReturn(List.of());
        assertTrue(communityService.listBlogs(null, null, null, null, null, null).isEmpty());
        assertTrue(communityService.listBlogs("   ", "UNKNOWN_CATEGORY", "   ", null, false, "discussed").isEmpty());
        assertEquals(1, communityService.computeReadMinutes(null));
        assertEquals(1, communityService.computeReadMinutes("   "));

        // 4. Tag normalization strips leading '#', deduplicates case-insensitively, and caps <= 500 chars
        User author = makeUser(7L, "Dr. Tasnim", Role.FACULTY);
        when(userService.getCurrentUser()).thenReturn(author);
        lenient().when(facultyProfileRepository.findByUser(author)).thenReturn(Optional.empty());
        when(userFollowRepository.countByTargetId(7L)).thenReturn(0L);

        StringBuilder hugeTags = new StringBuilder("#MachineLearning, machinelearning");
        for (int i = 1; i <= 80; i++) {
            hugeTags.append(", #ResearchTopicNumber").append(i);
        }

        BlogPost[] savedPostHolder = new BlogPost[1];
        when(blogPostRepository.save(any(BlogPost.class))).thenAnswer(inv -> {
            BlogPost p = inv.getArgument(0);
            ReflectionTestUtils.setField(p, "id", 88L);
            savedPostHolder[0] = p;
            return p;
        });

        BlogPostRequest blogReq = new BlogPostRequest();
        blogReq.setTitle("Boundary Tag Length Verification");
        blogReq.setSummary("Testing 500-char tag column cap.");
        blogReq.setBodyMarkdown("Empirical text.");
        blogReq.setTags(hugeTags.toString());

        BlogPostResponse blogResp = communityService.createBlog(blogReq);
        assertNotNull(savedPostHolder[0].getTags());
        assertTrue(savedPostHolder[0].getTags().length() <= 500,
                "Normalized blog tags must never exceed @Column(length = 500)");
        assertEquals("MachineLearning", blogResp.tags().get(0));

        when(forumThreadRepository.save(any(ForumThread.class))).thenAnswer(inv -> {
            ForumThread t = inv.getArgument(0);
            ReflectionTestUtils.setField(t, "id", 99L);
            return t;
        });
        ThreadRequest threadReq = new ThreadRequest();
        threadReq.setTitle("Forum Tag Cap Verification");
        threadReq.setBody("Body");
        threadReq.setTags(hugeTags.toString());
        ThreadResponse threadResp = forumService.createThread(threadReq);
        assertNotNull(threadResp.tags());
        assertTrue(threadResp.tags().length() <= 500);
    }

    @Test
    @SuppressWarnings("unchecked")
    void archiveFlagSpecificationsAndControllers_handleNullRequestsAndPublishAuditEvents() {
        User admin = makeUser(1L, "Dr. Kamal Uddin", Role.ADMIN);
        lenient().when(userService.getCurrentUser()).thenReturn(admin);

        ProgramService programService = new ProgramService(
                programRepository, programApplicationRepository, universityRepository, userService, eventPublisher
        );
        ProgramController programController = new ProgramController(programRepository, programService);

        ScholarshipService scholarshipService = new ScholarshipService(
                scholarshipRepository, scholarshipApplicationRepository, userService, eventPublisher
        );
        ScholarshipController scholarshipController = new ScholarshipController(scholarshipRepository, scholarshipService);

        UniversityController universityController = new UniversityController(
                universityRepository, userService, eventPublisher
        );

        Program prog = new Program();
        ReflectionTestUtils.setField(prog, "id", 10L);
        prog.setName("MSc Data Science");
        prog.setArchived(false);
        when(programRepository.findById(10L)).thenReturn(Optional.of(prog));
        when(programRepository.save(any(Program.class))).thenAnswer(inv -> inv.getArgument(0));

        ArchiveRequest archiveTrue = new ArchiveRequest();
        archiveTrue.setArchived(true);
        ProgramResponse archivedProg = programController.setArchived(10L, archiveTrue);
        assertTrue(archivedProg.archived());

        // Null ArchiveRequest safely defaults to archived = false (re-publishes) without NPE
        ProgramResponse unarchivedProg = programController.setArchived(10L, null);
        assertFalse(unarchivedProg.archived());

        Scholarship sch = new Scholarship();
        ReflectionTestUtils.setField(sch, "id", 20L);
        sch.setTitle("Commonwealth Split-Site PhD");
        sch.setArchived(false);
        when(scholarshipRepository.findById(20L)).thenReturn(Optional.of(sch));
        when(scholarshipRepository.save(any(Scholarship.class))).thenAnswer(inv -> inv.getArgument(0));

        ScholarshipResponse archivedSch = scholarshipController.setArchived(20L, archiveTrue);
        assertTrue(archivedSch.archived());
        ScholarshipResponse unarchivedSch = scholarshipController.setArchived(20L, null);
        assertFalse(unarchivedSch.archived());

        verify(eventPublisher, times(4)).publishEvent(any(AuditEvent.class));

        // UniversityController.list handles both includeArchived=false/null and includeArchived=true
        when(universityRepository.findAll(any(Specification.class), any(Pageable.class)))
                .thenReturn(new PageImpl<>(List.<University>of()));
        assertNotNull(universityController.list(null, null, null, PageRequest.of(0, 20)));
        assertNotNull(universityController.list("", "Bangladesh", true, PageRequest.of(0, 20)));
    }

    @Test
    void dtoMappersCorruptEntitiesAndNullIds_areCompletelyNullSafeAndReturnClean400Errors() {
        // 1. All DTO static factories return null cleanly on null entities
        assertNull(BlogCommentResponse.from(null));
        assertNull(ThreadResponse.from(null));
        assertNull(CommentResponse.from(null));
        assertNull(WebinarResponse.from(null));
        assertNull(WebinarRegistrationResponse.from(null));
        assertNull(SavedItemResponse.from(null));
        assertNull(SavedItemResponse.of(null, "t", "s", null, "#/x"));
        assertNull(ContactResponse.from(null));
        assertNull(FaqResponse.from(null));
        assertNull(UserSummary.from(null));

        // UserSummary with null roles returns empty immutable set instead of NPE
        User rolelessUser = new User();
        rolelessUser.setFullName("Guest Scholar");
        rolelessUser.setRoles(null);
        UserSummary summary = UserSummary.from(rolelessUser);
        assertNotNull(summary);
        assertTrue(summary.roles().isEmpty());

        // 2. SavedItemService.enrich handles null item and corrupt item with null type or null itemId
        assertNull(savedItemService.enrich(null));
        SavedItem corruptItem = new SavedItem();
        ReflectionTestUtils.setField(corruptItem, "id", 77L);
        corruptItem.setItemType(null);
        corruptItem.setItemId(null);
        SavedItemResponse fallbackSaved = savedItemService.enrich(corruptItem);
        assertNotNull(fallbackSaved);
        assertEquals(77L, fallbackSaved.id());
        assertNull(fallbackSaved.title());

        assertTrue(savedItemService.listEnrichedForUser(null).isEmpty());

        // 3. Null / non-positive IDs throw 400 BAD_REQUEST instead of 500 JPA IllegalArgumentException
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> forumService.getThread(null)).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> forumService.deleteComment(1L, null)).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> forumService.toggleAcceptedAnswer(null, 1L)).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> communityService.getBlog(null)).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> communityService.followUser(null)).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> communityService.unfollowUser(null)).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> webinarService.register(null)).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> webinarService.cancel(null)).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> savedItemService.save(null)).getStatus());

        SavedItemRequest negativeSave = new SavedItemRequest();
        negativeSave.setItemType(SavedItemType.PROGRAM);
        negativeSave.setItemId(0L);
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> savedItemService.save(negativeSave)).getStatus());
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> savedItemService.delete(-5L)).getStatus());

        // 4. Unsaved author User (id == null) does not cause NPE in ownership checks -> cleanly returns 403 FORBIDDEN
        User currentLearner = makeUser(50L, "Rafiul Islam", Role.LEARNER);
        User unsavedAuthor = new User(); // id is null!
        unsavedAuthor.setFullName("Detached Author");
        ForumThread orphanAuthorThread = new ForumThread();
        ReflectionTestUtils.setField(orphanAuthorThread, "id", 33L);
        orphanAuthorThread.setAuthor(unsavedAuthor);

        when(userService.getCurrentUser()).thenReturn(currentLearner);
        when(forumThreadRepository.findById(33L)).thenReturn(Optional.of(orphanAuthorThread));

        ThreadRequest editReq = new ThreadRequest();
        editReq.setTitle("Attempted Edit");
        editReq.setBody("Body");
        ApiException forbidden = assertThrows(ApiException.class, () -> forumService.updateThread(33L, editReq));
        assertEquals(HttpStatus.FORBIDDEN, forbidden.getStatus());
    }

    @Test
    void beanValidationAndMockMvcBoundaries_rejectBlankMalformedAndDangerousInputsWith400FieldErrors() throws Exception {
        MockMvc mockMvc = MockMvcBuilders
                .standaloneSetup(
                        new ContactController(contactRepository),
                        new BlogController(communityService),
                        new ForumController(forumService),
                        new WebinarController(webinarRepository, webinarService),
                        new FaqController(faqRepository)
                )
                .setControllerAdvice(new GlobalExceptionHandler())
                .build();

        // 1. Contact: blank name + invalid email -> 400 with field errors
        mockMvc.perform(post("/api/v1/contact")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"   \",\"email\":\"not-an-email\",\"subject\":\"Hi\",\"message\":\"Hello\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.errors.name").exists())
                .andExpect(jsonPath("$.errors.email").exists());

        // 2. Blog: blank bodyMarkdown -> 400
        mockMvc.perform(post("/api/v1/blogs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Valid Title\",\"summary\":\"Valid summary\",\"bodyMarkdown\":\"   \"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.bodyMarkdown").exists());

        // 3. Forum: oversized title (>200 chars) -> 400
        String over200Title = "A".repeat(205);
        mockMvc.perform(post("/api/v1/forums/threads")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"" + over200Title + "\",\"body\":\"Valid body\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.title").exists());

        // 4. Webinar: javascript: URI in imageUrl rejected by @Pattern -> 400
        mockMvc.perform(post("/api/v1/webinars")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"title\":\"Seminar\",\"scheduledAt\":\"2027-05-01T14:00:00\",\"imageUrl\":\"javascript:alert(1)\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.imageUrl").exists());

        // 5. FAQ: blank question -> 400
        mockMvc.perform(post("/api/v1/faqs")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"question\":\"\",\"answer\":\"Valid answer\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.question").exists());
    }

    @Test
    void idempotentStateTransitions_preventDuplicateFollowsNegativeCountersAndInvalidWebinarDurations() {
        User learner = makeUser(11L, "Nusrat Jahan", Role.LEARNER);
        User faculty = makeUser(21L, "Prof. Dr. Farhan Rahman", Role.FACULTY);

        when(userService.getCurrentUser()).thenReturn(learner);
        when(userRepository.findById(21L)).thenReturn(Optional.of(faculty));
        when(userRepository.existsById(21L)).thenReturn(true);

        // 1. Repeated followUser when already following -> 0 duplicate saves, 0 duplicate notifications
        when(userFollowRepository.existsByFollowerIdAndTargetId(11L, 21L)).thenReturn(false).thenReturn(true);
        when(userFollowRepository.countByTargetId(21L)).thenReturn(1L);

        assertTrue(communityService.followUser(21L).following());
        assertTrue(communityService.followUser(21L).following());
        verify(userFollowRepository, times(1)).save(any(UserFollow.class));
        verify(notificationService, times(1)).notify(eq(faculty), anyString(), anyString());

        // 2. Repeated unfollowUser when already unfollowed -> idempotent false, 0 errors
        when(userFollowRepository.findByFollowerIdAndTargetId(11L, 21L)).thenReturn(Optional.empty());
        when(userFollowRepository.countByTargetId(21L)).thenReturn(0L);
        assertFalse(communityService.unfollowUser(21L).following());
        assertFalse(communityService.unfollowUser(21L).following());

        // 3. Blog like & Forum upvote counters never drop below 0 even if desynchronized row exists at count=0
        BlogPost zeroLikesPost = new BlogPost();
        ReflectionTestUtils.setField(zeroLikesPost, "id", 70L);
        zeroLikesPost.setLikesCount(0);
        com.insightnest.community.BlogLike staleLike = new com.insightnest.community.BlogLike();
        staleLike.setPost(zeroLikesPost);
        staleLike.setUser(learner);
        when(blogPostRepository.findById(70L)).thenReturn(Optional.of(zeroLikesPost));
        when(blogLikeRepository.findByPostIdAndUserId(70L, 11L)).thenReturn(Optional.of(staleLike));
        when(blogPostRepository.save(any(BlogPost.class))).thenAnswer(inv -> inv.getArgument(0));
        var unlikedFloor = communityService.toggleLike(70L);
        assertFalse(unlikedFloor.liked());
        assertEquals(0, unlikedFloor.likesCount(), "likesCount must never underflow below 0");

        ForumThread zeroUpvotesThread = new ForumThread();
        ReflectionTestUtils.setField(zeroUpvotesThread, "id", 80L);
        zeroUpvotesThread.setUpvoteCount(-5); // setter clamps to 0
        assertEquals(0, zeroUpvotesThread.getUpvoteCount());
        var staleUpvote = new com.insightnest.forum.ForumThreadUpvote(zeroUpvotesThread, learner);
        when(forumThreadRepository.findById(80L)).thenReturn(Optional.of(zeroUpvotesThread));
        when(forumUpvoteRepository.findByThreadIdAndUserId(80L, 11L)).thenReturn(Optional.of(staleUpvote));
        when(forumThreadRepository.save(any(ForumThread.class))).thenAnswer(inv -> inv.getArgument(0));
        var unvotedFloor = forumService.toggleUpvote(80L);
        assertFalse(unvotedFloor.upvoted());
        assertEquals(0, unvotedFloor.upvoteCount(), "upvoteCount must never underflow below 0");

        // 4. WebinarResponse displayStatus boundary (past vs future vs null scheduledAt)
        Webinar pastW = new Webinar();
        pastW.setScheduledAt(LocalDateTime.now().minusDays(2));
        assertEquals("PAST", WebinarResponse.from(pastW).displayStatus());
        Webinar futureW = new Webinar();
        futureW.setScheduledAt(LocalDateTime.now().plusDays(2));
        assertEquals("UPCOMING", WebinarResponse.from(futureW).displayStatus());
        Webinar unscheduledW = new Webinar();
        unscheduledW.setScheduledAt(null);
        assertEquals("UPCOMING", WebinarResponse.from(unscheduledW).displayStatus());

        // 5. Webinar invalid duration bounds (<= 0 or > 1440) rejected with 400 BAD_REQUEST
        when(userService.getCurrentUser()).thenReturn(faculty);
        WebinarRequest badDuration = new WebinarRequest();
        badDuration.setTitle("Invalid Duration Session");
        badDuration.setScheduledAt(LocalDateTime.of(2027, 6, 1, 12, 0));
        badDuration.setDurationMinutes(0);
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> webinarService.create(badDuration)).getStatus());

        badDuration.setDurationMinutes(2000);
        assertEquals(HttpStatus.BAD_REQUEST,
                assertThrows(ApiException.class, () -> webinarService.create(badDuration)).getStatus());

        // 6. Repeated webinar register when already REGISTERED & repeated cancel when already CANCELED do 0 extra saves
        Webinar w = new Webinar();
        ReflectionTestUtils.setField(w, "id", 55L);
        w.setTitle("Idempotency Seminar");
        when(webinarRepository.findById(55L)).thenReturn(Optional.of(w));

        WebinarRegistration activeReg = new WebinarRegistration();
        ReflectionTestUtils.setField(activeReg, "id", 66L);
        activeReg.setWebinar(w);
        activeReg.setUser(learner);
        activeReg.setStatus(WebinarRegistrationStatus.REGISTERED);

        when(userService.getCurrentUser()).thenReturn(learner);
        when(webinarRegistrationRepository.findByWebinarAndUser(w, learner)).thenReturn(Optional.of(activeReg));

        WebinarRegistration regAgain = webinarService.register(55L);
        assertEquals(WebinarRegistrationStatus.REGISTERED, regAgain.getStatus());
        verify(webinarRegistrationRepository, never()).save(any());

        activeReg.setStatus(WebinarRegistrationStatus.CANCELED);
        WebinarRegistration cancelAgain = webinarService.cancel(55L);
        assertEquals(WebinarRegistrationStatus.CANCELED, cancelAgain.getStatus());
        verify(webinarRegistrationRepository, never()).save(any());
    }
}
