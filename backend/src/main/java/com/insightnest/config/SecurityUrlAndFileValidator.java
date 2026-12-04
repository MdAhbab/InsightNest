package com.insightnest.config;

import com.insightnest.exception.ApiException;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.util.StringUtils;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URISyntaxException;
import java.nio.file.Path;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Centralized security validator for external scholarly URLs, uploaded filenames,
 * path-traversal prevention, and file magic-byte verification.
 */
public final class SecurityUrlAndFileValidator {

    private static final int MAX_URL_LENGTH = 2048;
    private static final int MAX_FILENAME_LENGTH = 255;

    private static final Set<String> FORBIDDEN_URI_SCHEMES = Set.of(
            "javascript",
            "data",
            "vbscript",
            "file",
            "jar",
            "gopher",
            "blob",
            "about",
            "ftp",
            "ldap",
            "dict"
    );

    private static final Set<String> SSRF_METADATA_HOSTS = Set.of(
            "169.254.169.254",
            "metadata.google.internal",
            "metadata",
            "100.100.100.200"
    );

    private static final Set<String> TEXT_EXTENSIONS = Set.of("txt", "md", "csv", "json");

    private static final Pattern DANGEROUS_EMBEDDED_SCHEME_PATTERN = Pattern.compile(
            "(?i)(?:^|[\\s(\\[<\"'])(javascript|data|vbscript|file)\\s*(?::|%3a)"
    );

    private SecurityUrlAndFileValidator() {
    }

    /**
     * Validates and normalizes an external URL field (such as websiteUrl, googleScholarUrl,
     * githubUrl, linkedInUrl, or externalUrl). Blank or null inputs return null.
     * Rejects javascript:, data:, vbscript:, file:, and other non-HTTP(S) schemes with 400 BAD_REQUEST.
     */
    public static String sanitizeExternalUrl(String rawUrl, String fieldName) {
        if (rawUrl == null) {
            return null;
        }
        String label = (fieldName == null || fieldName.isBlank()) ? "URL" : fieldName;

        if (rawUrl.length() > MAX_URL_LENGTH) {
            throw new ApiException(HttpStatus.BAD_REQUEST, label + " exceeds maximum allowed length");
        }

        // Strip all whitespace and ASCII control chars first to catch obfuscated schemes like "java\tscript:"
        String collapsedLower = stripWhitespaceAndControls(rawUrl).toLowerCase(Locale.ROOT);
        if (collapsedLower.isEmpty()) {
            return null;
        }

        for (String scheme : FORBIDDEN_URI_SCHEMES) {
            if (collapsedLower.startsWith(scheme + ":") || collapsedLower.startsWith(scheme + "%3a")) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Unsafe URL scheme in " + label + ": '" + scheme + ":' URLs are not permitted");
            }
        }

        String trimmed = rawUrl.trim();
        if (trimmed.isEmpty()) {
            return null;
        }

