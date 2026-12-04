package com.insightnest.ml.vector;

import com.insightnest.funding.FundingCampaign;
import com.insightnest.funding.FundingCampaignRepository;
import com.insightnest.funding.FundingCampaignStatus;
import com.insightnest.ml.dto.SimilarEntityItemDto;
import com.insightnest.ml.dto.VectorStatusDto;
import com.insightnest.profile.FacultyProfile;
import com.insightnest.profile.FacultyProfileRepository;
import com.insightnest.program.Program;
import com.insightnest.program.ProgramRepository;
import com.insightnest.publishing.AcademicVenue;
import com.insightnest.publishing.AcademicVenueRepository;
import com.insightnest.research.ResearchProject;
import com.insightnest.research.ResearchProjectRepository;
import com.insightnest.research.ResearchProjectStatus;
import com.insightnest.resource.LibraryResource;
import com.insightnest.resource.LibraryResourceRepository;
import com.insightnest.scholarship.Scholarship;
import com.insightnest.scholarship.ScholarshipRepository;
import com.insightnest.university.University;
import com.insightnest.university.UniversityRepository;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Collectors;

/**
 * MySQL-persisted Embedded Vector Store + In-Memory Hot Cosine Index over all 8 catalog
 * entity types ({@code UNIVERSITY}, {@code PROGRAM}, {@code FACULTY}, {@code RESEARCH},
 * {@code SCHOLARSHIP}, {@code FUNDING}, {@code RESOURCE}, {@code VENUE}), with SHA-256
 * content-hash deduplication, batched {@code saveAll} persistence, Cosine {@code k-NN},
 * and Reciprocal Rank Fusion ({@code RRF}, {@code k = 60}).
 */
@Service
public class SemanticVectorStoreService {

    private static final Logger log = LoggerFactory.getLogger(SemanticVectorStoreService.class);

    public static final String HYBRID_ENGINE_LABEL = "Hybrid Vector DB (256d) + BM25/TF-IDF (RRF)";
    public static final int RRF_K = 60;

    public static final List<String> CANONICAL_ENTITY_TYPES = List.of(
            "UNIVERSITY", "PROGRAM", "FACULTY", "RESEARCH",
            "SCHOLARSHIP", "FUNDING", "RESOURCE", "VENUE"
    );

    public record IndexedVectorEntry(
            String docKey,
            String entityType,
            Long entityId,
            String title,
            String subtitle,
            String route,
            List<String> keywords,
            String provider,
            float[] vector,
            boolean activeForClustering
    ) {
    }

    public record VectorSearchHit(
            IndexedVectorEntry entry,
            double cosineSimilarity,
            int matchPercent,
            List<String> sharedConcepts
    ) {
    }

    private record CatalogSeedItem(
            String docKey,
            String entityType,
            Long entityId,
            String title,
            String subtitle,
            String route,
            List<String> keywords,
            String searchableText,
            boolean activeForClustering
    ) {
    }

    private final VectorDocumentRepository vectorRepository;
    private final EmbeddingClient embeddingClient;
    private final UniversityRepository universityRepository;
    private final ProgramRepository programRepository;
    private final UserRepository userRepository;
    private final FacultyProfileRepository facultyProfileRepository;
    private final ResearchProjectRepository researchProjectRepository;
    private final ScholarshipRepository scholarshipRepository;
    private final FundingCampaignRepository fundingCampaignRepository;
    private final LibraryResourceRepository libraryResourceRepository;
    private final AcademicVenueRepository academicVenueRepository;

    private final ConcurrentHashMap<String, IndexedVectorEntry> hotIndex = new ConcurrentHashMap<>();
    private final AtomicLong indexEpoch = new AtomicLong(0L);
    private final Object indexLock = new Object();
    private volatile Instant lastIndexedAt;

