package com.insightnest.faculty;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;

import java.io.File;
import java.io.IOException;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Private PDF text & structural section-heading extractor + DOI/JSON helpers
 * supporting copyright-safe abstract/DOI sharing and AI paper review cross-checking.
 */
public final class FacultyMaterialOutlineUtil {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final TypeReference<List<String>> STRING_LIST_TYPE = new TypeReference<>() {};

    private static final Pattern DOI_PATTERN = Pattern.compile("(10\\.\\d{4,9}/[-._;()/:A-Za-z0-9]+)");

    private static final Pattern NUMBERED_HEADING = Pattern.compile(
            "^(?:Section\\s+)?((?:\\d+(?:\\.\\d+){0,2})|(?:[IVX]{1,5}))\\.?\\s+([A-Z][A-Za-z0-9,:&()\\-/ ]{2,78})$"
    );

    private static final Set<String> CANONICAL_HEADINGS = Set.of(
            "introduction",
            "background",
            "related work",
            "literature review",
            "problem formulation",
            "methodology",
            "methods",
            "materials and methods",
            "system architecture",
            "model architecture",
            "experimental setup",
            "experiments",
            "empirical evaluation",
            "evaluation",
            "results",
            "results and discussion",
            "ablation study",
            "discussion",
            "limitations",
            "limitations and future work",
            "threats to validity",
            "conclusion",
            "conclusions"
    );

    private FacultyMaterialOutlineUtil() {
    }

    public record PdfExtractionResult(String fullText, List<String> sectionOutline) {
    }

    public static PdfExtractionResult extractFromPdf(File pdfFile) throws IOException {
        try (PDDocument document = Loader.loadPDF(pdfFile)) {
            PDFTextStripper stripper = new PDFTextStripper();
            stripper.setSortByPosition(true);
            String rawText = stripper.getText(document);
            String cleaned = rawText == null ? "" : rawText.replace("\u0000", "").replace("—", "-").trim();
            List<String> headings = detectSectionOutline(cleaned, FacultyMaterialType.PAPER);
            return new PdfExtractionResult(cleaned, headings);
        }
    }

    public static List<String> detectSectionOutline(String text, FacultyMaterialType materialType) {
        Set<String> found = new LinkedHashSet<>();
        if (text != null && !text.isBlank()) {
            String[] lines = text.split("\\r?\\n");
            for (String rawLine : lines) {
                String line = rawLine.trim().replaceAll("\\s+", " ");
                if (line.length() < 3 || line.length() > 88) {
                    continue;
                }
                if (line.endsWith(".") && !line.matches("^\\d+\\..*")) {
                    continue;
                }

                Matcher numMatcher = NUMBERED_HEADING.matcher(line);
                if (numMatcher.matches()) {
                    String num = numMatcher.group(1);
                    String headingTitle = numMatcher.group(2).trim();
                    if (isPlausibleHeadingTitle(headingTitle)) {
                        String formatted = num.contains(".")
                                ? num + " " + headingTitle
                                : num + ". " + headingTitle;
                        found.add(formatted);
                        if (found.size() >= 12) break;
                        continue;
                    }
                }

                String normalizedLower = line.replaceAll("^[:\\-*•]+\\s*", "")
                        .replaceAll("[:.]+$", "")
                        .trim()
                        .toLowerCase(Locale.ROOT);
                if (CANONICAL_HEADINGS.contains(normalizedLower)) {
                    found.add(toTitleCaseHeading(normalizedLower));
                    if (found.size() >= 12) break;
                }
            }
        }

        if (found.size() >= 2) {
            return new ArrayList<>(found);
        }

        return defaultOutlineFor(text, materialType);
    }