        for (int i = 0; i < trimmed.length(); i++) {
            char c = trimmed.charAt(i);
            if (c < 0x20 || c == 0x7F) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Invalid " + label + ": control characters are not allowed");
            }
            if (c == ' ' || c == '<' || c == '>' || c == '"' || c == '\'' || c == '`') {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Invalid " + label + ": contains unsafe or unencoded characters");
            }
        }

        if (trimmed.startsWith("//") || trimmed.startsWith("\\\\")) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Invalid " + label + ": protocol-relative URLs are not permitted");
        }

        if (trimmed.contains("://")) {
            int schemeEnd = trimmed.indexOf("://");
            String scheme = trimmed.substring(0, schemeEnd).toLowerCase(Locale.ROOT);
            if (!"http".equals(scheme) && !"https".equals(scheme)) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Unsupported URL scheme in " + label + ": only http:// and https:// URLs are allowed");
            }
            try {
                URI uri = new URI(trimmed);
                String host = uri.getHost();
                if (host == null || host.isBlank()) {
                    // Fallback check for IDN/underscore hosts that java.net.URI leaves in authority
                    String authority = uri.getRawAuthority();
                    if (authority == null || authority.isBlank()) {
                        throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid " + label + ": missing host");
                    }
                    host = extractHostFromAuthority(authority);
                }
                assertNotMetadataHost(host, label);
            } catch (URISyntaxException ex) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Malformed " + label);
            }
            return trimmed;
        }

        // No "://" present: allow clean bare domain URLs (e.g. "github.com/user", "scholar.google.com/...")
        // while rejecting any non-HTTP URI scheme (e.g. "mailto:...", "custom:...").
        int delimiterIdx = firstDelimiterIndex(trimmed);
        String authority = delimiterIdx >= 0 ? trimmed.substring(0, delimiterIdx) : trimmed;
        int colonIdx = authority.indexOf(':');
        String hostPart = authority;
        if (colonIdx >= 0) {
            String beforeColon = authority.substring(0, colonIdx);
            String afterColon = authority.substring(colonIdx + 1);
            boolean validPort = afterColon.matches("\\d{1,5}") && Integer.parseInt(afterColon) <= 65535;
            boolean validHostWithPort = (beforeColon.contains(".") || "localhost".equalsIgnoreCase(beforeColon)) && validPort;
            if (!validHostWithPort) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Unsafe or unsupported URL scheme in " + label + ": only http(s) or domain URLs are allowed");
            }
            hostPart = beforeColon;
        }

        if (!isPlausibleDomainHost(hostPart)) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Invalid " + label + ": expected a valid http(s):// or domain URL");
        }
        assertNotMetadataHost(hostPart, label);
        return trimmed;
    }

    /**
     * Checks free-form multi-link fields (such as LearnerProfile.socialLinks) for embedded
     * dangerous URI schemes like javascript:, data:, vbscript:, or file:.
     */
    public static boolean containsDangerousUriScheme(String text) {
        if (text == null || text.isBlank()) {
            return false;
        }
        String cleaned = stripControlCharactersExceptSpace(text);
        if (DANGEROUS_EMBEDDED_SCHEME_PATTERN.matcher(cleaned).find()) {
            return true;
        }
        String collapsed = stripWhitespaceAndControls(text).toLowerCase(Locale.ROOT);
        return collapsed.contains("javascript:")
                || collapsed.contains("vbscript:")
                || collapsed.contains("data:text/html")
                || collapsed.contains("data:application/")
                || collapsed.startsWith("data:")
                || collapsed.startsWith("file:");
    }

    public static void assertNoDangerousUriScheme(String text, String fieldName) {
        if (containsDangerousUriScheme(text)) {
            String label = (fieldName == null || fieldName.isBlank()) ? "field" : fieldName;
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Unsafe URI scheme detected in " + label + ". Only http(s) links are permitted.");
        }
    }

    /**
     * Validates an uploaded filename against null bytes, control characters, '..' path-traversal
     * segments, and disallowed extensions, returning a clean single-segment basename.
     */
    public static String sanitizeAndValidateFileName(String rawFileName,
                                                     String fallbackName,
                                                     Set<String> allowedExtensions,
                                                     String allowedExtensionsMessage) {
        String candidate = (rawFileName == null || rawFileName.isBlank()) ? fallbackName : rawFileName;
        if (candidate == null || candidate.isBlank()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file name");
        }

        if (candidate.indexOf('\0') >= 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file name: null bytes are not allowed");
        }
        String lowerRaw = candidate.toLowerCase(Locale.ROOT);
        if (lowerRaw.contains("%00") || lowerRaw.contains("%2e%2e")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file name: encoded traversal or null bytes are not allowed");
        }

        for (int i = 0; i < candidate.length(); i++) {
            char c = candidate.charAt(i);
            if (c < 0x20 || c == 0x7F) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file name: control characters are not allowed");
            }
        }

        String slashNormalized = candidate.replace('\\', '/');
        for (String segment : slashNormalized.split("/")) {
            if ("..".equals(segment) || ".".equals(segment)) {
                throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file name: path traversal segments are not allowed");
            }
        }

        String cleaned = StringUtils.cleanPath(slashNormalized);
        if (cleaned.contains("..")) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file name: path traversal segments are not allowed");
        }

        int lastSlash = cleaned.lastIndexOf('/');
        String baseName = lastSlash >= 0 ? cleaned.substring(lastSlash + 1).trim() : cleaned.trim();
        if (baseName.isEmpty() || baseName.length() > MAX_FILENAME_LENGTH || ".".equals(baseName) || "..".equals(baseName)) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Invalid file name");
        }

        String extension = StringUtils.getFilenameExtension(baseName);
        if (extension == null || allowedExtensions == null
                || !allowedExtensions.contains(extension.toLowerCase(Locale.ROOT))) {
            throw new ApiException(HttpStatus.BAD_REQUEST, allowedExtensionsMessage);
        }

        return baseName;
    }

    /**
     * Verifies uploaded file magic bytes against declared extension.
     * Uploaded .pdf files MUST begin with '%PDF-' (blocking disguised HTML/JS/EXE/ZIP uploads).
     */
    public static void validateUploadedFileMagicBytes(MultipartFile file, String extension) {
        if (file == null || file.isEmpty()) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Uploaded file is empty");
        }
        byte[] header;
        try (InputStream in = file.getInputStream()) {
            header = in.readNBytes(16);
        } catch (IOException ex) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Unable to inspect uploaded file header");
        }
        validateMagicHeaderBytes(header, extension);
    }

    public static void validateMagicHeaderBytes(byte[] header, String extension) {
        if (header == null || header.length == 0) {
            throw new ApiException(HttpStatus.BAD_REQUEST, "Uploaded file is empty");
        }

        String ext = extension == null ? "" : extension.trim().toLowerCase(Locale.ROOT);
        if ("pdf".equals(ext)) {
            if (!hasPdfMagicBytes(header)) {
                throw new ApiException(HttpStatus.BAD_REQUEST,
                        "Invalid PDF upload: file content does not begin with %PDF- signature");
            }
            return;
        }

        // Reject ELF and Windows PE/MZ binary executables disguised under document extensions
        if (isExecutableBinaryHeader(header)) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Executable binary files are not permitted");
        }

        if (TEXT_EXTENSIONS.contains(ext)) {
            for (byte b : header) {
                if (b == 0x00) {
                    throw new ApiException(HttpStatus.BAD_REQUEST,
                            "Invalid text upload: binary null bytes are not permitted");
                }
            }
        }
    }

    public static boolean hasPdfMagicBytes(byte[] header) {
        return header != null
                && header.length >= 5
                && header[0] == (byte) '%'
                && header[1] == (byte) 'P'
                && header[2] == (byte) 'D'
                && header[3] == (byte) 'F'
                && header[4] == (byte) '-';
    }

    /**
     * Ensures a stored file path contains no null bytes and resolves safely before loading.
     */
    public static Path validateStoredPath(String rawPath) {
        if (rawPath == null || rawPath.isBlank() || rawPath.indexOf('\0') >= 0) {
            throw new ApiException(HttpStatus.NOT_FOUND, "Attached file not found");
        }
        return Path.of(rawPath).toAbsolutePath().normalize();
    }

    /**
     * Attaches X-Content-Type-Options: nosniff to the active HTTP servlet response when present.
     */
    public static void applyNosniffToCurrentResponse() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            HttpServletResponse response = attrs.getResponse();
            if (response != null) {
                response.setHeader("X-Content-Type-Options", "nosniff");
            }
        }
    }

    private static boolean isExecutableBinaryHeader(byte[] header) {
        if (header.length >= 4
                && header[0] == 0x7F
                && header[1] == (byte) 'E'
                && header[2] == (byte) 'L'
                && header[3] == (byte) 'F') {
            return true;
        }
        return header.length >= 4
                && header[0] == (byte) 'M'
                && header[1] == (byte) 'Z'
                && (header[2] == (byte) 0x90 || header[3] == 0x00);
    }

    private static void assertNotMetadataHost(String host, String label) {
        if (host == null) {
            return;
        }
        String lowerHost = host.trim().toLowerCase(Locale.ROOT);
        if (lowerHost.startsWith("[") && lowerHost.endsWith("]")) {
            lowerHost = lowerHost.substring(1, lowerHost.length() - 1);
        }
        if (SSRF_METADATA_HOSTS.contains(lowerHost) || lowerHost.endsWith(".internal")) {
            throw new ApiException(HttpStatus.BAD_REQUEST,
                    "Disallowed internal or metadata host in " + label);
        }
    }

    private static String extractHostFromAuthority(String authority) {
        String clean = authority;
        int atIdx = clean.lastIndexOf('@');
        if (atIdx >= 0) {
            clean = clean.substring(atIdx + 1);
        }
        int colonIdx = clean.indexOf(':');
        return colonIdx >= 0 ? clean.substring(0, colonIdx) : clean;
    }

    private static boolean isPlausibleDomainHost(String host) {
        if (host == null || host.isBlank()) {
            return false;
        }
        if ("localhost".equalsIgnoreCase(host)) {
            return true;
        }
        if (host.startsWith(".") || host.endsWith(".") || host.contains("..")) {
            return false;
        }
        int dotIdx = host.indexOf('.');
        if (dotIdx <= 0 || dotIdx == host.length() - 1) {
            return false;
        }
        for (int i = 0; i < host.length(); i++) {
            char c = host.charAt(i);
            boolean ok = (c >= 'a' && c <= 'z')
                    || (c >= 'A' && c <= 'Z')
                    || (c >= '0' && c <= '9')
                    || c == '.'
                    || c == '-';
            if (!ok) {
                return false;
            }
        }
        return true;
    }

    private static int firstDelimiterIndex(String s) {
        int min = -1;
        for (char d : new char[]{'/', '?', '#'}) {
            int idx = s.indexOf(d);
            if (idx >= 0 && (min < 0 || idx < min)) {
                min = idx;
            }
        }
        return min;
    }

    private static String stripWhitespaceAndControls(String value) {
        StringBuilder sb = new StringBuilder(value.length());
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (c > 0x20 && c != 0x7F) {
                sb.append(c);
            }
        }
        return sb.toString();
    }

    private static String stripControlCharactersExceptSpace(String value) {
        StringBuilder sb = new StringBuilder(value.length());
        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);
            if (c >= 0x20 && c != 0x7F) {
                sb.append(c);
            } else if (c == '\n' || c == '\r' || c == '\t') {
                sb.append(' ');
            }
        }
        return sb.toString();
    }
}
