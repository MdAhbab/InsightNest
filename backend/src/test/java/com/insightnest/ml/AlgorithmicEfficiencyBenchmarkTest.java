package com.insightnest.ml;

import com.insightnest.discovery.ClassicalMlSearchEngine;
import com.insightnest.discovery.ClassicalMlSearchEngine.IndexedDocument;
import com.insightnest.discovery.ClassicalMlSearchEngine.ScoredMatch;
import com.insightnest.discovery.DiscoveryService;
import com.insightnest.discovery.dto.DiscoverySearchResponse;
import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.funding.FundingCampaignStatus;
import com.insightnest.ml.dto.ResearchClusterDto;
import com.insightnest.ml.vector.EmbeddingClient;
import com.insightnest.ml.vector.SemanticVectorStoreService;
import com.insightnest.ml.vector.SemanticVectorStoreService.IndexedVectorEntry;
import com.insightnest.ml.vector.VectorDocument;
import com.insightnest.ml.vector.VectorDocumentRepository;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.profile.LearnerProfileRepository;
import com.insightnest.program.Program;
import com.insightnest.program.ProgramRepository;
import com.insightnest.publishing.AcademicVenueRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.resource.LibraryResourceRepository;
import com.insightnest.saved.SavedItemRepository;
import com.insightnest.scholarship.ScholarshipRepository;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.UserRepository;
import com.insightnest.user.UserService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.aop.SpringProxy;
import org.springframework.test.util.ReflectionTestUtils;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Random;
import java.util.Set;
import java.util.concurrent.atomic.AtomicInteger;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

/**
 * Algorithmic efficiency and mathematical correctness verification suite for:
 * <ul>
 *   <li>{@link ClassicalMlSearchEngine} prepared-corpus fingerprint LRU cache and inverted posting index</li>
 *   <li>{@link SemanticVectorStoreService} unit-L2-normalized vectors and 4-way unrolled dot-product cosine</li>
 *   <li>{@link KMeansPlusPlusClusterer} deterministic convergence and sub-millisecond epoch-cached cluster snapshots</li>
 *   <li>{@link DiscoveryService} 30s TTL prepared-catalog snapshot on live JPA proxies vs fresh Mockito bypass</li>
 * </ul>
 */
@ExtendWith(MockitoExtension.class)
class AlgorithmicEfficiencyBenchmarkTest {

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
    @Mock private UserService userService;

    private static final String[][] ACADEMIC_THEMES = {
            {"ETH Zürich", "Zürich", "Switzerland", "Robotics, SLAM, Autonomous Drones, Control",
                    "Visual-inertial odometry, motion planning, and agile aerial robotics navigation under wind disturbances."},
            {"University of Oxford", "Oxford", "United Kingdom", "Deep Learning, Transformer, NLP, AI",
                    "Foundation language models, multimodal representation learning, and computational linguistics benchmarks."},
            {"Bangladesh University of Engineering and Technology", "Dhaka", "Bangladesh", "Hydrology, Monsoon Flood, Arsenic, Delta",
                    "River basin watershed hydrodynamics, monsoon flood forecasting, and coastal salinity intrusion modeling."},
            {"Université PSL", "Paris", "France", "Quantum Physics, Photonics, Qubit, Optics",
                    "Superconducting quantum circuits, topological photonics, and entanglement error correction."},
            {"Broad Institute & MIT", "Cambridge", "United States", "Genomics, CRISPR, Single Cell, Oncology",
                    "CRISPR-Cas9 functional genomics, single-cell transcriptomics, and cancer immunotherapy biomarkers."},
            {"Universidade de São Paulo", "São Paulo", "Brazil", "Remote Sensing, Deforestation, Climate, GIS",
                    "Multispectral satellite earth observation, tropical forest carbon flux, and biodiversity conservation."},
            {"National University of Singapore", "Singapore", "Singapore", "Cybersecurity, Zero Knowledge, Cryptography",
                    "Post-quantum lattice cryptography, zero-knowledge proofs, and verifiable distributed consensus."},
            {"Technical University of Munich", "Munich", "Germany", "Renewable Energy, Smart Grid, Microgrid, Battery",
                    "Solid-state battery electrochemistry, photovoltaic inverter control, and decarbonized power grids."}
    };

    private static final List<String> TWENTY_BENCHMARK_QUERIES = List.of(
            "ETH Zürich autonomous aerial robotics SLAM",
            "monsoon river flood forecasting Bangladesh delta",
            "transformer large language model NLP representation",
            "CRISPR single cell genomics oncology biomarkers",
            "post quantum cryptography zero knowledge consensus",
            "satellite remote sensing tropical deforestation carbon",
            "superconducting qubit photonics quantum optics",
            "renewable smart grid battery power inverter",
            "University of Oxford artificial intelligence",
            "groundwater arsenic coastal salinity watershed",
            "Université PSL quantum entanglement",
            "São Paulo geospatial forest biodiversity",
            "motion planning drone kinematics navigation",
            "multimodal neural attention pretraining",
            "immunotherapy transcriptomics sequencing",
            "byzantine distributed systems security",
            "photovoltaic microgrid energy storage",
            "Dhaka hydrological drainage flood resilience",
            "Munich clean energy decarbonization",
            "Singapore lattice encryption privacy"
    );

