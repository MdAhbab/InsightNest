package com.insightnest.discovery;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

class ClassicalMlSearchEngineTest {

    private ClassicalMlSearchEngine engine;

    @BeforeEach
    void setUp() {
        engine = new ClassicalMlSearchEngine();
    }

    @Test
    void preprocessingNormalizesFiltersStopWordsAndStems() {
        List<String> display = engine.extractDisplayTokens("The Machine-Learning & Climate Modeling at Oxford!");
        assertEquals(List.of("machine", "learning", "climate", "modeling", "oxford"), display);

        // Stemming aligns morphological variants
        assertEquals(engine.stem("universities"), engine.stem("university"));
        assertEquals(engine.stem("modeling"), engine.stem("modeled"));
        assertEquals(engine.stem("robotics"), engine.stem("robotic"));
        // Short academic acronyms stay protected
        assertEquals("ai", engine.stem("ai"));
        assertEquals("nlp", engine.stem("nlp"));

        // Features include unigrams and adjacent bigrams
        List<String> features = engine.extractFeatures("machine learning models");
        assertTrue(features.stream().anyMatch(f -> f.contains("_")), "Expected bigram features");
    }

    @Test
    void exactEntityNameMatchAlwaysRanksFirstWithPriorityBoost() {
        List<ClassicalMlSearchEngine.IndexedDocument> corpus = List.of(
                new ClassicalMlSearchEngine.IndexedDocument(
                        "UNI:1",
                        "University of Oxford",
                        List.of("Oxford", "United Kingdom"),
                        List.of("Climate Science", "AI", "Humanities"),
                        "Historic research university in Oxford with major computational labs.",
                        0.9
                ),
                new ClassicalMlSearchEngine.IndexedDocument(
                        "RES:2",
                        "Oxford-style Debate Corpus for NLP Benchmarks",
                        List.of("Stanford NLP Lab", "Stanford University"),
                        List.of("NLP", "Dialogue", "Debate"),
                        "This paper evaluates oxford debate transcripts across large language models and benchmarks oxford rhetoric.",
                        0.8
                ),
                new ClassicalMlSearchEngine.IndexedDocument(
                        "UNI:3",
                        "ETH Zurich",
                        List.of("Zurich", "Switzerland"),
                        List.of("Robotics", "Machine Learning"),
                        "Swiss federal institute focused on robotics and autonomous systems.",
                        0.95
                )
        );

        List<ClassicalMlSearchEngine.ScoredMatch> results = engine.rank("University of Oxford", corpus);

        assertFalse(results.isEmpty());
        assertEquals("UNI:1", results.get(0).docKey());
        assertTrue(results.get(0).exactKeywordMatch());
        assertTrue(results.get(0).score() >= 90, "Exact entity match should score >= 90, got " + results.get(0).score());
        assertTrue(results.get(0).rawScore() > results.get(1).rawScore());
    }

    @Test
    void explicitKeywordPriorityOutranksIncidentalBodyMentions() {
        List<ClassicalMlSearchEngine.IndexedDocument> corpus = List.of(
                new ClassicalMlSearchEngine.IndexedDocument(
                        "LAB:1",
                        "Autonomous Aerial Robotics Lab",
                        List.of("ETH Zurich", "Dr. Elena Vance"),
                        List.of("SLAM", "Robotics", "Drones", "Motion Planning"),
                        "Builds agile autonomous drones using visual-inertial SLAM.",
                        0.7
                ),
                new ClassicalMlSearchEngine.IndexedDocument(
                        "RES:2",
                        "Policy Governance in Municipal Transit",
                        List.of("Urban Center"),
                        List.of("Transit", "Governance", "Policy"),
                        "Brief mention of future robotics regulation and urban infrastructure budgets.",
                        0.7
                ),
                new ClassicalMlSearchEngine.IndexedDocument(
                        "RES:3",
                        "Marine Microplastic Sampling Protocol",
                        List.of("Ocean Institute"),
                        List.of("Oceanography", "Ecology"),
                        "Coastal water collection and laboratory filtration protocols.",
                        0.7
                )
        );

        List<ClassicalMlSearchEngine.ScoredMatch> results = engine.rank("SLAM robotics", corpus);

        assertFalse(results.isEmpty());
        assertEquals("LAB:1", results.get(0).docKey());
        assertTrue(results.get(0).exactKeywordMatch());
        assertFalse(results.get(0).matchedKeywords().isEmpty());
        // Completely unrelated document is filtered out
        assertTrue(results.stream().noneMatch(r -> r.docKey().equals("RES:3")));
    }

