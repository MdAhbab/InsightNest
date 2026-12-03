package com.insightnest.publishing;

import com.insightnest.discovery.ClassicalMlSearchEngine;
import com.insightnest.exception.ApiException;
import com.insightnest.publishing.dto.AcademicVenueDto;
import com.insightnest.publishing.dto.AcademicVenueRequest;
import com.insightnest.publishing.dto.VenueMatchRequest;
import com.insightnest.publishing.dto.VenueMatchResponse;
import com.insightnest.publishing.dto.VenueMatchResultDto;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * Local classical ML (TF-IDF + BM25 + cosine similarity + explicit keyword boost)
 * matcher for academic journals and conferences.
 */
@Service
public class VenueMatcherService {

    public static final String ENGINE_LABEL = "Classical ML Venue Matcher (TF-IDF + BM25 + Keyword Boost)";

    private final AcademicVenueRepository venueRepository;
    private final ClassicalMlSearchEngine searchEngine;
    private final SubmissionPlanRepository submissionPlanRepository;

    public VenueMatcherService(AcademicVenueRepository venueRepository, ClassicalMlSearchEngine searchEngine) {
        this(venueRepository, searchEngine, null);
    }

    @Autowired
    public VenueMatcherService(AcademicVenueRepository venueRepository,
                               ClassicalMlSearchEngine searchEngine,
                               SubmissionPlanRepository submissionPlanRepository) {
        this.venueRepository = venueRepository;
        this.searchEngine = searchEngine;
        this.submissionPlanRepository = submissionPlanRepository;
    }

    @Transactional
    public AcademicVenueDto createVenue(AcademicVenueRequest req) {
        AcademicVenue v = new AcademicVenue();
        applyVenueRequest(v, req);
        return AcademicVenueDto.from(venueRepository.save(v));
    }

    @Transactional
    public AcademicVenueDto updateVenue(Long id, AcademicVenueRequest req) {
        AcademicVenue v = venueRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Academic venue not found"));
        applyVenueRequest(v, req);
        return AcademicVenueDto.from(venueRepository.save(v));
    }