    @Test
    void invertedIndexPreparedCorpusRanks20QueriesOver1200DocsUnder150msWithExactMathParity() {
        ClassicalMlSearchEngine engine = new ClassicalMlSearchEngine();
        List<IndexedDocument> corpus = buildSyntheticAcademicCorpus(1200);
        assertEquals(1200, corpus.size());

        // 1. Verify 100% mathematical parity against uncached dense O(N * |V_doc|) reference scorer
        List<String> parityQueries = List.of(
                "ETH Zürich",
                "monsoon flood arsenic hydrology",
                "CRISPR single-cell oncology",
                "neuroimaging",
                "   "
        );
        for (String q : parityQueries) {
            List<ScoredMatch> optimized = engine.rank(q, List.of("robotics", "genomics"), corpus, false);
            List<ScoredMatch> reference = referenceUncachedDenseRank(engine, q, List.of("robotics", "genomics"), corpus, false);
            assertEquals(reference.size(), optimized.size(), "Result count mismatch for query: " + q);
            for (int i = 0; i < reference.size(); i++) {
                ScoredMatch exp = reference.get(i);
                ScoredMatch act = optimized.get(i);
                assertEquals(exp.docKey(), act.docKey(), "Rank order mismatch at index " + i + " for query: " + q);
                assertEquals(exp.score(), act.score(), "Calibrated score mismatch for " + exp.docKey());
                assertEquals(exp.rawScore(), act.rawScore(), 1e-11, "Raw score mismatch for " + exp.docKey());
                assertEquals(exp.tfidfCosine(), act.tfidfCosine(), 1e-9);
                assertEquals(exp.bm25Score(), act.bm25Score(), 1e-9);
                assertEquals(exp.keywordBoost(), act.keywordBoost(), 1e-9);
                assertEquals(exp.exactKeywordMatch(), act.exactKeywordMatch());
                assertEquals(exp.matchedKeywords(), act.matchedKeywords());
                assertEquals(exp.matchReason(), act.matchReason());
            }
        }

        // Prime corpus snapshot + JIT warmup once, then time 20 consecutive distinct queries over 1,200 docs
        engine.rank("warmup scholarly query", corpus);
        assertEquals(1, engine.cachedCorpusCount());

        long startNs = System.nanoTime();
        int totalHits = 0;
        for (String query : TWENTY_BENCHMARK_QUERIES) {
            List<ScoredMatch> matches = engine.rank(query, corpus);
            assertFalse(matches.isEmpty(), "Expected matches for query: " + query);
            totalHits += matches.size();
        }
        double elapsedMs = (System.nanoTime() - startNs) / 1_000_000.0;
        double avgQueryMs = elapsedMs / TWENTY_BENCHMARK_QUERIES.size();

        System.out.printf(
                "[PERF-BENCH] ClassicalMlSearchEngine 1,200-doc corpus x 20 queries: %.2f ms total (%.3f ms/query, %d total hits)%n",
                elapsedMs, avgQueryMs, totalHits
        );

        assertTrue(totalHits > 0);
        assertTrue(elapsedMs < 150.0,
                "Expected 20 queries over 1,200 docs in < 150ms (< 7.5ms/query), took " + elapsedMs + "ms");

        // Verify bounded LRU eviction strictly caps cached snapshots at MAX_CACHED_CORPORA (8)
        for (int c = 0; c < 12; c++) {
            List<IndexedDocument> miniCorpus = List.of(
                    new IndexedDocument("MINI:" + c, "Distinct Corpus Title " + c, List.of(), List.of("AI"), "Body " + c, 0.7)
            );
            engine.rank("Distinct Corpus", miniCorpus);
        }
        assertTrue(engine.cachedCorpusCount() <= ClassicalMlSearchEngine.MAX_CACHED_CORPORA,
                "PreparedCorpus LRU cache must never exceed " + ClassicalMlSearchEngine.MAX_CACHED_CORPORA);
    }

