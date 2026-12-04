package com.insightnest.saved;

import com.insightnest.community.BlogPost;
import com.insightnest.community.BlogPostRepository;
import com.insightnest.exception.ApiException;
import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.program.Program;
import com.insightnest.program.ProgramRepository;
import com.insightnest.publishing.AcademicVenue;
import com.insightnest.publishing.AcademicVenueRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.resource.LibraryResource;
import com.insightnest.resource.LibraryResourceRepository;
import com.insightnest.saved.dto.SavedItemRequest;
import com.insightnest.saved.dto.SavedItemResponse;
import com.insightnest.scholarship.Scholarship;
import com.insightnest.scholarship.ScholarshipRepository;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import com.insightnest.webinar.Webinar;
import com.insightnest.webinar.WebinarRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Objects;
import java.util.stream.Collectors;
import java.util.stream.Stream;

@Service
public class SavedItemService {
    private final SavedItemRepository savedItemRepository;
    private final UserService userService;
    private final UniversityRepository universityRepository;
    private final ProgramRepository programRepository;
    private final ScholarshipRepository scholarshipRepository;
    private final ResearchProjectRepository researchProjectRepository;
    private final WebinarRepository webinarRepository;
    private final LibraryResourceRepository libraryResourceRepository;
    private final BlogPostRepository blogPostRepository;
    private final FundingCampaignRepository fundingCampaignRepository;
    private final AcademicVenueRepository academicVenueRepository;

    public SavedItemService(SavedItemRepository savedItemRepository,
                            UserService userService,
                            UniversityRepository universityRepository,
                            ProgramRepository programRepository,
                            ScholarshipRepository scholarshipRepository,
                            ResearchProjectRepository researchProjectRepository,
                            WebinarRepository webinarRepository,
                            LibraryResourceRepository libraryResourceRepository,
                            BlogPostRepository blogPostRepository,
                            FundingCampaignRepository fundingCampaignRepository,
                            AcademicVenueRepository academicVenueRepository) {
        this.savedItemRepository = savedItemRepository;
        this.userService = userService;
        this.universityRepository = universityRepository;
        this.programRepository = programRepository;
        this.scholarshipRepository = scholarshipRepository;
        this.researchProjectRepository = researchProjectRepository;
        this.webinarRepository = webinarRepository;
        this.libraryResourceRepository = libraryResourceRepository;
        this.blogPostRepository = blogPostRepository;
        this.fundingCampaignRepository = fundingCampaignRepository;
        this.academicVenueRepository = academicVenueRepository;
    }

    @Transactional(readOnly = true)
    public List<SavedItem> listMine() {
        return savedItemRepository.findByUserOrderByCreatedAtDesc(userService.getCurrentUser());
    }

    @Transactional(readOnly = true)
    public List<SavedItemResponse> listMineEnriched() {
        return listEnrichedForUser(userService.getCurrentUser());
    }

    @Transactional(readOnly = true)
    public List<SavedItemResponse> listEnrichedForUser(User user) {
        if (user == null) {
            return List.of();
        }
        return savedItemRepository.findByUserOrderByCreatedAtDesc(user).stream()
                .map(this::enrich)
                .filter(Objects::nonNull)
                .toList();
    }