    public static List<String> defaultOutlineFor(String text, FacultyMaterialType type) {
        if (type == FacultyMaterialType.LAB_GUIDE || type == FacultyMaterialType.SYLLABUS) {
            return List.of(
                    "1. Research Design & Baseline Standards",
                    "2. Data Integrity & Validation Splits",
                    "3. Reproducibility & Pipeline Auditing",
                    "4. Collaboration & Supervision Expectations"
            );
        }
        if (type == FacultyMaterialType.READING_LIST) {
            return List.of(
                    "1. Core Foundational Readings",
                    "2. Methodological Diagnostics & Bias Checks",
                    "3. Empirical Replication Questions"
            );
        }

        String lower = text == null ? "" : text.toLowerCase(Locale.ROOT);
        List<String> inferred = new ArrayList<>();
        inferred.add("1. Introduction & Problem Framing");
        if (lower.contains("routing") || lower.contains("hydrodynamic") || lower.contains("sensor") || lower.contains("telemetry")) {
            inferred.add("2. Methodology & Sensor-Physics Pipeline");
        } else if (lower.contains("concept") || lower.contains("calibration") || lower.contains("bottleneck")) {
            inferred.add("2. Methodology & Calibrated Architecture");
        } else {
            inferred.add("2. Methodology & Model Formulation");
        }
        if (lower.contains("split") || lower.contains("cross-validation") || lower.contains("holdout")) {
            inferred.add("3.1 Validation Splits & Baseline Setup");
        }
        inferred.add("4. Empirical Results & Error Analysis");
        inferred.add("5. Limitations & Open Research Challenges");
        return inferred;
    }

    public static String normalizeDoi(String rawDoi, String externalUrl) {
        String fromRaw = extractCleanDoi(rawDoi);
        if (fromRaw != null) {
            return fromRaw;
        }
        return extractCleanDoi(externalUrl);
    }

    public static String extractCleanDoi(String input) {
        if (input == null || input.isBlank()) {
            return null;
        }
        String trimmed = input.trim()
                .replaceFirst("(?i)^doi:\\s*", "")
                .replaceFirst("(?i)^https?://(?:dx\\.)?doi\\.org/", "")
                .trim();
        Matcher m = DOI_PATTERN.matcher(trimmed);
        if (m.find()) {
            String candidate = m.group(1).replaceAll("[.,;)+\\]]+$", "");
            return candidate.isBlank() ? null : candidate;
        }
        return null;
    }

    public static String toJsonArray(List<String> items) {
        if (items == null) {
            return null;
        }
        List<String> cleaned = items.stream()
                .filter(s -> s != null && !s.isBlank())
                .map(s -> s.trim().replace("—", "-"))
                .distinct()
                .toList();
        if (cleaned.isEmpty()) {
            return null;
        }
        try {
            return MAPPER.writeValueAsString(cleaned);
        } catch (Exception ex) {
            return null;
        }
    }

    public static List<String> fromJsonArray(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        String trimmed = json.trim();
        if (trimmed.startsWith("[")) {
            try {
                List<String> parsed = MAPPER.readValue(trimmed, STRING_LIST_TYPE);
                if (parsed != null) {
                    return parsed.stream()
                            .filter(s -> s != null && !s.isBlank())
                            .map(String::trim)
                            .toList();
                }
            } catch (Exception ignored) {
                // Fall back to line/semicolon splitting
            }
        }
        String[] parts = trimmed.split("[\\r\\n;|]+");
        List<String> out = new ArrayList<>();
        for (String p : parts) {
            String c = p.trim();
            if (!c.isEmpty()) {
                out.add(c);
            }
        }
        return out;
    }

    public static List<String> resolveSectionOutline(FacultyMaterial material) {
        if (material == null) {
            return List.of();
        }
        List<String> stored = fromJsonArray(material.getSectionOutlineJson());
        if (!stored.isEmpty()) {
            return stored;
        }
        return detectSectionOutline(material.getContentText(), material.getMaterialType());
    }

    private static boolean isPlausibleHeadingTitle(String title) {
        String[] words = title.split("\\s+");
        if (words.length > 11) {
            return false;
        }
        String lower = title.toLowerCase(Locale.ROOT);
        if (lower.startsWith("figure ") || lower.startsWith("table ") || lower.startsWith("algorithm ")) {
            return false;
        }
        return Character.isUpperCase(title.charAt(0));
    }

    private static String toTitleCaseHeading(String lower) {
        String[] words = lower.split("\\s+");
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < words.length; i++) {
            String w = words[i];
            if (i > 0) sb.append(' ');
            if (i > 0 && ("and".equals(w) || "to".equals(w) || "of".equals(w) || "in".equals(w))) {
                sb.append(w);
            } else {
                sb.append(Character.toUpperCase(w.charAt(0))).append(w.substring(1));
            }
        }
        return sb.toString();
    }
}