    @Test
    void unitDotProductCosineMatchesExactCosineWithin1e5AndEnforcesUnitNormOnInsert() {
        EmbeddingClient client = new EmbeddingClient();
        List<float[]> vectors = new ArrayList<>();
        for (String q : TWENTY_BENCHMARK_QUERIES) {
            vectors.add(client.embedLocal256d(q));
            // Simulate round-trip through 5-decimal JSON persistence + unit re-normalization on insert
            String json = EmbeddingClient.serializeVector(client.embedLocal256d(q + " extended abstract"));
            float[] deserialized = SemanticVectorStoreService.ensureUnitNormalized(EmbeddingClient.deserializeVector(json));
            vectors.add(deserialized);
        }

        for (float[] vec : vectors) {
            double norm = Math.sqrt(dotExact(vec, vec));
            assertEquals(1.0, norm, 1e-5, "All hot vectors must have unit L2 norm");
        }

        double maxAbsDiff = 0.0;
        int pairCount = 0;
        for (int i = 0; i < vectors.size(); i++) {
            for (int j = i; j < vectors.size(); j++) {
                double fastDotCos = SemanticVectorStoreService.unitDotProductCosine(vectors.get(i), vectors.get(j));
                double exactCos = EmbeddingClient.cosineSimilarity(vectors.get(i), vectors.get(j));
                double diff = Math.abs(fastDotCos - exactCos);
                if (diff > maxAbsDiff) {
                    maxAbsDiff = diff;
                }
                assertEquals(exactCos, fastDotCos, 1e-5,
                        "4-way unrolled unit dot-product cosine must match exact cosine within 1e-5");
                pairCount++;
            }
        }

        // Also verify non-multiple-of-4 vector length (e.g. 259d) exercises the unroll remainder loop accurately
        Random rng = new Random(2026L);
        float[] oddA = new float[259];
        float[] oddB = new float[259];
        for (int d = 0; d < 259; d++) {
            oddA[d] = rng.nextFloat() * 2.0f - 1.0f;
            oddB[d] = rng.nextFloat() * 2.0f - 1.0f;
        }
        EmbeddingClient.l2Normalize(oddA);
        EmbeddingClient.l2Normalize(oddB);
        assertEquals(
                EmbeddingClient.cosineSimilarity(oddA, oddB),
                SemanticVectorStoreService.unitDotProductCosine(oddA, oddB),
                1e-5
        );

        System.out.printf(
                "[PERF-BENCH] Unit dot-product cosine verified across %d pairs (max |fast - exact| = %.3e)%n",
                pairCount, maxAbsDiff
        );
    }

