package com.insightnest.publishing;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.insightnest.agent.llm.GeminiChatModel;
import com.insightnest.discovery.ClassicalMlSearchEngine;
import com.insightnest.exception.ApiException;
import com.insightnest.publishing.dto.AssistMode;
import com.insightnest.publishing.dto.PlanMilestoneDto;
import com.insightnest.publishing.dto.ResearcherAssistRequest;
import com.insightnest.publishing.dto.ResearcherAssistResponse;
import com.insightnest.publishing.dto.UpdateSubmissionPlanRequest;
import com.insightnest.publishing.dto.VenueMatchRequest;
import com.insightnest.publishing.dto.VenueMatchResponse;
import com.insightnest.publishing.dto.VenueMatchResultDto;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.test.util.ReflectionTestUtils;

import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class VenueMatcherServiceTest {

    @Mock
    private AcademicVenueRepository venueRepository;

    @Mock
    private SubmissionPlanRepository submissionPlanRepository;

    @Mock
    private UserService userService;

    @Mock
    private GeminiChatModel geminiChatModel;

    private ClassicalMlSearchEngine searchEngine;
    private VenueMatcherService venueMatcherService;
    private SubmissionPlanService submissionPlanService;
    private ResearcherAssistService researcherAssistService;
    private List<AcademicVenue> seededVenues;

    @BeforeEach
    void setUp() {
        searchEngine = new ClassicalMlSearchEngine();
        venueMatcherService = new VenueMatcherService(venueRepository, searchEngine);
        submissionPlanService = new SubmissionPlanService(
                submissionPlanRepository, venueRepository, userService, new ObjectMapper()
        );
        researcherAssistService = new ResearcherAssistService(geminiChatModel, searchEngine, userService);
        seededVenues = PublishingDataSeeder.buildSeedVenues();
    }

    @Test
    void seederDefinesExactly32DiverseVenuesWith2027ConferenceDeadlines() {
        assertEquals(32, seededVenues.size());

        List<AcademicVenue> conferences = seededVenues.stream()
                .filter(v -> v.getVenueType() == VenueType.CONFERENCE)
                .toList();
        assertTrue(conferences.size() >= 8, "Expected at least 8 seeded conferences");
        for (AcademicVenue conf : conferences) {
            assertNotNull(conf.getNextDeadline(), "Conference should have upcoming deadline: " + conf.getShortName());
            assertEquals(2027, conf.getNextDeadline().getYear(),
                    "Conference deadline should be in 2027 for " + conf.getShortName());
        }
    }

    @Test
    void matchesClimateRemoteSensingAbstractToEarthScienceVenues() {
        when(venueRepository.findAll()).thenReturn(seededVenues);

        VenueMatchRequest req = new VenueMatchRequest(
                "Multispectral Sentinel-2 Satellite Imagery for Tropical Deforestation Monitoring",
                "We develop a geospatial remote sensing pipeline combining SAR and multispectral earth observation imagery to quantify land cover change and crop deforestation across tropical basins.",
                "remote sensing, satellite imagery, earth observation, deforestation",
                null,
                false,
                null,
                5
        );

        VenueMatchResponse response = venueMatcherService.matchVenues(req);

        assertEquals(32, response.totalCandidatesEvaluated());
        assertFalse(response.matches().isEmpty());
        VenueMatchResultDto top = response.matches().get(0);
        assertEquals("RSE", top.venue().shortName());
        assertTrue(top.fitScore() >= 70, "Expected strong fit score for RSE, got " + top.fitScore());
        assertFalse(top.matchedKeywords().isEmpty());
        assertTrue(top.whyItFits().contains("RSE"));
    }

    @Test
    void respectsVenueTypeOpenAccessAndMaxApcFilters() {
        when(venueRepository.findAll()).thenReturn(seededVenues);

        VenueMatchRequest req = new VenueMatchRequest(
                "Statistical Learning Bounds for Kernel Methods and Bayesian Optimization",
                "We derive finite-sample generalization bounds for classical machine learning algorithms, kernel methods, and probabilistic Bayesian inference with open source software.",
                "machine learning, kernel methods, optimization",
                VenueType.JOURNAL,
                true,
                0,
                5
        );

        VenueMatchResponse response = venueMatcherService.matchVenues(req);

        assertFalse(response.matches().isEmpty());
        for (VenueMatchResultDto match : response.matches()) {
            assertEquals(VenueType.JOURNAL, match.venue().venueType());
            assertTrue(match.venue().openAccess());
            assertTrue(match.venue().apcUsd() == null || match.venue().apcUsd() <= 0);
        }
        assertEquals("JMLR", response.matches().get(0).venue().shortName());
    }

    @Test
    void matchesClinicalDigitalHealthAbstractToPublicHealthVenues() {
        when(venueRepository.findAll()).thenReturn(seededVenues);

        VenueMatchRequest req = new VenueMatchRequest(
                "Clinical AI Diagnostics from Electronic Health Records for Low-Resource Epidemiology",
                "A multi-center digital health evaluation of clinical decision support and diagnostic prediction models on electronic health records improving public health triage.",
                "digital health, clinical ai, electronic health records, public health",
                VenueType.JOURNAL,
                true,
                null,
                5
        );

        VenueMatchResponse response = venueMatcherService.matchVenues(req);

        assertFalse(response.matches().isEmpty());
        List<String> topShortNames = response.matches().stream()
                .limit(3)
                .map(m -> m.venue().shortName())
                .toList();
        assertTrue(topShortNames.contains("Lancet Digit. Health") || topShortNames.contains("PLOS Digit. Health"),
                "Expected top digital health OA journals, got " + topShortNames);
    }

    @Test
    void rejectsEmptyMatchRequest() {
        VenueMatchRequest emptyReq = new VenueMatchRequest("", "   ", null, null, null, null, 5);
        assertThrows(ApiException.class, () -> venueMatcherService.matchVenues(emptyReq));
    }

    @Test
    void generatesSevenMonotonicBackwardScheduledMilestones() {
        LocalDate today = LocalDate.of(2027, 1, 10);
        LocalDate deadline = LocalDate.of(2027, 5, 15);
        AcademicVenue neurips = seededVenues.get(0);

        List<PlanMilestoneDto> milestones = submissionPlanService.generateBackwardMilestones(
                today, deadline, neurips, VenueType.CONFERENCE
        );

        assertEquals(7, milestones.size());
        assertEquals("Novelty & Scope Lock", milestones.get(0).title());
        assertEquals("Final Submission", milestones.get(6).title());
        assertEquals(deadline.toString(), milestones.get(6).dueDate());

        LocalDate prev = today;
        for (PlanMilestoneDto m : milestones) {
            LocalDate due = LocalDate.parse(m.dueDate());
            assertFalse(due.isBefore(prev), "Milestone dates must be non-decreasing: " + m.dueDate());
            assertFalse(due.isAfter(deadline), "Milestone must not exceed deadline: " + m.dueDate());
            prev = due;
        }
    }

    @Test
    void preventsNonOwnerFromUpdatingOrDeletingSubmissionPlan() {
        User owner = new User();
        ReflectionTestUtils.setField(owner, "id", 10L);
        owner.setFullName("Owner Researcher");

        User other = new User();
        ReflectionTestUtils.setField(other, "id", 20L);
        other.setFullName("Other User");

        SubmissionPlan plan = new SubmissionPlan();
        ReflectionTestUtils.setField(plan, "id", 99L);
        plan.setUser(owner);
        plan.setVenueName("ICML");
        plan.setManuscriptTitle("Protected Draft");

        when(userService.getCurrentUser()).thenReturn(other);
        when(submissionPlanRepository.findById(99L)).thenReturn(Optional.of(plan));

        ApiException patchEx = assertThrows(ApiException.class, () -> submissionPlanService.updatePlan(
                99L, new UpdateSubmissionPlanRequest(SubmissionPlanStatus.SUBMITTED, null, null, null, null, null)
        ));
        assertEquals(HttpStatus.FORBIDDEN, patchEx.getStatus());

        ApiException deleteEx = assertThrows(ApiException.class, () -> submissionPlanService.deletePlan(99L));
        assertEquals(HttpStatus.FORBIDDEN, deleteEx.getStatus());

        ApiException nullPayloadEx = assertThrows(ApiException.class, () -> submissionPlanService.updatePlan(99L, null));
        assertEquals(HttpStatus.BAD_REQUEST, nullPayloadEx.getStatus());
    }

    @Test
    void researcherAssistDeterministicFallbackSupportsAllFourModes() {
        User researcher = new User();
        researcher.setFullName("Dr. Maya Lin");
        when(userService.findCurrentUser()).thenReturn(Optional.of(researcher));
        when(geminiChatModel.isConfigured()).thenReturn(false);

        for (AssistMode mode : AssistMode.values()) {
            ResearcherAssistResponse res = researcherAssistService.assist(new ResearcherAssistRequest(
                    mode,
                    "Edge TinyML Sensors for Urban Flood Forecasting",
                    "However, existing urban flood sensors consume excessive power. We propose a quantized TinyML framework across 120 stations that reduces power by 48% while maintaining 93.2% recall.",
                    "IEEE Internet of Things Journal",
                    "Open hardware replication package available."
            ));
            assertEquals(mode, res.mode());
            assertEquals("deterministic-academic-toolkit", res.provider());
            assertFalse(res.outputMarkdown().isBlank());
            assertFalse(res.checklistItems().isEmpty());
            assertFalse(res.suggestedKeywords().isEmpty());
        }
    }

    @Test
    void guestAssistUsesDeterministicToolkitWithoutCallingGemini() {
        when(userService.findCurrentUser()).thenReturn(Optional.empty());

        ResearcherAssistResponse res = researcherAssistService.assist(new ResearcherAssistRequest(
                AssistMode.ABSTRACT_AUDIT,
                "Physics-Guided Flood Warning Networks",
                "However, existing gauges drift during peak monsoon surges. We propose a calibrated LoRaWAN framework tested on 18 stations reducing error by 45%.",
                "Environmental Research Letters",
                null
        ));

        assertEquals("deterministic-academic-toolkit", res.provider());
        assertFalse(res.outputMarkdown().isBlank());
        assertFalse(res.suggestedKeywords().isEmpty());
    }

    @Test
    void all32SeededVenuesHaveScholarlyMetadataAnd7StagePlanStatusesExist() {
        for (AcademicVenue v : seededVenues) {
            assertNotNull(v.getIssn(), "Missing ISSN for " + v.getShortName());
            assertNotNull(v.getIndexing(), "Missing indexing for " + v.getShortName());
            assertNotNull(v.getReviewModel(), "Missing reviewModel for " + v.getShortName());
            assertNotNull(v.getPageOrWordLimit(), "Missing pageOrWordLimit for " + v.getShortName());
            assertNotNull(v.getTemplateFormat(), "Missing templateFormat for " + v.getShortName());
            assertNotNull(v.getWaiverSummary(), "Missing waiverSummary for " + v.getShortName());
        }
        assertEquals(7, SubmissionPlanStatus.values().length);
        assertNotNull(SubmissionPlanStatus.valueOf("UNDER_REVIEW"));
        assertNotNull(SubmissionPlanStatus.valueOf("REVISION"));
        assertNotNull(SubmissionPlanStatus.valueOf("ACCEPTED"));
    }
}