    @Transactional
    public SavedItem save(SavedItemRequest request) {
        if (request == null || request.getItemType() == null || request.getItemId() == null || request.getItemId() <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Valid itemType and positive itemId are required");
        }
        User user = userService.getCurrentUser();
        if (!targetExists(request.getItemType(), request.getItemId())) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Item to save not found");
        }
        if (savedItemRepository.existsByUserAndItemTypeAndItemId(user, request.getItemType(), request.getItemId())) {
            throw new ApiException(HttpStatus.CONFLICT, "Item already saved");
        }
        SavedItem item = new SavedItem();
        item.setUser(user);
        item.setItemType(request.getItemType());
        item.setItemId(request.getItemId());
        return savedItemRepository.save(item);
    }

    @Transactional
    public SavedItemResponse saveEnriched(SavedItemRequest request) {
        return enrich(save(request));
    }

    @Transactional
    public void delete(Long id) {
        if (id == null || id <= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Valid saved item id is required");
        }
        SavedItem item = savedItemRepository.findByIdAndUser(id, userService.getCurrentUser())
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Saved item not found"));
        savedItemRepository.delete(item);
    }

    public SavedItemResponse enrich(SavedItem item) {
        if (item == null) {
            return null;
        }
        if (item.getItemType() == null || item.getItemId() == null) {
            return SavedItemResponse.from(item);
        }
        Long id = item.getItemId();
        return switch (item.getItemType()) {
            case UNIVERSITY -> {
                University u = universityRepository.findById(id).orElse(null);
                String title = u != null ? u.getName() : "University #" + id;
                String subtitle = u != null ? joinNonBlank(" · ",
                        joinNonBlank(", ", u.getCity(), u.getCountry()),
                        u.getRanking() != null ? "World Rank #" + u.getRanking() : null) : null;
                yield SavedItemResponse.of(item, title, subtitle, null, "#/universities/" + id);
            }
            case PROGRAM -> {
                Program p = programRepository.findById(id).orElse(null);
                String title = p != null ? p.getName() : "Programme #" + id;
                String subtitle = p != null ? joinNonBlank(" · ",
                        p.getType(),
                        p.getUniversity() != null ? p.getUniversity().getName() : p.getDepartment()) : null;
                LocalDate deadline = p != null ? p.getApplicationDeadline() : null;
                yield SavedItemResponse.of(item, title, subtitle, deadline, "#/programs/" + id);
            }
            case SCHOLARSHIP -> {
                Scholarship sc = scholarshipRepository.findById(id).orElse(null);
                String title = sc != null ? sc.getTitle() : "Scholarship #" + id;
                String subtitle = sc != null ? joinNonBlank(" · ", sc.getFunder(), sc.getRegion(), sc.getLevel()) : null;
                LocalDate deadline = sc != null ? sc.getDeadline() : null;
                yield SavedItemResponse.of(item, title, subtitle, deadline, "#/scholarships/" + id);
            }
            case RESEARCH_PROJECT -> {
                ResearchProject rp = researchProjectRepository.findById(id).orElse(null);
                String title = rp != null ? rp.getTitle() : "Research #" + id;
                String subtitle = rp != null ? joinNonBlank(" · ", rp.getLab(), rp.getInstitution(), rp.getField()) : null;
                LocalDate deadline = rp != null ? rp.getDeadline() : null;
                yield SavedItemResponse.of(item, title, subtitle, deadline, "#/research/" + id);
            }
            case WEBINAR -> {
                Webinar w = webinarRepository.findById(id).orElse(null);
                String title = w != null ? w.getTitle() : "Webinar #" + id;
                String subtitle = w != null ? joinNonBlank(" · ",
                        w.getHost() != null ? w.getHost().getFullName() : null,
                        w.getSpeakerAffiliation()) : null;
                LocalDate deadline = w != null && w.getScheduledAt() != null ? w.getScheduledAt().toLocalDate() : null;
                yield SavedItemResponse.of(item, title, subtitle, deadline, "#/webinars/" + id);
            }
            case RESOURCE -> {
                LibraryResource r = libraryResourceRepository.findById(id).orElse(null);
                String title = r != null ? r.getTitle() : "Resource #" + id;
                String subtitle = r != null ? joinNonBlank(" · ", r.getAuthor(), r.getField(), r.getResourceType()) : null;
                yield SavedItemResponse.of(item, title, subtitle, null, "#/resources/" + id);
            }
            case BLOG_POST -> {
                BlogPost b = blogPostRepository.findById(id).orElse(null);
                String title = b != null ? b.getTitle() : "Research Note #" + id;
                String subtitle = b != null ? joinNonBlank(" · ",
                        b.getAuthor() != null ? b.getAuthor().getFullName() : null,
                        b.getInstitution()) : null;
                yield SavedItemResponse.of(item, title, subtitle, null, "#/blogs/" + id);
            }
            case FUNDING_CAMPAIGN -> {
                FundingCampaign c = fundingCampaignRepository.findById(id).orElse(null);
                String title = c != null ? c.getTitle() : "Funding Proposal #" + id;
                String subtitle = c != null ? joinNonBlank(" · ", c.getInstitution(), c.getField()) : null;
                LocalDate deadline = c != null ? c.getDeadline() : null;
                yield SavedItemResponse.of(item, title, subtitle, deadline, "#/funding/" + id);
            }
            case VENUE -> {
                AcademicVenue v = academicVenueRepository.findById(id).orElse(null);
                String title = v != null ? v.getName() : "Academic Venue #" + id;
                String subtitle = v != null ? joinNonBlank(" · ", v.getShortName(), v.getQuartileOrTier(), v.getField()) : null;
                LocalDate deadline = v != null ? v.getNextDeadline() : null;
                yield SavedItemResponse.of(item, title, subtitle, deadline, "#/publishing?stage=discover&venue=" + id);
            }
        };
    }

    private boolean targetExists(SavedItemType type, Long id) {
        return switch (type) {
            case UNIVERSITY -> universityRepository.existsById(id);
            case PROGRAM -> programRepository.existsById(id);
            case SCHOLARSHIP -> scholarshipRepository.existsById(id);
            case RESEARCH_PROJECT -> researchProjectRepository.existsById(id);
            case WEBINAR -> webinarRepository.existsById(id);
            case RESOURCE -> libraryResourceRepository.existsById(id);
            case BLOG_POST -> blogPostRepository.existsById(id);
            case FUNDING_CAMPAIGN -> fundingCampaignRepository.existsById(id);
            case VENUE -> academicVenueRepository.existsById(id);
        };
    }

    private static String joinNonBlank(String sep, String... parts) {
        String joined = Stream.of(parts)
                .filter(Objects::nonNull)
                .map(String::trim)
                .filter(s -> !s.isEmpty())
                .collect(Collectors.joining(sep));
        return joined.isEmpty() ? null : joined;
    }
}
