package com.insightnest.ml;

import com.insightnest.discovery.ClassicalMlSearchEngine;
import com.insightnest.discovery.DiscoveryService;
import com.insightnest.discovery.dto.DiscoverySearchResponse;
import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.funding.FundingCampaignStatus;
import com.insightnest.ml.dto.AdmissionReadinessDto;
import com.insightnest.ml.dto.AdmissionReadinessRequest;
import com.insightnest.ml.dto.DisciplineProbabilityDto;
import com.insightnest.ml.dto.ResearchClusterDto;
import com.insightnest.ml.dto.SimilarEntityItemDto;
import com.insightnest.ml.dto.TextClassificationDto;
import com.insightnest.ml.dto.TextClassificationRequest;
import com.insightnest.ml.dto.VectorStatusDto;
import com.insightnest.ml.vector.EmbeddingClient;
import com.insightnest.ml.vector.SemanticVectorStoreService;
import com.insightnest.ml.vector.VectorDocument;
import com.insightnest.ml.vector.VectorDocumentRepository;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfile;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.program.Program;
import com.insightnest.program.ProgramRepository;
import com.insightnest.publishing.AcademicVenue;
import com.insightnest.publishing.AcademicVenueRepository;
import com.insightnest.publishing.VenueType;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.resource.LibraryResource;
import com.insightnest.resource.LibraryResourceRepository;
import com.insightnest.saved.SavedItemRepository;
import com.insightnest.scholarship.Scholarship;
import com.insightnest.scholarship.ScholarshipRepository;
import com.insightnest.subscription.SubscriptionPlan;
import com.insightnest.subscription.UserSubscription;
import com.insightnest.subscription.UserSubscriptionRepository;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class SemanticVectorAndMlModelsTest {

    @Mock private VectorDocumentRepository vectorRepository;
    @Mock private UniversityRepository universityRepository;
    @Mock private ProgramRepository programRepository;
    @Mock private UserRepository userRepository;
    @Mock private FacultyProfileRepository facultyProfileRepository;
    @Mock private ResearchProjectRepository researchProjectRepository;
    @Mock private ScholarshipRepository scholarshipRepository;
    @Mock private FundingCampaignRepository fundingCampaignRepository;
    @Mock private LibraryResourceRepository libraryResourceRepository;
    @Mock private AcademicVenueRepository academicVenueRepository;
    @Mock private LearnerProfileRepository learnerProfileRepository;
    @Mock private SavedItemRepository savedItemRepository;
    @Mock private UserSubscriptionRepository subscriptionRepository;
    @Mock private UserService userService;

    private EmbeddingClient embeddingClient;
    private SemanticVectorStoreService vectorStore;

    @BeforeEach
    void setUp() {
        embeddingClient = new EmbeddingClient();
        vectorStore = new SemanticVectorStoreService(
                vectorRepository,
                embeddingClient,
                universityRepository,
                programRepository,
                userRepository,
                facultyProfileRepository,
                researchProjectRepository,
                scholarshipRepository,
                fundingCampaignRepository,
                libraryResourceRepository,
                academicVenueRepository
        );
    }

    @Test
    void conceptManifoldAlignsNonOverlappingAcademicSynonymsAndUnitNormalizes() {
        float[] aiA = embeddingClient.embedLocal256d("pytorch transformer large language model pretraining");
        float[] aiB = embeddingClient.embedLocal256d("neural deep learning representation backpropagation");
        float[] hydroA = embeddingClient.embedLocal256d("monsoon river flood forecasting brahmaputra delta");
        float[] hydroB = embeddingClient.embedLocal256d("hydrology watershed groundwater arsenic irrigation");

        assertEquals(256, aiA.length);
        double normSq = 0.0;
        for (float v : aiA) normSq += v * v;
        assertEquals(1.0, normSq, 1e-4, "256d vector must be L2-normalized to unit length");

        double aiSynCosine = EmbeddingClient.cosineSimilarity(aiA, aiB);
        double hydroSynCosine = EmbeddingClient.cosineSimilarity(hydroA, hydroB);
        double crossDomainCosine = EmbeddingClient.cosineSimilarity(aiA, hydroB);

        assertTrue(aiSynCosine > 0.55, "Non-overlapping AI synonyms should align strongly, got " + aiSynCosine);
        assertTrue(hydroSynCosine > 0.55, "Non-overlapping hydrology synonyms should align strongly, got " + hydroSynCosine);
        assertTrue(crossDomainCosine < 0.15, "Orthogonal domains should remain well-separated, got " + crossDomainCosine);
    }

    @Test
    @SuppressWarnings("unchecked")
    void bulkIndexing1500CatalogItemsFinishesUnder500msAndSkipsUnchangedHashes() {
        List<Program> programs = new ArrayList<>(1500);
        University ox = new University();
        ReflectionTestUtils.setField(ox, "id", 1L);
        ox.setName("University of Oxford");
        ox.setCountry("United Kingdom");
        ox.setCity("Oxford");

        String[] domains = {
                "Deep Learning Transformer Neural NLP",
                "Hydrology Monsoon Flood Climate Remote Sensing",
                "Genomics CRISPR Bioinformatics Oncology",
                "Autonomous Aerial Robotics SLAM Control",
                "Zero-Knowledge Cryptography Distributed Systems"
        };

        for (long i = 1; i <= 1500; i++) {
            Program p = new Program();
            ReflectionTestUtils.setField(p, "id", i);
            p.setName("MSc Research Track " + i + " in " + domains[(int) (i % domains.length)]);
            p.setDepartment("Department " + (i % 20));
            p.setType("MSc");
            p.setDescription("Graduate research training covering " + domains[(int) (i % domains.length)] + " and empirical methods.");
            p.setUniversity(ox);
            programs.add(p);
        }

        when(universityRepository.findAll()).thenReturn(List.of(ox));
        when(programRepository.findAll()).thenReturn(programs);
        when(researchProjectRepository.findAll()).thenReturn(List.of());
        when(userRepository.findActiveUsers()).thenReturn(List.of());
        when(scholarshipRepository.findAll()).thenReturn(List.of());
        when(fundingCampaignRepository.findAll()).thenReturn(List.of());
        when(libraryResourceRepository.findAll()).thenReturn(List.of());
        when(academicVenueRepository.findAll()).thenReturn(List.of());
        when(vectorRepository.findAll()).thenReturn(List.of());

        // Warm JIT once on small call, then time the full 1,501-entity index build
        embeddingClient.embedLocal256d("warmup academic vector");

        long startMs = System.nanoTime();
        vectorStore.rebuildIndex();
        long elapsedMs = (System.nanoTime() - startMs) / 1_000_000L;

        assertTrue(elapsedMs < 500, "Bulk indexing 1,501 items must finish in < 500ms, took " + elapsedMs + "ms");

        ArgumentCaptor<List<VectorDocument>> savedCaptor = ArgumentCaptor.forClass(List.class);
        verify(vectorRepository, times(1)).saveAll(savedCaptor.capture());
        List<VectorDocument> persistedDocs = savedCaptor.getValue();
        assertEquals(1501, persistedDocs.size());

        VectorStatusDto status = vectorStore.getVectorStatus();
        assertEquals(1501, status.totalVectors());
        assertEquals(256, status.dimension());
        assertEquals(1500, status.countsByEntity().get("PROGRAM"));

        // Second pass with identical SHA-256 content hashes should skip recomputation & save zero dirty rows
        clearInvocations(vectorRepository);
        when(vectorRepository.findAll()).thenReturn(persistedDocs);
        vectorStore.rebuildIndex();
        verify(vectorRepository, never()).saveAll(anyList());
    }

    @Test
    void cosineKnnExcludesSelfAndHybridRrfRescuesSemanticMatchesWhilePreservingExactTitle() {
        University oxford = new University();
        ReflectionTestUtils.setField(oxford, "id", 1L);
        oxford.setName("University of Oxford");
        oxford.setCity("Oxford");
        oxford.setCountry("United Kingdom");
        oxford.setRanking(3);
        oxford.setDescription("Collegiate research university leading AI and humanities.");

        ResearchProject rp1 = new ResearchProject();
        ReflectionTestUtils.setField(rp1, "id", 10L);
        rp1.setTitle("Foundation Neural Representation Lab");
        rp1.setField("Artificial Intelligence");
        rp1.setLab("OxAI Lab");
        rp1.setInstitution("University of Oxford");
        rp1.setTags("neural, deep learning, representation");
        rp1.setDescription("Investigates deep neural representation learning and attention architectures.");
        rp1.setStatus(ResearchProjectStatus.OPEN);

        ResearchProject rp2 = new ResearchProject();
        ReflectionTestUtils.setField(rp2, "id", 11L);
        rp2.setTitle("PyTorch Transformer & LLM Alignment Project");
        rp2.setField("Machine Learning");
        rp2.setLab("NLP Systems Lab");
        rp2.setInstitution("ETH Zurich");
        rp2.setTags("pytorch, llm, transformer");
        rp2.setDescription("Scales transformer pretraining and fine tuning in PyTorch.");
        rp2.setStatus(ResearchProjectStatus.OPEN);

        ResearchProject rp3 = new ResearchProject();
        ReflectionTestUtils.setField(rp3, "id", 12L);
        rp3.setTitle("Monsoon Watershed Arsenic Transport");
        rp3.setField("Hydrology");
        rp3.setLab("Delta Water Lab");
        rp3.setInstitution("BUET");
        rp3.setTags("hydrology, flood, arsenic");
        rp3.setDescription("Models river flood hydrodynamics and groundwater arsenic across delta basins.");
        rp3.setStatus(ResearchProjectStatus.OPEN);

        AcademicVenue venue = new AcademicVenue();
        ReflectionTestUtils.setField(venue, "id", 5L);
        venue.setName("NeurIPS");
        venue.setShortName("NeurIPS");
        venue.setVenueType(VenueType.CONFERENCE);
        venue.setField("Machine Learning");

        when(universityRepository.findAll()).thenReturn(List.of(oxford));
        when(programRepository.findAll()).thenReturn(List.of());
        when(researchProjectRepository.findAll()).thenReturn(List.of(rp1, rp2, rp3));
        when(userRepository.findActiveUsers()).thenReturn(List.of());
        when(facultyProfileRepository.findAll()).thenReturn(List.of());
        when(scholarshipRepository.findAll()).thenReturn(List.of());
        when(fundingCampaignRepository.findAll()).thenReturn(List.of());
        when(libraryResourceRepository.findAll()).thenReturn(List.of());
        when(academicVenueRepository.findAll()).thenReturn(List.of(venue));
        when(vectorRepository.findAll()).thenReturn(List.of());

        vectorStore.rebuildIndex();

        List<SimilarEntityItemDto> neighbors = vectorStore.similarToEntity("RESEARCH", 10L, 4);
        assertFalse(neighbors.isEmpty());
        assertTrue(neighbors.stream().noneMatch(n -> n.entityType().equals("RESEARCH") && n.entityId().equals(10L)),
                "Cosine k-NN must exclude self");
        assertEquals(11L, neighbors.get(0).entityId(), "Closest neighbor to Neural Lab should be PyTorch LLM Lab");
        assertFalse(neighbors.get(0).sharedConcepts().isEmpty());

        DiscoveryService discoveryService = new DiscoveryService(
                new ClassicalMlSearchEngine(),
                universityRepository,
                programRepository,
                researchProjectRepository,
                userRepository,
                facultyProfileRepository,
                learnerProfileRepository,
                savedItemRepository,
                userService,
                scholarshipRepository,
                fundingCampaignRepository,
                vectorStore
        );

        // 1. Exact entity search keeps University of Oxford #1
        DiscoverySearchResponse exactRes = discoveryService.search("University of Oxford", "ALL", 10, 0);
        assertEquals(SemanticVectorStoreService.HYBRID_ENGINE_LABEL, exactRes.engine());
        assertFalse(exactRes.results().isEmpty());
        assertEquals("University of Oxford", exactRes.results().get(0).title());

        // 2. Semantic query "watershed irrigation river" rescues rp3 even where some words are non-overlapping
        DiscoverySearchResponse semRes = discoveryService.search("irrigation groundwater delta", "RESEARCH", 10, 0);
        assertFalse(semRes.results().isEmpty());
        assertEquals(12L, semRes.results().get(0).id());
    }

    @Test
    void kMeansPlusPlusClustersOpportunitiesIntoDistinctLabeledThemes() {
        ResearchProject ai1 = buildOpenProject(1L, "Transformer LLM Pretraining", "AI", "neural, transformer, llm, pytorch");
        ResearchProject ai2 = buildOpenProject(2L, "Deep Neural Representation", "AI", "deep learning, neural, attention");
        ResearchProject hydro1 = buildOpenProject(3L, "Monsoon River Flood Forecasting", "Hydrology", "hydrology, flood, monsoon, watershed");
        ResearchProject hydro2 = buildOpenProject(4L, "Delta Groundwater Arsenic Mapping", "Water", "groundwater, arsenic, water, river");
        FundingCampaign bio1 = new FundingCampaign();
        ReflectionTestUtils.setField(bio1, "id", 5L);
        bio1.setTitle("CRISPR Single-Cell Genomics Assay");
        bio1.setField("Genomics");
        bio1.setInstitution("Oxford");
        bio1.setPublicSummary("CRISPR gene editing and single cell RNA sequencing for oncology biomarkers.");
        bio1.setStatus(FundingCampaignStatus.ACTIVE);

        when(universityRepository.findAll()).thenReturn(List.of());
        when(programRepository.findAll()).thenReturn(List.of());
        when(researchProjectRepository.findAll()).thenReturn(List.of(ai1, ai2, hydro1, hydro2));
        when(userRepository.findActiveUsers()).thenReturn(List.of());
        when(scholarshipRepository.findAll()).thenReturn(List.of());
        when(fundingCampaignRepository.findAll()).thenReturn(List.of(bio1));
        when(libraryResourceRepository.findAll()).thenReturn(List.of());
        when(academicVenueRepository.findAll()).thenReturn(List.of());
        when(vectorRepository.findAll()).thenReturn(List.of());

        KMeansPlusPlusClusterer clusterer = new KMeansPlusPlusClusterer(vectorStore);
        List<ResearchClusterDto> clusters = clusterer.clusterOpportunities(3);

        assertEquals(3, clusters.size());
        int totalMembers = clusters.stream().mapToInt(ResearchClusterDto::memberCount).sum();
        assertEquals(5, totalMembers);
        for (ResearchClusterDto c : clusters) {
            assertNotNull(c.label());
            assertFalse(c.label().isBlank());
            assertFalse(c.topKeywords().isEmpty());
            assertFalse(c.exemplars().isEmpty());
        }
    }

    @Test
    void logisticRegressionEnforcesFreeVsResearcherProWhatIfSimulatorAndGuestFallback() {
        University eth = new University();
        ReflectionTestUtils.setField(eth, "id", 2L);
        eth.setName("ETH Zurich");
        eth.setRanking(7);

        Program mscRobotics = new Program();
        ReflectionTestUtils.setField(mscRobotics, "id", 50L);
        mscRobotics.setName("MSc in Robotics, Systems and Control");
        mscRobotics.setDepartment("Robotics");
        mscRobotics.setType("MSc");
        mscRobotics.setDescription("Autonomous drones, visual SLAM, control theory, and embedded sensors.");
        mscRobotics.setUniversity(eth);

        when(programRepository.findById(50L)).thenReturn(Optional.of(mscRobotics));

        AdmissionLikelihoodModel model = new AdmissionLikelihoodModel(
                vectorStore,
                programRepository,
                scholarshipRepository,
                learnerProfileRepository,
                subscriptionRepository,
                userService
        );

        // 1. Guest evaluation uses baseline medians gracefully
        when(userService.findCurrentUser()).thenReturn(Optional.empty());
        AdmissionReadinessDto guestRes = model.evaluate(
                new AdmissionReadinessRequest("PROGRAM", 50L, null, null, null, null));
        assertTrue(guestRes.probabilityPercent() >= 5 && guestRes.probabilityPercent() <= 97);
        assertEquals(6, guestRes.featureAttributions().size());
        assertTrue(guestRes.whatIfLockedForFree());

        // 2. Free Scholar attempting hypothetical What-If overrides gets baseline + locked flag
        User scholar = new User();
        ReflectionTestUtils.setField(scholar, "id", 101L);
        scholar.setFullName("Nusrat Jahan");
        scholar.setRoles(Set.of(Role.LEARNER));

        LearnerProfile lp = new LearnerProfile();
        lp.setUser(scholar);
        lp.setCgpa("3.42");
        lp.setIeltsScore("6.5");
        lp.setEducationHistory("BSc in Electrical Engineering");
        lp.setProjects("Autonomous UAV SLAM navigation controller");
        lp.setPublications("");

        UserSubscription freeSub = new UserSubscription();
        freeSub.setUser(scholar);
        freeSub.setPlan(SubscriptionPlan.FREE_SCHOLAR);
        freeSub.setActive(true);

        when(userService.findCurrentUser()).thenReturn(Optional.of(scholar));
        when(learnerProfileRepository.findByUser(scholar)).thenReturn(Optional.of(lp));
        when(subscriptionRepository.findByUser(scholar)).thenReturn(Optional.of(freeSub));

        AdmissionReadinessDto freeAttempt = model.evaluate(
                new AdmissionReadinessRequest("PROGRAM", 50L, 3.96, 8.0, 3, 2));
        assertFalse(freeAttempt.whatIfApplied(), "Free Scholar overrides must not be applied");
        assertTrue(freeAttempt.whatIfLockedForFree(), "Free Scholar must receive whatIfLockedForFree = true");
        assertEquals(0, freeAttempt.deltaPercent());
        assertEquals(freeAttempt.baselinePercent(), freeAttempt.probabilityPercent());

        // 3. Researcher Pro subscriber unlocks interactive What-If simulator with positive delta
        UserSubscription proSub = new UserSubscription();
        proSub.setUser(scholar);
        proSub.setPlan(SubscriptionPlan.RESEARCHER_PRO);
        proSub.setActive(true);
        when(subscriptionRepository.findByUser(scholar)).thenReturn(Optional.of(proSub));

        AdmissionReadinessDto proSim = model.evaluate(
                new AdmissionReadinessRequest("PROGRAM", 50L, 3.96, 8.0, 3, 2));
        assertTrue(proSim.whatIfApplied());
        assertFalse(proSim.whatIfLockedForFree());
        assertTrue(proSim.probabilityPercent() > proSim.baselinePercent(),
                "Raising CGPA to 3.96, IELTS to 8.0, +3 pubs should increase probability");
        assertEquals(proSim.probabilityPercent() - proSim.baselinePercent(), proSim.deltaPercent());
    }

    @Test
    void multinomialNaiveBayesClassifiesDisciplinesWithNormalizedPosteriors() {
        AcademicNaiveBayesClassifier classifier = new AcademicNaiveBayesClassifier();

        TextClassificationDto hydro = classifier.classify(new TextClassificationRequest(
                "Monsoon Flood Forecasting & Arsenic Groundwater Modeling",
                "We evaluate river basin watershed hydrology and satellite remote sensing across coastal deltas."
        ));
        assertEquals("Climate, Hydrology & Environmental Engineering", hydro.primaryDiscipline());
        assertEquals(8, hydro.distribution().size());
        int sumPct = hydro.distribution().stream().mapToInt(DisciplineProbabilityDto::probabilityPercent).sum();
        assertEquals(100, sumPct, "Posterior probabilities must sum to 100%");
        assertFalse(hydro.suggestedTags().isEmpty());

        TextClassificationDto scholarshipPost = classifier.classify(new TextClassificationRequest(
                "DAAD & Chevening Fully Funded Stipend Eligibility for NLP Applicants",
                "Looking for fully funded fellowship tuition waiver advice for transformer machine translation research."
        ));
        assertEquals("Artificial Intelligence & Data Science", scholarshipPost.primaryDiscipline());
        assertEquals("Scholarships", scholarshipPost.suggestedCategory());
    }

    private ResearchProject buildOpenProject(Long id, String title, String field, String tags) {
        ResearchProject rp = new ResearchProject();
        ReflectionTestUtils.setField(rp, "id", id);
        rp.setTitle(title);
        rp.setField(field);
        rp.setTags(tags);
        rp.setDescription(title + " " + tags);
        rp.setStatus(ResearchProjectStatus.OPEN);
        return rp;
    }
}