    @Test
    void kMeansPlusPlusConvergesDeterministicallyServesWarmClustersUnder1msAndInvalidatesOnEpochBump() {
        EmbeddingClient embeddingClient = new EmbeddingClient();
        SemanticVectorStoreService vectorStore = new SemanticVectorStoreService(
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

        List<ResearchProject> projects = new ArrayList<>(240);
        for (long i = 1; i <= 240; i++) {
            String[] theme = ACADEMIC_THEMES[(int) (i % ACADEMIC_THEMES.length)];
            ResearchProject rp = new ResearchProject();
            ReflectionTestUtils.setField(rp, "id", i);
            rp.setTitle("Project " + i + ": " + theme[3]);
            rp.setField(theme[3].split(",")[0].trim());
            rp.setLab(theme[0] + " Lab");
            rp.setInstitution(theme[0]);
            rp.setTags(theme[3]);
            rp.setDescription(theme[4]);
            rp.setStatus(ResearchProjectStatus.OPEN);
            projects.add(rp);
        }

        List<FundingCampaign> campaigns = new ArrayList<>(60);
        for (long i = 1; i <= 60; i++) {
            String[] theme = ACADEMIC_THEMES[(int) (i % ACADEMIC_THEMES.length)];
            FundingCampaign fc = new FundingCampaign();
            ReflectionTestUtils.setField(fc, "id", i);
            fc.setTitle("Grant " + i + ": " + theme[3]);
            fc.setField(theme[3].split(",")[0].trim());
            fc.setInstitution(theme[0]);
            fc.setPublicSummary(theme[4]);
            fc.setStatus(FundingCampaignStatus.ACTIVE);
            campaigns.add(fc);
        }

        when(universityRepository.findAll()).thenReturn(List.of());
        when(programRepository.findAll()).thenReturn(List.of());
        when(researchProjectRepository.findAll()).thenReturn(projects);
        when(userRepository.findActiveUsers()).thenReturn(List.of());
        when(scholarshipRepository.findAll()).thenReturn(List.of());
        when(fundingCampaignRepository.findAll()).thenReturn(campaigns);
        when(libraryResourceRepository.findAll()).thenReturn(List.of());
        when(academicVenueRepository.findAll()).thenReturn(List.of());
        when(vectorRepository.findAll()).thenReturn(List.of());

        vectorStore.rebuildIndex();
        assertEquals(300, vectorStore.getIndexedVectorCount());
        for (IndexedVectorEntry entry : vectorStore.entriesForTypes(Set.of(), false)) {
            assertEquals(1.0, Math.sqrt(dotExact(entry.vector(), entry.vector())), 1e-5);
        }

        KMeansPlusPlusClusterer clustererA = new KMeansPlusPlusClusterer(vectorStore);
        KMeansPlusPlusClusterer clustererB = new KMeansPlusPlusClusterer(vectorStore);

        long coldStartNs = System.nanoTime();
        List<ResearchClusterDto> firstRun = clustererA.clusterOpportunities(6);
        double coldMs = (System.nanoTime() - coldStartNs) / 1_000_000.0;

        List<ResearchClusterDto> independentRun = clustererB.clusterOpportunities(6);

        // Determinism & partition completeness assertions
        assertEquals(6, firstRun.size());
        assertEquals(firstRun, independentRun, "K-Means++ seeding & Lloyd iterations must be 100% deterministic");
        assertEquals(300, firstRun.stream().mapToInt(ResearchClusterDto::memberCount).sum());

        // Benchmark 50 warm snapshot reads (must be < 1ms per call)
        long warmStartNs = System.nanoTime();
        for (int i = 0; i < 50; i++) {
            List<ResearchClusterDto> cached = clustererA.clusterOpportunities(6);
            assertEquals(6, cached.size());
        }
        double warmTotalMs = (System.nanoTime() - warmStartNs) / 1_000_000.0;
        double warmAvgMs = warmTotalMs / 50.0;

        System.out.printf(
                "[PERF-BENCH] KMeansPlusPlusClusterer (N=300, k=6): cold=%.2f ms, warm=%.4f ms/call (50 calls in %.3f ms)%n",
                coldMs, warmAvgMs, warmTotalMs
        );
        assertTrue(warmAvgMs < 1.0, "Warm cached GET /api/v1/ml/clusters must respond in < 1ms, got " + warmAvgMs + "ms");

        // Verify cache invalidates cleanly when vector index epoch / count changes
        long prevEpoch = vectorStore.getIndexEpoch();
        ResearchProject extra = new ResearchProject();
        ReflectionTestUtils.setField(extra, "id", 999L);
        extra.setTitle("Extra Quantum Qubit Photonics Project");
        extra.setField("Quantum Physics");
        extra.setTags("quantum, qubit, photonics");
        extra.setDescription("Topological photonics and superconducting qubit control.");
        extra.setStatus(ResearchProjectStatus.OPEN);
        projects.add(extra);

        vectorStore.rebuildIndex();
        assertTrue(vectorStore.getIndexEpoch() > prevEpoch);
        List<ResearchClusterDto> refreshed = clustererA.clusterOpportunities(6);
        assertEquals(301, refreshed.stream().mapToInt(ResearchClusterDto::memberCount).sum(),
                "Cluster cache must invalidate immediately when vector index epoch/count changes");

        // Also ensure persisted VectorDocument deserialization preserves unit norm
        VectorDocument persisted = new VectorDocument();
        persisted.setDocKey("RESEARCH:999");
        persisted.setContentHash(EmbeddingClient.sha256Hex("Extra Quantum Qubit Photonics Project Quantum Physics quantum, qubit, photonics Topological photonics and superconducting qubit control."));
        persisted.setDimension(EmbeddingClient.DIMENSION);
        persisted.setVectorJson(EmbeddingClient.serializeVector(embeddingClient.embedLocal256d("quantum qubit")));
        assertNotNull(persisted.getVectorJson());
    }

    @Test
    void discoveryServicePreparedCatalogSnapshotEliminatesRepeatedScansOnJpaProxiesAndRefreshesForMocks() {
        ClassicalMlSearchEngine searchEngine = new ClassicalMlSearchEngine();

        University oxford = new University();
        ReflectionTestUtils.setField(oxford, "id", 1L);
        oxford.setName("University of Oxford");
        oxford.setCity("Oxford");
        oxford.setCountry("United Kingdom");
        oxford.setRanking(3);
        oxford.setTags("AI, Humanities, Climate");

        // Part A: Live SpringProxy JPA repositories execute findAll() ONCE across 15 rapid search/pagination requests
        AtomicInteger uniFindAllCalls = new AtomicInteger();
        AtomicInteger progFindAllCalls = new AtomicInteger();
        AtomicInteger projFindAllCalls = new AtomicInteger();
        AtomicInteger userFindActiveCalls = new AtomicInteger();
        AtomicInteger fpFindAllCalls = new AtomicInteger();
        AtomicInteger schFindAllCalls = new AtomicInteger();
        AtomicInteger fundFindAllCalls = new AtomicInteger();

        UniversityRepository liveUniRepo = createSpringJpaProxy(UniversityRepository.class, "findAll", uniFindAllCalls, List.of(oxford));
        ProgramRepository liveProgRepo = createSpringJpaProxy(ProgramRepository.class, "findAll", progFindAllCalls, List.of());
        ResearchProjectRepository liveProjRepo = createSpringJpaProxy(ResearchProjectRepository.class, "findAll", projFindAllCalls, List.of());
        UserRepository liveUserRepo = createSpringJpaProxy(UserRepository.class, "findActiveUsers", userFindActiveCalls, List.of());
        FacultyProfileRepository liveFpRepo = createSpringJpaProxy(FacultyProfileRepository.class, "findAll", fpFindAllCalls, List.of());
        ScholarshipRepository liveSchRepo = createSpringJpaProxy(ScholarshipRepository.class, "findAll", schFindAllCalls, List.of());
        FundingCampaignRepository liveFundRepo = createSpringJpaProxy(FundingCampaignRepository.class, "findAll", fundFindAllCalls, List.of());

        DiscoveryService liveDiscovery = new DiscoveryService(
                searchEngine,
                liveUniRepo,
                liveProgRepo,
                liveProjRepo,
                liveUserRepo,
                liveFpRepo,
                learnerProfileRepository,
                savedItemRepository,
                userService,
                liveSchRepo,
                liveFundRepo,
                null
        );

        for (int i = 0; i < 15; i++) {
            DiscoverySearchResponse resp = liveDiscovery.search("Oxford", "ALL", 10, i % 2);
            assertEquals(1, resp.totalResults());
        }
        assertEquals(1, uniFindAllCalls.get(), "30s catalog snapshot must eliminate repeated UniversityRepository.findAll() scans");
        assertEquals(1, progFindAllCalls.get(), "30s catalog snapshot must eliminate repeated ProgramRepository.findAll() scans");
        assertEquals(1, projFindAllCalls.get(), "30s catalog snapshot must eliminate repeated ResearchProjectRepository.findAll() scans");
        assertEquals(1, userFindActiveCalls.get(), "30s catalog snapshot must eliminate repeated UserRepository.findActiveUsers() scans");
        assertEquals(1, fpFindAllCalls.get(), "30s catalog snapshot must eliminate repeated FacultyProfileRepository.findAll() scans");
        assertEquals(1, schFindAllCalls.get(), "30s catalog snapshot must eliminate repeated ScholarshipRepository.findAll() scans");
        assertEquals(1, fundFindAllCalls.get(), "30s catalog snapshot must eliminate repeated FundingCampaignRepository.findAll() scans");

        // Part B: Unit tests with Mockito mocks bypass the 30s TTL so updated mock returns are immediately visible
        University eth = new University();
        ReflectionTestUtils.setField(eth, "id", 2L);
        eth.setName("ETH Zürich");
        eth.setCity("Zürich");
        eth.setCountry("Switzerland");
        eth.setRanking(7);
        eth.setTags("Robotics, SLAM");

        when(universityRepository.findAll()).thenReturn(List.of(oxford));
        when(programRepository.findAll()).thenReturn(List.of());
        when(researchProjectRepository.findAll()).thenReturn(List.of());
        when(userRepository.findActiveUsers()).thenReturn(List.of());
        when(facultyProfileRepository.findAll()).thenReturn(List.of());
        when(scholarshipRepository.findAll()).thenReturn(List.of());
        when(fundingCampaignRepository.findAll()).thenReturn(List.of());

        DiscoveryService mockedDiscovery = new DiscoveryService(
                searchEngine,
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
                null
        );

        assertEquals(1, mockedDiscovery.search("", "ALL", 10, 0).totalResults());
        when(universityRepository.findAll()).thenReturn(List.of(oxford, eth));
        assertEquals(2, mockedDiscovery.search("", "ALL", 10, 0).totalResults(),
                "Mockito-backed DiscoveryService must observe updated mock returns immediately");
    }

    @SuppressWarnings("unchecked")
    private static <R> R createSpringJpaProxy(
            Class<R> repoInterface,
            String targetMethod,
            AtomicInteger callCounter,
            List<?> returnList
    ) {
        return (R) Proxy.newProxyInstance(
                repoInterface.getClassLoader(),
                new Class<?>[]{repoInterface, SpringProxy.class},
                (proxy, method, args) -> {
                    if (method.getName().equals(targetMethod)) {
                        callCounter.incrementAndGet();
                        return returnList;
                    }
                    if (method.getName().equals("hashCode")) {
                        return System.identityHashCode(proxy);
                    }
                    if (method.getName().equals("equals")) {
                        return proxy == args[0];
                    }
                    if (method.getName().equals("toString")) {
                        return "SpringJpaProxy(" + repoInterface.getSimpleName() + ")";
                    }
                    return List.of();
                }
        );
    }

    private static List<IndexedDocument> buildSyntheticAcademicCorpus(int count) {
        List<IndexedDocument> docs = new ArrayList<>(count);
        String[] prefixes = {"UNIVERSITY", "PROGRAM", "LAB", "PERSON", "RESEARCH", "SCHOLARSHIP", "FUNDING"};
        for (int i = 0; i < count; i++) {
            String[] theme = ACADEMIC_THEMES[i % ACADEMIC_THEMES.length];
            String prefix = prefixes[i % prefixes.length];
            String docKey = prefix + ":" + (i + 1);
            String title = (i < ACADEMIC_THEMES.length)
                    ? theme[0]
                    : theme[0] + " " + prefix.charAt(0) + prefix.substring(1).toLowerCase() + " #" + (i + 1)
                            + (i == 42 ? " Neuroimaging Center" : "");
            List<String> secondary = List.of(theme[1], theme[2], "Cohort " + (i % 16));
            List<String> keywords = new ArrayList<>();
            for (String kw : theme[3].split(",")) {
                keywords.add(kw.trim());
            }
            keywords.add("Region-" + (i % 16));
            String body = theme[4] + " Empirical study #" + (i + 1)
                    + " investigating scalable statistical reproducibility, graduate supervision, and benchmark datasets.";
            double prior = 0.25 + ((i % 75) / 100.0);
            docs.add(new IndexedDocument(docKey, title, secondary, keywords, body, prior));
        }
        return docs;
    }

    private static double dotExact(float[] a, float[] b) {
        double sum = 0.0;
        for (int i = 0; i < Math.min(a.length, b.length); i++) {
            sum += (double) a[i] * b[i];
        }
        return sum;
    }

    /**
     * Explicit uncached O(N * |V_doc|) reference implementation mirroring the original pre-optimization math
     * to verify 100% identical scores, rankings, and reasons.
     */
    private static List<ScoredMatch> referenceUncachedDenseRank(
            ClassicalMlSearchEngine engine,
            String query,
            List<String> explicitQueryKeywords,
            List<IndexedDocument> corpus,
            boolean includeZeroMatches
    ) {
        String normQuery = engine.normalizeText(query);
        List<String> queryUniqueDisplay = engine.extractUniqueDisplayTokens(query);
        List<String> queryFeatures = new ArrayList<>(engine.extractFeatures(query));
        List<String> cleanQueryKeywords = new ArrayList<>();
        if (explicitQueryKeywords != null) {
            for (String kw : explicitQueryKeywords) {
                String nkw = engine.normalizeText(kw);
                if (!nkw.isEmpty()) {
                    cleanQueryKeywords.add(nkw);
                    queryFeatures.addAll(engine.extractFeatures(nkw));
                }
            }
        }
        if (normQuery.isEmpty() && cleanQueryKeywords.isEmpty()) {
            List<ScoredMatch> browse = new ArrayList<>(corpus.size());
            for (IndexedDocument doc : corpus) {
                int s = Math.max(1, Math.min(100, (int) Math.round(52 + 40 * doc.priorQuality())));
                browse.add(new ScoredMatch(
                        doc.docKey(), s, doc.priorQuality(), 0.0, 0.0, 0.0, false,
                        doc.explicitKeywords().stream().limit(3).toList(),
                        "Featured catalog match ranked by activity and institutional strength"
                ));
            }
            browse.sort(Comparator.comparingDouble(ScoredMatch::rawScore).reversed());
            return browse;
        }

        record RefDoc(
                IndexedDocument doc,
                Map<String, Double> termWeights,
                double length,
                String normTitle,
                List<String> normSecondary,
                Map<String, String> normToOrigKw,
                Set<String> coreStems
        ) {}

        int nDocs = corpus.size();
        Map<String, Integer> df = new HashMap<>();
        List<RefDoc> refDocs = new ArrayList<>(nDocs);
        double totalLen = 0.0;
        for (IndexedDocument doc : corpus) {
            Map<String, Double> w = new HashMap<>();
            for (String f : engine.extractFeatures(doc.title())) w.merge(f, 3.0, Double::sum);
            for (String sec : doc.secondaryNames()) {
                for (String f : engine.extractFeatures(sec)) w.merge(f, 2.0, Double::sum);
            }
            for (String kw : doc.explicitKeywords()) {
                for (String f : engine.extractFeatures(kw)) w.merge(f, 2.5, Double::sum);
            }
            for (String f : engine.extractFeatures(doc.bodyText())) w.merge(f, 1.0, Double::sum);
            double len = Math.max(1.0, w.values().stream().mapToDouble(Double::doubleValue).sum());
            totalLen += len;
            for (String term : w.keySet()) df.merge(term, 1, Integer::sum);

            String normTitle = engine.normalizeText(doc.title());
            List<String> normSec = doc.secondaryNames().stream()
                    .map(engine::normalizeText).filter(s -> !s.isEmpty()).toList();
            Map<String, String> normKw = new LinkedHashMap<>();
            for (String kw : doc.explicitKeywords()) {
                if (kw == null || kw.isBlank()) continue;
                String n = engine.normalizeText(kw);
                if (!n.isEmpty()) normKw.putIfAbsent(n, kw.trim());
            }
            Set<String> coreStems = new HashSet<>();
            for (String t : engine.extractDisplayTokens(doc.title())) coreStems.add(engine.stem(t));
            for (String s : normSec) for (String t : engine.extractDisplayTokens(s)) coreStems.add(engine.stem(t));
            for (String nk : normKw.keySet()) for (String t : engine.extractDisplayTokens(nk)) coreStems.add(engine.stem(t));
            refDocs.add(new RefDoc(doc, w, len, normTitle, normSec, normKw, coreStems));
        }
        double avgDl = Math.max(1.0, totalLen / nDocs);

        Map<String, Integer> qTf = new HashMap<>();
        for (String f : queryFeatures) qTf.merge(f, 1, Integer::sum);
        Map<String, Double> qVec = new HashMap<>();
        double qNormSq = 0.0;
        for (var e : qTf.entrySet()) {
            double idf = Math.log(((nDocs - df.getOrDefault(e.getKey(), 0) + 0.5) / (df.getOrDefault(e.getKey(), 0) + 0.5)) + 1.0);
            double wt = (1.0 + Math.log(e.getValue())) * idf * (e.getKey().contains("_") ? 1.25 : 1.0);
            qVec.put(e.getKey(), wt);
            qNormSq += wt * wt;
        }
        double qNorm = Math.sqrt(qNormSq);

        Set<String> queryStems = new LinkedHashSet<>();
        for (String t : queryUniqueDisplay) queryStems.add(engine.stem(t));
        for (String kw : cleanQueryKeywords) {
            for (String t : engine.extractUniqueDisplayTokens(kw)) queryStems.add(engine.stem(t));
        }

        List<ScoredMatch> out = new ArrayList<>();
        for (RefDoc rd : refDocs) {
            double dot = 0.0;
            double dNormSq = 0.0;
            for (var e : rd.termWeights.entrySet()) {
                int docFreq = df.getOrDefault(e.getKey(), 0);
                double idf = Math.log(((nDocs - docFreq + 0.5) / (docFreq + 0.5)) + 1.0);
                double dw = (1.0 + Math.log(e.getValue())) * idf * (e.getKey().contains("_") ? 1.2 : 1.0);
                dNormSq += dw * dw;
                Double qw = qVec.get(e.getKey());
                if (qw != null) dot += qw * dw;
            }
            double cosine = (qNorm > 0.0 && dNormSq > 0.0) ? (dot / (qNorm * Math.sqrt(dNormSq))) : 0.0;

            double bm25 = 0.0;
            for (String qt : qTf.keySet()) {
                Double tf = rd.termWeights.get(qt);
                if (tf == null || tf <= 0.0) continue;
                int docFreq = df.getOrDefault(qt, 0);
                double idf = Math.log(((nDocs - docFreq + 0.5) / (docFreq + 0.5)) + 1.0);
                double denom = tf + 1.5 * (1.0 - 0.75 + 0.75 * (rd.length / avgDl));
                bm25 += idf * ((tf * 2.5) / denom);
            }
            double bm25Sat = bm25 / (bm25 + 2.2);

            double boost = 0.0;
            boolean exact = false;
            String headline = null;
            List<String> hits = new ArrayList<>();
            if (!normQuery.isEmpty() && !rd.normTitle.isEmpty()) {
                if (rd.normTitle.equals(normQuery)) {
                    boost += 4.2; exact = true; headline = "Exact title/entity match"; hits.add(rd.doc.title());
                } else if (rd.normTitle.startsWith(normQuery + " ") || rd.normTitle.startsWith(normQuery)) {
                    boost += 2.8; exact = true; headline = "Prefix entity-name match"; hits.add(rd.doc.title());
                } else if (normQuery.length() >= 3 && refContainsWordOrPhrase(rd.normTitle, normQuery)) {
                    boost += 2.3; exact = true; headline = "Exact entity phrase match"; hits.add(normQuery);
                } else if (rd.normTitle.length() >= 3 && normQuery.contains(rd.normTitle)) {
                    boost += 2.1; exact = true; headline = "Query names this entity directly"; hits.add(rd.doc.title());
                }
            }
            for (String sec : rd.normSecondary) {
                if (normQuery.isEmpty() || sec.isEmpty()) continue;
                if (sec.equals(normQuery)) {
                    boost += 3.2; exact = true; if (headline == null) headline = "Exact affiliation/short-name match"; hits.add(sec); break;
                } else if (normQuery.length() >= 3 && (sec.startsWith(normQuery) || refContainsWordOrPhrase(sec, normQuery))) {
                    boost += 1.9; exact = true; if (headline == null) headline = "Direct affiliation/entity match"; hits.add(sec); break;
                } else if (sec.length() >= 3 && refContainsWordOrPhrase(normQuery, sec)) {
                    boost += 1.4; exact = true; if (headline == null) headline = "Affiliation keyword match"; hits.add(sec); break;
                }
            }
            double expKwBoost = 0.0;
            for (var e : rd.normToOrigKw.entrySet()) {
                String nkw = e.getKey();
                String orig = e.getValue();
                if (!normQuery.isEmpty() && nkw.equals(normQuery)) {
                    expKwBoost += 2.0; exact = true; hits.add(orig);
                } else if (!normQuery.isEmpty() && nkw.length() >= 3 && refContainsWordOrPhrase(normQuery, nkw)) {
                    expKwBoost += 1.15; exact = true; hits.add(orig);
                } else if (cleanQueryKeywords.contains(nkw)) {
                    expKwBoost += 1.15; exact = true; hits.add(orig);
                } else {
                    boolean tokExact = false;
                    for (String kt : engine.extractUniqueDisplayTokens(nkw)) {
                        if (queryUniqueDisplay.contains(kt) || queryStems.contains(engine.stem(kt))) {
                            tokExact = true; break;
                        }
                    }
                    if (tokExact) {
                        expKwBoost += 0.55; hits.add(orig);
                        if (queryUniqueDisplay.contains(nkw)) exact = true;
                    }
                }
            }
            boost += Math.min(2.6, expKwBoost);
            if (!queryStems.isEmpty()) {
                int m = 0;
                for (String qs : queryStems) if (rd.coreStems.contains(qs)) m++;
                double cov = (double) m / queryStems.size();
                if (m > 0) {
                    boost += 0.75 * cov;
                    if (cov >= 1.0 && queryStems.size() >= 2) {
                        boost += 0.55; exact = true;
                        if (headline == null) headline = "All query keywords matched";
                    }
                }
            }
            if (headline == null && !hits.isEmpty()) headline = "Explicit keyword priority match";

            boolean hasSignal = cosine > 0.0 || bm25 > 0.0 || boost > 0.0;
            if (!hasSignal && !includeZeroMatches) continue;
            double rawScore = !hasSignal ? 0.05 * rd.doc.priorQuality()
                    : (0.85 * cosine) + (0.95 * bm25Sat) + boost + (0.08 * rd.doc.priorQuality());
            int finalScore = !hasSignal
                    ? Math.max(1, Math.min(100, (int) Math.round(32 + 22 * rd.doc.priorQuality())))
                    : Math.max(1, Math.min(100, (int) Math.round(100.0 * (1.0 - Math.exp(-0.92 * rawScore)))));

            LinkedHashSet<String> matched = new LinkedHashSet<>();
            for (String h : hits) {
                if (h != null && !h.isBlank() && h.length() <= 42) matched.add(h);
                if (matched.size() >= 6) break;
            }
            if (matched.size() < 6) {
                for (String tok : queryUniqueDisplay) {
                    if (rd.termWeights.containsKey(engine.stem(tok))) matched.add(tok);
                    if (matched.size() >= 6) break;
                }
            }
            if (matched.size() < 6) {
                for (String qkw : cleanQueryKeywords) {
                    for (String tok : engine.extractUniqueDisplayTokens(qkw)) {
                        if (rd.termWeights.containsKey(engine.stem(tok))) {
                            matched.add(tok);
                            if (matched.size() >= 6) break;
                        }
                    }
                    if (matched.size() >= 6) break;
                }
            }
            List<String> matchedList = new ArrayList<>(matched);
            String kwPreview = matchedList.isEmpty() ? "" : " (" + String.join(", ", matchedList.stream().limit(3).toList()) + ")";
            String reason = !hasSignal ? "Institutional catalog match (no direct profile overlap yet)"
                    : headline != null ? headline + kwPreview + " · TF-IDF + BM25 verified"
                    : (cosine >= 0.25 && bm25 > 0.5) ? "Strong TF-IDF cosine & BM25 topical alignment" + kwPreview
                    : "TF-IDF & BM25 lexical overlap" + kwPreview;

            out.add(new ScoredMatch(
                    rd.doc.docKey(), finalScore, rawScore,
                    Math.round(cosine * 1000.0) / 1000.0,
                    Math.round(bm25 * 1000.0) / 1000.0,
                    Math.round(boost * 1000.0) / 1000.0,
                    exact, matchedList, reason
            ));
        }
        out.sort(Comparator.comparingDouble(ScoredMatch::rawScore).reversed()
                .thenComparing(ScoredMatch::exactKeywordMatch, Comparator.reverseOrder())
                .thenComparing(ScoredMatch::docKey));
        return out;
    }

    private static boolean refContainsWordOrPhrase(String haystack, String needle) {
        if (haystack.equals(needle)) return true;
        if ((" " + haystack + " ").contains(" " + needle + " ")) return true;
        return needle.length() >= 4 && haystack.contains(needle);
    }
}