    @Transactional
    public void deleteVenue(Long id) {
        AcademicVenue v = venueRepository.findById(id)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "Academic venue not found"));
        if (submissionPlanRepository != null) {
            submissionPlanRepository.clearVenueReference(id);
        }
        venueRepository.delete(v);
    }

    private void applyVenueRequest(AcademicVenue v, AcademicVenueRequest req) {
        v.setName(req.getName().trim());
        v.setShortName(req.getShortName().trim());
        v.setVenueType(req.getVenueType());
        v.setPublisher(trimToNull(req.getPublisher()));
        v.setField(trimToNull(req.getField()));
        v.setSubfields(trimToNull(req.getSubfields()));
        v.setAimsAndScope(trimToNull(req.getAimsAndScope()));
        v.setKeywords(trimToNull(req.getKeywords()));
        v.setQuartileOrTier(trimToNull(req.getQuartileOrTier()));
        v.setImpactMetric(trimToNull(req.getImpactMetric()));
        v.setOpenAccess(req.isOpenAccess());
        v.setApcUsd(req.getApcUsd());
        v.setAvgReviewWeeks(req.getAvgReviewWeeks());
        v.setAcceptanceRatePct(req.getAcceptanceRatePct());
        v.setNextDeadline(req.getNextDeadline());
        v.setSubmissionUrl(trimToNull(req.getSubmissionUrl()));
        v.setFormattingNotes(trimToNull(req.getFormattingNotes()));
        v.setIssn(trimToNull(req.getIssn()));
        v.setIndexing(trimToNull(req.getIndexing()));
        v.setReviewModel(trimToNull(req.getReviewModel()));
        v.setPageOrWordLimit(trimToNull(req.getPageOrWordLimit()));
        v.setTemplateFormat(trimToNull(req.getTemplateFormat()));
        v.setAbstractDeadline(req.getAbstractDeadline());
        v.setWaiverSummary(trimToNull(req.getWaiverSummary()));
    }

    private static String trimToNull(String s) {
        if (s == null) return null;
        String t = s.trim();
        return t.isEmpty() ? null : t;
    }

    @Transactional(readOnly = true)
    public List<AcademicVenueDto> listVenues(String q, VenueType venueType, String field, Boolean openAccessOnly) {
        List<AcademicVenue> filtered = venueRepository.findAll().stream()
                .filter(v -> venueType == null || v.getVenueType() == venueType)
                .filter(v -> field == null || field.isBlank()
                        || (v.getField() != null && v.getField().toLowerCase(Locale.ROOT).contains(field.trim().toLowerCase(Locale.ROOT))))
                .filter(v -> !Boolean.TRUE.equals(openAccessOnly) || v.isOpenAccess())
                .toList();

        if (q == null || q.isBlank()) {
            return filtered.stream()
                    .sorted(Comparator
                            .comparing((AcademicVenue v) -> v.getNextDeadline() == null ? 1 : 0)
                            .thenComparing(AcademicVenue::getNextDeadline, Comparator.nullsLast(Comparator.naturalOrder()))
                            .thenComparing(AcademicVenue::getName, String.CASE_INSENSITIVE_ORDER))
                    .map(AcademicVenueDto::from)
                    .toList();
        }

        Map<String, AcademicVenue> byKey = new HashMap<>();
        List<ClassicalMlSearchEngine.IndexedDocument> docs = toDocuments(filtered, byKey);
        List<ClassicalMlSearchEngine.ScoredMatch> ranked = searchEngine.rank(q.trim(), List.of(), docs, false);
        List<AcademicVenueDto> result = new ArrayList<>(ranked.size());
        for (ClassicalMlSearchEngine.ScoredMatch m : ranked) {
            AcademicVenue v = byKey.get(m.docKey());
            if (v != null) {
                result.add(AcademicVenueDto.from(v));
            }
        }
        return result;
    }

    @Transactional(readOnly = true)
    public VenueMatchResponse matchVenues(VenueMatchRequest request) {
        if (request == null) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Match request body is required");
        }
        String title = safe(request.title());
        String abstractText = safe(request.abstractText());
        String keywordsRaw = safe(request.keywords());

        if (title.isEmpty() && abstractText.isEmpty() && keywordsRaw.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Please provide a manuscript title, abstract, or keywords to match.");
        }

        int limit = request.limit() == null ? 10 : Math.max(1, Math.min(32, request.limit()));

        List<AcademicVenue> candidates = venueRepository.findAll().stream()
                .filter(v -> request.venueType() == null || v.getVenueType() == request.venueType())
                .filter(v -> !Boolean.TRUE.equals(request.openAccessOnly()) || v.isOpenAccess())
                .filter(v -> request.maxApcUsd() == null
                        || v.getApcUsd() == null
                        || v.getApcUsd() <= request.maxApcUsd())
                .toList();

        String combinedQuery = (title + " " + title + " " + abstractText + " " + keywordsRaw).trim();
        List<String> explicitKeywords = splitCsv(keywordsRaw);
        List<String> extractedKeywords = !explicitKeywords.isEmpty()
                ? mergeDistinct(explicitKeywords, searchEngine.extractTopKeywords(title + " " + abstractText, 8), 10)
                : searchEngine.extractTopKeywords(title + " " + abstractText, 10);

        if (candidates.isEmpty()) {
            return new VenueMatchResponse(ENGINE_LABEL, extractedKeywords, 0, List.of());
        }

        Map<String, AcademicVenue> byKey = new HashMap<>();
        List<ClassicalMlSearchEngine.IndexedDocument> docs = toDocuments(candidates, byKey);

        // Include zero-match fallback only if lexical matching returns fewer than 3 venues
        List<ClassicalMlSearchEngine.ScoredMatch> ranked = searchEngine.rank(combinedQuery, explicitKeywords, docs, false);
        if (ranked.isEmpty()) {
            ranked = searchEngine.rank(combinedQuery, explicitKeywords, docs, true);
        }

        List<VenueMatchResultDto> matches = new ArrayList<>();
        for (ClassicalMlSearchEngine.ScoredMatch match : ranked.stream().limit(limit).toList()) {
            AcademicVenue venue = byKey.get(match.docKey());
            if (venue == null) continue;
            matches.add(new VenueMatchResultDto(
                    match.score(),
                    match.matchedKeywords(),
                    buildWhyItFits(venue, match),
                    buildScopeAdvice(venue, match),
                    AcademicVenueDto.from(venue)
            ));
        }

        return new VenueMatchResponse(
                ENGINE_LABEL,
                extractedKeywords,
                candidates.size(),
                matches
        );
    }

    private List<ClassicalMlSearchEngine.IndexedDocument> toDocuments(
            List<AcademicVenue> venues,
            Map<String, AcademicVenue> byKey
    ) {
        List<ClassicalMlSearchEngine.IndexedDocument> docs = new ArrayList<>(venues.size());
        for (int i = 0; i < venues.size(); i++) {
            AcademicVenue v = venues.get(i);
            String key = v.getId() != null ? "VENUE:" + v.getId() : "VENUE_IDX:" + i;
            byKey.put(key, v);

            List<String> secondary = new ArrayList<>();
            if (notBlank(v.getShortName())) secondary.add(v.getShortName());
            if (notBlank(v.getField())) secondary.add(v.getField());
            if (notBlank(v.getPublisher())) secondary.add(v.getPublisher());
            secondary.addAll(splitCsv(v.getSubfields()));

            List<String> explicitKw = new ArrayList<>();
            explicitKw.addAll(splitCsv(v.getKeywords()));
            explicitKw.addAll(splitCsv(v.getSubfields()));

            double prior = computeVenuePrior(v);
            String body = safe(v.getAimsAndScope()) + " " + safe(v.getField()) + " " + safe(v.getSubfields());

            docs.add(new ClassicalMlSearchEngine.IndexedDocument(
                    key,
                    v.getName(),
                    secondary,
                    explicitKw,
                    body,
                    prior
            ));
        }
        return docs;
    }

    private double computeVenuePrior(AcademicVenue v) {
        double prior = 0.5;
        if ("A*".equalsIgnoreCase(v.getQuartileOrTier()) || "Q1".equalsIgnoreCase(v.getQuartileOrTier())) {
            prior += 0.25;
        }
        if (v.isOpenAccess() && (v.getApcUsd() == null || v.getApcUsd() == 0)) {
            prior += 0.1;
        }
        if (v.getNextDeadline() != null) {
            prior += 0.08;
        }
        return Math.min(1.0, prior);
    }

    private String buildWhyItFits(AcademicVenue v, ClassicalMlSearchEngine.ScoredMatch match) {
        String kwPart = match.matchedKeywords().isEmpty()
                ? "broad scope alignment with " + safe(v.getField())
                : "strong topic and keyword alignment on " + String.join(", ", match.matchedKeywords().stream().limit(4).toList());
        String typeText = v.getVenueType() == VenueType.CONFERENCE ? "peer-reviewed conference" : "archival journal";
        return v.getShortName() + " is a " + safe(v.getQuartileOrTier()) + " " + typeText
                + " in " + safe(v.getField()) + " showing " + kwPart + ".";
    }

    private String buildScopeAdvice(AcademicVenue v, ClassicalMlSearchEngine.ScoredMatch match) {
        List<String> notes = new ArrayList<>();
        if (v.getAcceptanceRatePct() != null) {
            if (v.getAcceptanceRatePct() <= 15.0) {
                notes.add("Highly selective (" + v.getAcceptanceRatePct() + "% acceptance): lead with strong comparative baselines and clear novelty.");
            } else if (v.getAcceptanceRatePct() <= 30.0) {
                notes.add("Selective (" + v.getAcceptanceRatePct() + "% acceptance): emphasize rigorous methodology and reproducibility.");
            } else {
                notes.add("Accessible acceptance rate (~" + v.getAcceptanceRatePct() + "%): prioritize sound design and transparent reporting.");
            }
        }
        if (v.getAvgReviewWeeks() != null) {
            notes.add("Typical first decision in ~" + v.getAvgReviewWeeks() + " weeks.");
        }
        if (v.isOpenAccess()) {
            if (v.getApcUsd() == null || v.getApcUsd() == 0) {
                notes.add("Diamond Open Access ($0 APC).");
            } else {
                notes.add("Open Access (APC $" + v.getApcUsd() + "; check institutional agreements/waivers).");
            }
        } else if (v.getApcUsd() != null && v.getApcUsd() > 0) {
            notes.add("Free subscription track available (optional OA APC $" + v.getApcUsd() + ").");
        }
        if (v.getNextDeadline() != null) {
            notes.add("Upcoming CFP deadline: " + v.getNextDeadline() + ".");
        }
        return String.join(" ", notes);
    }

    private List<String> splitCsv(String raw) {
        if (raw == null || raw.isBlank()) return List.of();
        String[] parts = raw.split("[,;|]");
        List<String> out = new ArrayList<>();
        for (String p : parts) {
            String trimmed = p.trim();
            if (!trimmed.isEmpty()) out.add(trimmed);
        }
        return out;
    }

    private List<String> mergeDistinct(List<String> first, List<String> second, int max) {
        List<String> out = new ArrayList<>();
        List<String> seen = new ArrayList<>();
        for (String s : first) {
            String k = s.toLowerCase(Locale.ROOT);
            if (!seen.contains(k)) {
                seen.add(k);
                out.add(s);
            }
            if (out.size() >= max) return out;
        }
        for (String s : second) {
            String k = s.toLowerCase(Locale.ROOT);
            if (!seen.contains(k)) {
                seen.add(k);
                out.add(s);
            }
            if (out.size() >= max) return out;
        }
        return out;
    }

    private boolean notBlank(String s) {
        return s != null && !s.isBlank();
    }

    private String safe(String s) {
        return s == null ? "" : s.trim();
    }
}