    @Test
    void tfidfAndBm25RankSemanticallyRelevantDocumentsEvenWithStemmedVariants() {
        List<ClassicalMlSearchEngine.IndexedDocument> corpus = List.of(
                new ClassicalMlSearchEngine.IndexedDocument(
                        "DOC:CLIMATE",
                        "Satellite Deforestation Tracking in Tropical Basins",
                        List.of("Earth Observation Lab"),
                        List.of("Remote Sensing", "Geospatial", "Forestry"),
                        "Uses multispectral satellite imagery and geospatial algorithms to forecast tropical deforestation.",
                        0.6
                ),
                new ClassicalMlSearchEngine.IndexedDocument(
                        "DOC:HEALTH",
                        "Clinical Triage Models for Emergency Departments",
                        List.of("Digital Health Group"),
                        List.of("Clinical AI", "Epidemiology", "EHR"),
                        "Predicts patient deterioration using longitudinal electronic health records.",
                        0.6
                ),
                new ClassicalMlSearchEngine.IndexedDocument(
                        "DOC:CRYPTO",
                        "Consensus Protocols in Byzantine Distributed Ledgers",
                        List.of("Systems Group"),
                        List.of("Distributed Systems", "Security"),
                        "Analyzes fault-tolerant state machine replication under asynchronous networks.",
                        0.6
                )
        );

        List<ClassicalMlSearchEngine.ScoredMatch> results = engine.rank("forecasting forested satellite imagery", corpus);

        assertFalse(results.isEmpty());
        assertEquals("DOC:CLIMATE", results.get(0).docKey());
        assertTrue(results.get(0).tfidfCosine() > 0.0);
        assertTrue(results.get(0).bm25Score() > 0.0);
        assertTrue(results.get(0).score() > 0 && results.get(0).score() <= 100);
    }

    @Test
    void emptyQueryReturnsFeaturedBrowseOrderByPrior() {
        List<ClassicalMlSearchEngine.IndexedDocument> corpus = List.of(
                new ClassicalMlSearchEngine.IndexedDocument("LOW", "Small Lab", List.of(), List.of("Physics"), "Desc", 0.2),
                new ClassicalMlSearchEngine.IndexedDocument("HIGH", "Flagship University", List.of(), List.of("AI"), "Desc", 0.95)
        );

        List<ClassicalMlSearchEngine.ScoredMatch> results = engine.rank("   ", corpus);

        assertEquals(2, results.size());
        assertEquals("HIGH", results.get(0).docKey());
        assertFalse(results.get(0).exactKeywordMatch());
    }

    @Test
    void handlesPunctuationOnlyQueryEmptyCorpusAndNullFieldsSafely() {
        assertTrue(engine.rank("climate", List.of()).isEmpty());

        List<ClassicalMlSearchEngine.IndexedDocument> sparseCorpus = List.of(
                new ClassicalMlSearchEngine.IndexedDocument("NULLS", null, null, null, null, 0.5),
                new ClassicalMlSearchEngine.IndexedDocument("NORMAL", "Cambridge AI Lab", List.of("Cambridge"), List.of("AI"), "Research", 0.8)
        );

        List<ClassicalMlSearchEngine.ScoredMatch> punctResults = engine.rank("!!! ??? --- ///", sparseCorpus);
        assertEquals(2, punctResults.size());
        assertEquals("NORMAL", punctResults.get(0).docKey());
    }

    @Test
    void matchesUniversityHandlesMultiSentenceBiosWithDuplicateWords() {
        DiscoveryService service = new DiscoveryService(
                engine, null, null, null, null, null, null, null, null
        );
        String multiSentenceBio = "Professor of Machine Learning at the Oxford Internet Institute. "
                + "Leads the Climate and AI group and the Ethics of Autonomous Systems seminar at Oxford.";

        assertTrue(service.matchesUniversity(multiSentenceBio, "University of Oxford"));
        assertFalse(service.matchesUniversity(multiSentenceBio, "University of Cambridge"));
        assertFalse(service.matchesUniversity("The university of the future and the institute of science", "University of Oxford"));
    }
}