    public SemanticVectorStoreService(
            VectorDocumentRepository vectorRepository,
            EmbeddingClient embeddingClient,
            UniversityRepository universityRepository,
            ProgramRepository programRepository,
            UserRepository userRepository,
            FacultyProfileRepository facultyProfileRepository,
            ResearchProjectRepository researchProjectRepository,
            ScholarshipRepository scholarshipRepository,
            FundingCampaignRepository fundingCampaignRepository,
            LibraryResourceRepository libraryResourceRepository,
            AcademicVenueRepository academicVenueRepository
    ) {
        this.vectorRepository = vectorRepository;
        this.embeddingClient = embeddingClient != null ? embeddingClient : new EmbeddingClient();
        this.universityRepository = universityRepository;
        this.programRepository = programRepository;
        this.userRepository = userRepository;
        this.facultyProfileRepository = facultyProfileRepository;
        this.researchProjectRepository = researchProjectRepository;
        this.scholarshipRepository = scholarshipRepository;
        this.fundingCampaignRepository = fundingCampaignRepository;
        this.libraryResourceRepository = libraryResourceRepository;
        this.academicVenueRepository = academicVenueRepository;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void onApplicationReady() {
        try {
            long startNs = System.nanoTime();
            rebuildIndex();
            long elapsedMs = (System.nanoTime() - startNs) / 1_000_000L;
            log.info("SemanticVectorStore indexed {} catalog vectors (256d) in {} ms", hotIndex.size(), elapsedMs);
        } catch (Exception ex) {
            log.warn("Deferred startup vector indexing skipped ({}); will lazy-index on demand.", ex.getMessage());
        }
    }

    public void ensureIndexed() {
        if (!hotIndex.isEmpty()) {
            return;
        }
        synchronized (indexLock) {
            if (hotIndex.isEmpty()) {
                rebuildIndex();
            }
        }
    }

    /**
     * Bulk-indexes all 8 entity types using fast in-memory {@code local-semantic-256d} vectors,
     * skipping unchanged items via SHA-256 {@code contentHash} and persisting dirty rows in a
     * single batched {@code saveAll} call (< 500ms for 1,500+ items).
     */
    @Transactional
    public void rebuildIndex() {
        synchronized (indexLock) {
            List<CatalogSeedItem> catalogItems = collectCatalogItems();

            Map<String, VectorDocument> existingByKey = new HashMap<>();
            if (vectorRepository != null) {
                for (VectorDocument doc : vectorRepository.findAll()) {
                    if (doc.getDocKey() != null) {
                        existingByKey.put(doc.getDocKey(), doc);
                    }
                }
            }

            List<VectorDocument> dirtyDocs = new ArrayList<>();
            Map<String, IndexedVectorEntry> nextHot = new HashMap<>(Math.max(16, catalogItems.size() * 2));

            for (CatalogSeedItem item : catalogItems) {
                String contentHash = EmbeddingClient.sha256Hex(item.searchableText());
                String keywordsCsv = String.join(", ", item.keywords());
                VectorDocument persisted = existingByKey.get(item.docKey());

                float[] vec;
                String provider;
                if (persisted != null
                        && contentHash.equals(persisted.getContentHash())
                        && persisted.getDimension() == EmbeddingClient.DIMENSION
                        && notBlank(persisted.getVectorJson())) {
                    vec = EmbeddingClient.deserializeVector(persisted.getVectorJson());
                    if (vec.length != EmbeddingClient.DIMENSION) {
                        vec = ensureUnitNormalized(embeddingClient.embedLocal256d(item.searchableText()));
                    } else {
                        vec = ensureUnitNormalized(vec);
                    }
                    provider = notBlank(persisted.getProvider()) ? persisted.getProvider() : EmbeddingClient.LOCAL_PROVIDER;

                    boolean metaChanged = !Objects.equals(truncate(item.title(), 500), persisted.getTitle())
                            || !Objects.equals(truncate(item.subtitle(), 500), persisted.getSubtitle())
                            || !Objects.equals(truncate(item.route(), 255), persisted.getRoute());
                    if (metaChanged) {
                        persisted.setTitle(truncate(item.title(), 500));
                        persisted.setSubtitle(truncate(item.subtitle(), 500));
                        persisted.setRoute(truncate(item.route(), 255));
                        persisted.setKeywordsCsv(keywordsCsv);
                        dirtyDocs.add(persisted);
                    }
                } else {
                    vec = ensureUnitNormalized(embeddingClient.embedLocal256d(item.searchableText()));
                    provider = EmbeddingClient.LOCAL_PROVIDER;

                    if (vectorRepository != null) {
                        VectorDocument doc = persisted != null ? persisted : new VectorDocument();
                        doc.setDocKey(item.docKey());
                        doc.setEntityType(item.entityType());
                        doc.setEntityId(item.entityId());
                        doc.setTitle(truncate(item.title(), 500));
                        doc.setSubtitle(truncate(item.subtitle(), 500));
                        doc.setRoute(truncate(item.route(), 255));
                        doc.setKeywordsCsv(keywordsCsv);
                        doc.setContentHash(contentHash);
                        doc.setProvider(provider);
                        doc.setDimension(EmbeddingClient.DIMENSION);
                        doc.setVectorJson(EmbeddingClient.serializeVector(vec));
                        dirtyDocs.add(doc);
                    }
                }

                nextHot.put(item.docKey(), new IndexedVectorEntry(
                        item.docKey(),
                        item.entityType(),
                        item.entityId(),
                        item.title(),
                        item.subtitle(),
                        item.route(),
                        item.keywords(),
                        provider,
                        vec,
                        item.activeForClustering()
                ));
            }

            if (vectorRepository != null && !dirtyDocs.isEmpty()) {
                vectorRepository.saveAll(dirtyDocs);
            }

            hotIndex.clear();
            hotIndex.putAll(nextHot);
            indexEpoch.incrementAndGet();
            lastIndexedAt = Instant.now();
        }
    }

    public EmbeddingClient getEmbeddingClient() {
        return embeddingClient;
    }

    public long getIndexEpoch() {
        return indexEpoch.get();
    }

    public int getIndexedVectorCount() {
        return hotIndex.size();
    }

    /**
     * Guarantees an in-memory vector has unit L2 norm ({@code ||v||_2 == 1.0}) on insert
     * so hot cosine similarity requires zero {@code Math.sqrt} operations per candidate.
     */
    public static float[] ensureUnitNormalized(float[] vec) {
        if (vec == null || vec.length == 0) {
            float[] fallback = new float[EmbeddingClient.DIMENSION];
            fallback[0] = 1.0f;
            return fallback;
        }
        return EmbeddingClient.l2Normalize(vec);
    }

    /**
     * Tight 4-way loop-unrolled dot-product cosine similarity over unit-L2-normalized vectors
     * with zero {@code Math.sqrt} calls per candidate.
     */
    public static double unitDotProductCosine(float[] a, float[] b) {
        if (a == null || b == null || a.length == 0 || b.length == 0) {
            return 0.0;
        }
        int len = Math.min(a.length, b.length);
        int unrolledLimit = len & ~3;
        double s0 = 0.0;
        double s1 = 0.0;
        double s2 = 0.0;
        double s3 = 0.0;
        int i = 0;
        for (; i < unrolledLimit; i += 4) {
            s0 += (double) a[i] * b[i];
            s1 += (double) a[i + 1] * b[i + 1];
            s2 += (double) a[i + 2] * b[i + 2];
            s3 += (double) a[i + 3] * b[i + 3];
        }
        double dot = (s0 + s1) + (s2 + s3);
        for (; i < len; i++) {
            dot += (double) a[i] * b[i];
        }
        return Math.max(-1.0, Math.min(1.0, dot));
    }

    public double cosineSimilarity(float[] a, float[] b) {
        return unitDotProductCosine(a, b);
    }

    public double hybridRrfScore(Integer lexicalRank, Integer vectorRank) {
        return hybridRrfScore(lexicalRank, vectorRank, RRF_K);
    }

    public double hybridRrfScore(Integer lexicalRank, Integer vectorRank, int k) {
        int safeK = Math.max(1, k);
        double score = 0.0;
        if (lexicalRank != null && lexicalRank > 0) {
            score += 1.0 / (safeK + lexicalRank);
        }
        if (vectorRank != null && vectorRank > 0) {
            score += 1.0 / (safeK + vectorRank);
        }
        return score;
    }

    /**
     * Embeds a query in the 256d {@code local-semantic-256d} vector space (unit-L2-normalized) for hot cosine retrieval.
     */
    public float[] embedQuery256d(String query) {
        return ensureUnitNormalized(embeddingClient.embedLocal256d(query));
    }

    public VectorStatusDto getVectorStatus() {
        ensureIndexed();
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (String type : CANONICAL_ENTITY_TYPES) {
            counts.put(type, 0);
        }
        for (IndexedVectorEntry entry : hotIndex.values()) {
            counts.merge(entry.entityType(), 1, Integer::sum);
        }
        return new VectorStatusDto(
                hotIndex.size(),
                EmbeddingClient.DIMENSION,
                embeddingClient.activeProviderSummary(),
                HYBRID_ENGINE_LABEL,
                counts,
                lastIndexedAt != null ? lastIndexedAt.toString() : null
        );
    }

    public Optional<IndexedVectorEntry> findEntry(String entityType, Long entityId) {
        if (entityType == null || entityId == null) {
            return Optional.empty();
        }
        ensureIndexed();
        String normType = normalizeEntityType(entityType);
        IndexedVectorEntry cached = hotIndex.get(normType + ":" + entityId);
        if (cached != null) {
            return Optional.of(cached);
        }
        return buildAdHocEntry(normType, entityId);
    }

    public Optional<IndexedVectorEntry> findEntryByDocKey(String docKey) {
        if (docKey == null) {
            return Optional.empty();
        }
        ensureIndexed();
        IndexedVectorEntry direct = hotIndex.get(docKey);
        if (direct != null) {
            return Optional.of(direct);
        }
        if (docKey.startsWith("PERSON:")) {
            return Optional.ofNullable(hotIndex.get("FACULTY:" + docKey.substring("PERSON:".length())));
        }
        if (docKey.startsWith("LAB:")) {
            return Optional.ofNullable(hotIndex.get("RESEARCH:" + docKey.substring("LAB:".length())));
        }
        return Optional.empty();
    }

    public List<IndexedVectorEntry> entriesForTypes(Set<String> types, boolean onlyActiveForClustering) {
        ensureIndexed();
        Set<String> normalizedFilter = normalizeTypeSet(types);
        List<IndexedVectorEntry> result = new ArrayList<>();
        for (IndexedVectorEntry entry : hotIndex.values()) {
            if (!normalizedFilter.isEmpty() && !normalizedFilter.contains(entry.entityType())) {
                continue;
            }
            if (onlyActiveForClustering && !entry.activeForClustering()) {
                continue;
            }
            result.add(entry);
        }
        result.sort(Comparator.comparing(IndexedVectorEntry::docKey));
        return result;
    }

    /**
     * Dense Cosine {@code k-NN} retrieval across the specified entity types (or all 8 types when empty/null).
     */
    public List<VectorSearchHit> knnSearch(String query, Set<String> types, int topK) {
        ensureIndexed();
        int limit = Math.max(1, Math.min(100, topK));
        float[] queryVec = embedQuery256d(query);
        Set<String> normalizedFilter = normalizeTypeSet(types);

        record RawHit(IndexedVectorEntry entry, double rawCos, double roundedCos) {
        }
        List<RawHit> candidates = new ArrayList<>();
        for (IndexedVectorEntry entry : hotIndex.values()) {
            if (!normalizedFilter.isEmpty() && !normalizedFilter.contains(entry.entityType())) {
                continue;
            }
            double cos = unitDotProductCosine(queryVec, entry.vector());
            if (cos <= 0.01) {
                continue;
            }
            candidates.add(new RawHit(entry, cos, round4(cos)));
        }

        candidates.sort(Comparator
                .comparingDouble(RawHit::roundedCos).reversed()
                .thenComparing(h -> h.entry().docKey()));

        int take = Math.min(limit, candidates.size());
        List<VectorSearchHit> topHits = new ArrayList<>(take);
        for (int i = 0; i < take; i++) {
            RawHit rh = candidates.get(i);
            topHits.add(new VectorSearchHit(
                    rh.entry(),
                    rh.roundedCos(),
                    calibrateSimilarityPercent(rh.rawCos()),
                    buildSharedConcepts(queryVec, List.of(), rh.entry())
            ));
        }
        return topHits;
    }

    /**
     * Cosine {@code k-NN} neighbors for a given entity, strictly excluding self.
     */
    public List<SimilarEntityItemDto> similarToEntity(String entityType, Long entityId, int limit) {
        if (entityType == null || entityId == null) {
            return List.of();
        }
        ensureIndexed();
        int safeLimit = Math.max(1, Math.min(24, limit));
        String normType = normalizeEntityType(entityType);

        Optional<IndexedVectorEntry> anchorOpt = findEntry(normType, entityId);
        if (anchorOpt.isEmpty()) {
            return List.of();
        }
        IndexedVectorEntry anchor = anchorOpt.get();

        List<SimilarEntityItemDto> sameTypeCandidates = scoreNeighbors(anchor, normType, entityId, true, safeLimit);
        if (sameTypeCandidates.size() >= safeLimit) {
            return sameTypeCandidates.subList(0, safeLimit);
        }

        List<SimilarEntityItemDto> combined = new ArrayList<>(sameTypeCandidates);
        Set<String> seenKeys = combined.stream()
                .map(d -> d.entityType() + ":" + d.entityId())
                .collect(Collectors.toSet());
        for (SimilarEntityItemDto cross : scoreNeighbors(anchor, normType, entityId, false, safeLimit)) {
            if (seenKeys.add(cross.entityType() + ":" + cross.entityId())) {
                combined.add(cross);
                if (combined.size() >= safeLimit) {
                    break;
                }
            }
        }
        return combined;
    }

    private List<SimilarEntityItemDto> scoreNeighbors(
            IndexedVectorEntry anchor,
            String normType,
            Long excludeId,
            boolean sameTypeOnly,
            int maxResults
    ) {
        record RawNeighbor(IndexedVectorEntry candidate, double rawCos, double roundedCos) {
        }
        List<RawNeighbor> rawList = new ArrayList<>();
        for (IndexedVectorEntry candidate : hotIndex.values()) {
            if (candidate.entityType().equals(normType) && Objects.equals(candidate.entityId(), excludeId)) {
                continue;
            }
            if (sameTypeOnly && !candidate.entityType().equals(normType)) {
                continue;
            }
            if (!sameTypeOnly && candidate.entityType().equals(normType)) {
                continue;
            }
            double cos = unitDotProductCosine(anchor.vector(), candidate.vector());
            if (cos <= 0.0) {
                continue;
            }
            rawList.add(new RawNeighbor(candidate, cos, round4(cos)));
        }
        rawList.sort(Comparator
                .comparingDouble(RawNeighbor::roundedCos).reversed()
                .thenComparing(n -> n.candidate().entityId()));

        int take = Math.min(maxResults, rawList.size());
        List<SimilarEntityItemDto> list = new ArrayList<>(take);
        for (int i = 0; i < take; i++) {
            RawNeighbor rn = rawList.get(i);
            IndexedVectorEntry candidate = rn.candidate();
            List<String> sharedConcepts = buildSharedConcepts(anchor.vector(), anchor.keywords(), candidate);
            list.add(new SimilarEntityItemDto(
                    candidate.entityType(),
                    candidate.entityId(),
                    candidate.title(),
                    candidate.subtitle(),
                    rn.roundedCos(),
                    calibrateSimilarityPercent(rn.rawCos()),
                    sharedConcepts,
                    candidate.route()
            ));
        }
        return list;
    }

    private List<String> buildSharedConcepts(
            float[] anchorVec,
            List<String> anchorKeywords,
            IndexedVectorEntry candidate
    ) {
        LinkedHashSet<String> shared = new LinkedHashSet<>();

        if (anchorKeywords != null && !anchorKeywords.isEmpty() && candidate.keywords() != null) {
            Set<String> candNorm = candidate.keywords().stream()
                    .map(EmbeddingClient::normalize)
                    .filter(s -> !s.isEmpty())
                    .collect(Collectors.toSet());
            for (String kw : anchorKeywords) {
                String n = EmbeddingClient.normalize(kw);
                if (!n.isEmpty() && candNorm.contains(n)) {
                    shared.add(kw.trim());
                    if (shared.size() >= 3) break;
                }
            }
        }

        for (String concept : embeddingClient.sharedConceptLabels(anchorVec, candidate.vector(), 3)) {
            if (shared.size() >= 4) break;
            shared.add(concept);
        }

        if (shared.isEmpty() && candidate.keywords() != null) {
            for (String kw : candidate.keywords()) {
                if (notBlank(kw)) {
                    shared.add(kw.trim());
                    if (shared.size() >= 3) break;
                }
            }
        }
        return new ArrayList<>(shared);
    }

    public static int calibrateSimilarityPercent(double cosine) {
        double clamped = Math.max(0.0, Math.min(1.0, cosine));
        int pct = (int) Math.round(38.0 + 60.0 * Math.pow(clamped, 0.72));
        return Math.max(1, Math.min(99, pct));
    }

    public static String normalizeEntityType(String raw) {
        if (raw == null) return "";
        String upper = raw.trim().toUpperCase(Locale.ROOT);
        return switch (upper) {
            case "PERSON", "PROFESSOR" -> "FACULTY";
            case "LAB", "RESEARCH_PROJECT" -> "RESEARCH";
            case "FUNDING_CAMPAIGN", "GRANT" -> "FUNDING";
            case "LIBRARY_RESOURCE", "PAPER" -> "RESOURCE";
            case "ACADEMIC_VENUE", "JOURNAL" -> "VENUE";
            default -> upper;
        };
    }

    private Set<String> normalizeTypeSet(Set<String> rawTypes) {
        if (rawTypes == null || rawTypes.isEmpty()) {
            return Set.of();
        }
        return rawTypes.stream()
                .filter(Objects::nonNull)
                .map(SemanticVectorStoreService::normalizeEntityType)
                .filter(s -> !s.isEmpty() && !"ALL".equals(s))
                .collect(Collectors.toSet());
    }

    private List<CatalogSeedItem> collectCatalogItems() {
        List<CatalogSeedItem> items = new ArrayList<>();

        List<Program> programs = programRepository != null
                ? programRepository.findAll().stream().filter(p -> !p.isArchived()).toList()
                : List.of();
        Map<Long, List<Program>> programsByUniId = new HashMap<>();
        for (Program p : programs) {
            if (p.getUniversity() != null && p.getUniversity().getId() != null) {
                programsByUniId.computeIfAbsent(p.getUniversity().getId(), k -> new ArrayList<>()).add(p);
            }
        }

        // 1. UNIVERSITY
        if (universityRepository != null) {
            for (University u : universityRepository.findAll()) {
                if (u.isArchived() || u.getId() == null) continue;
                List<Program> uniProgs = programsByUniId.getOrDefault(u.getId(), List.of());
                List<String> kws = new ArrayList<>(splitTokens(u.getTags()));
                kws.addAll(splitTokens(u.getDepartments()));
                for (Program p : uniProgs) {
                    if (notBlank(p.getDepartment())) kws.add(p.getDepartment().trim());
                }
                String location = joinNonBlank(", ", u.getCity(), u.getCountry());
                String subtitle = joinNonBlank(" · ",
                        location,
                        u.getRanking() != null ? "World Rank #" + u.getRanking() : null);
                String text = joinNonBlank(" ",
                        u.getName(), location, u.getTags(), u.getDepartments(), u.getDescription());
                items.add(new CatalogSeedItem(
                        "UNIVERSITY:" + u.getId(),
                        "UNIVERSITY",
                        u.getId(),
                        u.getName(),
                        subtitle.isBlank() ? "Research University" : subtitle,
                        "#/universities/" + u.getId(),
                        dedupeLimit(kws, 12),
                        text,
                        false
                ));
            }
        }

        // 2. PROGRAM
        for (Program p : programs) {
            if (p.getId() == null) continue;
            University u = p.getUniversity();
            String uniName = u != null ? u.getName() : null;
            String country = u != null ? u.getCountry() : null;
            List<String> kws = new ArrayList<>();
            if (notBlank(p.getDepartment())) kws.add(p.getDepartment().trim());
            if (notBlank(p.getType())) kws.add(p.getType().trim());
            if (notBlank(country)) kws.add(country.trim());
            String subtitle = joinNonBlank(" · ", p.getType(), uniName, p.getDepartment());
            String text = joinNonBlank(" ",
                    p.getName(), p.getType(), p.getDepartment(), uniName, country, p.getDescription(), p.getTuition());
            items.add(new CatalogSeedItem(
                    "PROGRAM:" + p.getId(),
                    "PROGRAM",
                    p.getId(),
                    p.getName(),
                    subtitle.isBlank() ? "Graduate Programme" : subtitle,
                    "#/programs/" + p.getId(),
                    dedupeLimit(kws, 10),
                    text,
                    true
            ));
        }

        // 3. RESEARCH & preparation for FACULTY
        List<ResearchProject> projects = researchProjectRepository != null
                ? researchProjectRepository.findAll().stream()
                        .filter(r -> r.getStatus() != ResearchProjectStatus.ARCHIVED)
                        .toList()
                : List.of();
        Map<Long, List<ResearchProject>> projectsByPi = new HashMap<>();
        for (ResearchProject rp : projects) {
            if (rp.getId() == null) continue;
            if (rp.getCreatedBy() != null && rp.getCreatedBy().getId() != null) {
                projectsByPi.computeIfAbsent(rp.getCreatedBy().getId(), k -> new ArrayList<>()).add(rp);
            }
            List<String> kws = new ArrayList<>();
            if (notBlank(rp.getField())) kws.add(rp.getField().trim());
            kws.addAll(splitTokens(rp.getTags()));
            kws.addAll(splitTokens(rp.getRequiredSkills()));
            String subtitle = joinNonBlank(" · ", rp.getField(), rp.getLab(), rp.getInstitution());
            String text = joinNonBlank(" ",
                    rp.getTitle(), rp.getField(), rp.getLab(), rp.getInstitution(),
                    rp.getTags(), rp.getRequiredSkills(), rp.getDescription());
            items.add(new CatalogSeedItem(
                    "RESEARCH:" + rp.getId(),
                    "RESEARCH",
                    rp.getId(),
                    rp.getTitle(),
                    subtitle.isBlank() ? "Research Project" : subtitle,
                    "#/research/" + rp.getId(),
                    dedupeLimit(kws, 12),
                    text,
                    rp.getStatus() == ResearchProjectStatus.OPEN
            ));
        }

        // 4. FACULTY
        if (userRepository != null) {
            Map<Long, FacultyProfile> fpByUserId = new HashMap<>();
            if (facultyProfileRepository != null) {
                for (FacultyProfile fp : facultyProfileRepository.findAll()) {
                    if (fp.getUser() != null && fp.getUser().getId() != null) {
                        fpByUserId.put(fp.getUser().getId(), fp);
                    }
                }
            }
            for (User u : userRepository.findActiveUsers()) {
                if (u.getId() == null || u.getRoles() == null || !u.getRoles().contains(Role.FACULTY)) {
                    continue;
                }
                FacultyProfile fp = fpByUserId.get(u.getId());
                List<ResearchProject> own = projectsByPi.getOrDefault(u.getId(), List.of());
                String dept = fp != null ? fp.getDepartment() : null;
                String inst = own.stream().map(ResearchProject::getInstitution).filter(this::notBlank).findFirst().orElse(null);
                String lab = own.stream().map(ResearchProject::getLab).filter(this::notBlank).findFirst().orElse(null);

                List<String> kws = new ArrayList<>();
                if (fp != null) {
                    kws.addAll(splitTokens(fp.getExpertise()));
                    kws.addAll(splitTokens(fp.getResearchInterests()));
                }
                for (ResearchProject rp : own) {
                    if (notBlank(rp.getField())) kws.add(rp.getField().trim());
                    kws.addAll(splitTokens(rp.getTags()));
                }

                StringBuilder body = new StringBuilder();
                appendSpace(body, u.getFullName());
                appendSpace(body, dept);
                appendSpace(body, inst);
                appendSpace(body, lab);
                if (fp != null) {
                    appendSpace(body, fp.getExpertise());
                    appendSpace(body, fp.getResearchInterests());
                    appendSpace(body, fp.getBio());
                    appendSpace(body, fp.getPublications());
                }
                for (ResearchProject rp : own) {
                    appendSpace(body, rp.getTitle());
                    appendSpace(body, rp.getDescription());
                }

                String subtitle = joinNonBlank(" · ",
                        notBlank(dept) ? dept : "Faculty Researcher",
                        inst,
                        lab);
                items.add(new CatalogSeedItem(
                        "FACULTY:" + u.getId(),
                        "FACULTY",
                        u.getId(),
                        u.getFullName(),
                        subtitle.isBlank() ? "Faculty Principal Investigator" : subtitle,
                        "#/faculty/" + u.getId(),
                        dedupeLimit(kws, 12),
                        body.toString(),
                        false
                ));
            }
        }

        // 5. SCHOLARSHIP
        if (scholarshipRepository != null) {
            for (Scholarship sc : scholarshipRepository.findAll()) {
                if (sc.isArchived() || sc.getId() == null) continue;
                List<String> kws = new ArrayList<>();
                if (notBlank(sc.getLevel())) kws.add(sc.getLevel().trim());
                if (notBlank(sc.getRegion())) kws.add(sc.getRegion().trim());
                if (notBlank(sc.getFunder())) kws.add(sc.getFunder().trim());
                String subtitle = joinNonBlank(" · ", sc.getFunder(), sc.getLevel(), sc.getRegion());
                String text = joinNonBlank(" ",
                        sc.getTitle(), sc.getFunder(), sc.getLevel(), sc.getRegion(),
                        sc.getDescription(), sc.getEligibility(), "scholarship fellowship stipend funding");
                items.add(new CatalogSeedItem(
                        "SCHOLARSHIP:" + sc.getId(),
                        "SCHOLARSHIP",
                        sc.getId(),
                        sc.getTitle(),
                        subtitle.isBlank() ? "Academic Scholarship" : subtitle,
                        "#/scholarships/" + sc.getId(),
                        dedupeLimit(kws, 10),
                        text,
                        false
                ));
            }
        }

        // 6. FUNDING
        if (fundingCampaignRepository != null) {
            for (FundingCampaign fc : fundingCampaignRepository.findAll()) {
                if (fc.getId() == null || fc.getStatus() == FundingCampaignStatus.PAUSED) continue;
                List<String> kws = new ArrayList<>();
                if (notBlank(fc.getField())) kws.add(fc.getField().trim());
                if (notBlank(fc.getInstitution())) kws.add(fc.getInstitution().trim());
                if (notBlank(fc.getLab())) kws.add(fc.getLab().trim());
                String subtitle = joinNonBlank(" · ",
                        fc.getInstitution(),
                        fc.getField(),
                        fc.getDisclosureScore() + "% disclosure");
                String text = joinNonBlank(" ",
                        fc.getTitle(), fc.getTagline(), fc.getField(), fc.getInstitution(),
                        fc.getLab(), fc.getPublicSummary());
                items.add(new CatalogSeedItem(
                        "FUNDING:" + fc.getId(),
                        "FUNDING",
                        fc.getId(),
                        fc.getTitle(),
                        subtitle.isBlank() ? "Research Grant Campaign" : subtitle,
                        "#/funding/" + fc.getId(),
                        dedupeLimit(kws, 10),
                        text,
                        fc.getStatus() == FundingCampaignStatus.ACTIVE || fc.getStatus() == FundingCampaignStatus.FUNDED
                ));
            }
        }

        // 7. RESOURCE
        if (libraryResourceRepository != null) {
            for (LibraryResource res : libraryResourceRepository.findAll()) {
                if (res.getId() == null || !res.isPublicAccess()) continue;
                List<String> kws = new ArrayList<>();
                if (notBlank(res.getField())) kws.add(res.getField().trim());
                if (notBlank(res.getResourceType())) kws.add(res.getResourceType().trim());
                if (notBlank(res.getAuthor())) kws.add(res.getAuthor().trim());
                String subtitle = joinNonBlank(" · ",
                        res.getField(),
                        res.getAuthor(),
                        res.getYear() != null ? String.valueOf(res.getYear()) : null);
                String text = joinNonBlank(" ",
                        res.getTitle(), res.getField(), res.getAuthor(), res.getResourceType(), res.getDescription());
                items.add(new CatalogSeedItem(
                        "RESOURCE:" + res.getId(),
                        "RESOURCE",
                        res.getId(),
                        res.getTitle(),
                        subtitle.isBlank() ? "Archive Resource" : subtitle,
                        "#/resources/" + res.getId(),
                        dedupeLimit(kws, 10),
                        text,
                        false
                ));
            }
        }

        // 8. VENUE
        if (academicVenueRepository != null) {
            for (AcademicVenue v : academicVenueRepository.findAll()) {
                if (v.getId() == null) continue;
                List<String> kws = new ArrayList<>();
                if (notBlank(v.getField())) kws.add(v.getField().trim());
                kws.addAll(splitTokens(v.getKeywords()));
                kws.addAll(splitTokens(v.getSubfields()));
                String subtitle = joinNonBlank(" · ",
                        v.getShortName(),
                        v.getField(),
                        v.getQuartileOrTier(),
                        v.getPublisher());
                String text = joinNonBlank(" ",
                        v.getName(), v.getShortName(), v.getField(), v.getSubfields(),
                        v.getKeywords(), v.getAimsAndScope(), v.getPublisher());
                items.add(new CatalogSeedItem(
                        "VENUE:" + v.getId(),
                        "VENUE",
                        v.getId(),
                        v.getName(),
                        subtitle.isBlank() ? "Academic Venue" : subtitle,
                        "#/publishing?venue=" + v.getId(),
                        dedupeLimit(kws, 10),
                        text,
                        false
                ));
            }
        }

        return items;
    }

    private Optional<IndexedVectorEntry> buildAdHocEntry(String normType, Long id) {
        return switch (normType) {
            case "UNIVERSITY" -> universityRepository == null ? Optional.empty() : universityRepository.findById(id)
                    .map(u -> toEntry("UNIVERSITY", u.getId(), u.getName(),
                            joinNonBlank(", ", u.getCity(), u.getCountry()),
                            "#/universities/" + u.getId(),
                            splitTokens(u.getTags()),
                            joinNonBlank(" ", u.getName(), u.getCity(), u.getCountry(), u.getTags(), u.getDepartments(), u.getDescription()),
                            false));
            case "PROGRAM" -> programRepository == null ? Optional.empty() : programRepository.findById(id)
                    .map(p -> toEntry("PROGRAM", p.getId(), p.getName(),
                            joinNonBlank(" · ", p.getType(), p.getUniversity() != null ? p.getUniversity().getName() : null, p.getDepartment()),
                            "#/programs/" + p.getId(),
                            dedupeLimit(List.of(nullToEmpty(p.getDepartment()), nullToEmpty(p.getType())), 6),
                            joinNonBlank(" ", p.getName(), p.getDepartment(), p.getType(), p.getDescription()),
                            true));
            case "SCHOLARSHIP" -> scholarshipRepository == null ? Optional.empty() : scholarshipRepository.findById(id)
                    .map(s -> toEntry("SCHOLARSHIP", s.getId(), s.getTitle(),
                            joinNonBlank(" · ", s.getFunder(), s.getLevel(), s.getRegion()),
                            "#/scholarships/" + s.getId(),
                            dedupeLimit(List.of(nullToEmpty(s.getLevel()), nullToEmpty(s.getRegion()), nullToEmpty(s.getFunder())), 6),
                            joinNonBlank(" ", s.getTitle(), s.getFunder(), s.getLevel(), s.getRegion(), s.getDescription(), s.getEligibility()),
                            false));
            case "RESEARCH" -> researchProjectRepository == null ? Optional.empty() : researchProjectRepository.findById(id)
                    .map(r -> toEntry("RESEARCH", r.getId(), r.getTitle(),
                            joinNonBlank(" · ", r.getField(), r.getLab(), r.getInstitution()),
                            "#/research/" + r.getId(),
                            splitTokens(r.getTags()),
                            joinNonBlank(" ", r.getTitle(), r.getField(), r.getLab(), r.getInstitution(), r.getTags(), r.getRequiredSkills(), r.getDescription()),
                            r.getStatus() == ResearchProjectStatus.OPEN));
            case "FUNDING" -> fundingCampaignRepository == null ? Optional.empty() : fundingCampaignRepository.findById(id)
                    .map(c -> toEntry("FUNDING", c.getId(), c.getTitle(),
                            joinNonBlank(" · ", c.getInstitution(), c.getField()),
                            "#/funding/" + c.getId(),
                            dedupeLimit(List.of(nullToEmpty(c.getField()), nullToEmpty(c.getInstitution())), 6),
                            joinNonBlank(" ", c.getTitle(), c.getTagline(), c.getField(), c.getInstitution(), c.getLab(), c.getPublicSummary()),
                            true));
            case "RESOURCE" -> libraryResourceRepository == null ? Optional.empty() : libraryResourceRepository.findById(id)
                    .map(r -> toEntry("RESOURCE", r.getId(), r.getTitle(),
                            joinNonBlank(" · ", r.getField(), r.getAuthor()),
                            "#/resources/" + r.getId(),
                            dedupeLimit(List.of(nullToEmpty(r.getField()), nullToEmpty(r.getResourceType())), 6),
                            joinNonBlank(" ", r.getTitle(), r.getField(), r.getAuthor(), r.getDescription()),
                            false));
            case "VENUE" -> academicVenueRepository == null ? Optional.empty() : academicVenueRepository.findById(id)
                    .map(v -> toEntry("VENUE", v.getId(), v.getName(),
                            joinNonBlank(" · ", v.getShortName(), v.getField(), v.getQuartileOrTier()),
                            "#/publishing?venue=" + v.getId(),
                            splitTokens(v.getKeywords()),
                            joinNonBlank(" ", v.getName(), v.getShortName(), v.getField(), v.getKeywords(), v.getAimsAndScope()),
                            false));
            case "FACULTY" -> {
                if (userRepository == null) yield Optional.empty();
                Optional<User> uOpt = userRepository.findById(id);
                if (uOpt.isEmpty()) yield Optional.empty();
                User u = uOpt.get();
                FacultyProfile fp = facultyProfileRepository != null ? facultyProfileRepository.findByUser(u).orElse(null) : null;
                String text = joinNonBlank(" ", u.getFullName(),
                        fp != null ? fp.getDepartment() : null,
                        fp != null ? fp.getExpertise() : null,
                        fp != null ? fp.getResearchInterests() : null,
                        fp != null ? fp.getBio() : null);
                yield Optional.of(toEntry("FACULTY", u.getId(), u.getFullName(),
                        fp != null && notBlank(fp.getDepartment()) ? fp.getDepartment() : "Faculty Researcher",
                        "#/faculty/" + u.getId(),
                        fp != null ? splitTokens(fp.getExpertise()) : List.of(),
                        text,
                        false));
            }
            default -> Optional.empty();
        };
    }

    private IndexedVectorEntry toEntry(
            String type,
            Long id,
            String title,
            String subtitle,
            String route,
            List<String> keywords,
            String text,
            boolean activeForClustering
    ) {
        IndexedVectorEntry entry = new IndexedVectorEntry(
                type + ":" + id,
                type,
                id,
                title,
                subtitle,
                route,
                keywords,
                EmbeddingClient.LOCAL_PROVIDER,
                ensureUnitNormalized(embeddingClient.embedLocal256d(text)),
                activeForClustering
        );
        hotIndex.put(entry.docKey(), entry);
        indexEpoch.incrementAndGet();
        return entry;
    }

    private List<String> splitTokens(String raw) {
        if (!notBlank(raw)) return List.of();
        String[] parts = raw.split("[,;|]");
        List<String> out = new ArrayList<>();
        for (String p : parts) {
            String trimmed = p.trim();
            if (!trimmed.isEmpty()) {
                out.add(trimmed);
            }
        }
        return out;
    }

    private List<String> dedupeLimit(List<String> items, int max) {
        LinkedHashMap<String, String> seen = new LinkedHashMap<>();
        for (String item : items) {
            if (!notBlank(item)) continue;
            String key = item.trim().toLowerCase(Locale.ROOT);
            seen.putIfAbsent(key, item.trim());
            if (seen.size() >= max) break;
        }
        return new ArrayList<>(seen.values());
    }

    private String joinNonBlank(String sep, String... parts) {
        List<String> valid = new ArrayList<>();
        for (String p : parts) {
            if (notBlank(p)) valid.add(p.trim());
        }
        return String.join(sep, valid);
    }

    private void appendSpace(StringBuilder sb, String s) {
        if (notBlank(s)) {
            if (!sb.isEmpty()) sb.append(' ');
            sb.append(s.trim());
        }
    }

    private boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }

    private String nullToEmpty(String s) {
        return s == null ? "" : s;
    }

    private String truncate(String s, int maxLen) {
        if (s == null) return "";
        String trimmed = s.trim();
        return trimmed.length() <= maxLen ? trimmed : trimmed.substring(0, maxLen);
    }

    private static double round4(double v) {
        return Math.round(v * 10000.0) / 10000.0;
    }
}
