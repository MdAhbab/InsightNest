package com.insightnest.config;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.time.Instant;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Lightweight non-auth mutation burst guard & baseline response security header filter.
 *
 * CRITICAL RULE ("login is spared"):
 * - /api/v1/auth/** endpoints (personas, persona-login, login, register, refresh) are NEVER rate-limited.
 * - Safe/read-only methods (GET, HEAD, OPTIONS, TRACE) are NEVER rate-limited.
 * - Only non-auth mutating methods (POST, PUT, PATCH, DELETE) are guarded against extreme per-IP floods.
 */
@Component
public class ApiAbuseGuardFilter extends OncePerRequestFilter {

    public static final int DEFAULT_MAX_MUTATIONS_PER_MINUTE = 180;
    public static final long DEFAULT_WINDOW_MILLIS = 60_000L;

    private static final int MAX_TRACKED_IPS = 10_000;
    private static final int PRUNE_THRESHOLD = 2_048;
    private static final Set<String> MUTATING_METHODS = Set.of("POST", "PUT", "PATCH", "DELETE");

    private final int maxMutationsPerWindow;
    private final long windowMillis;
    private final ConcurrentHashMap<String, IpWindowCounter> counters = new ConcurrentHashMap<>();

    public ApiAbuseGuardFilter() {
        this(DEFAULT_MAX_MUTATIONS_PER_MINUTE, DEFAULT_WINDOW_MILLIS);
    }

    @Autowired
    public ApiAbuseGuardFilter(
            @Value("${app.security.mutation-rate-limit-per-minute:180}") int maxMutationsPerMinute) {
        this(maxMutationsPerMinute, DEFAULT_WINDOW_MILLIS);
    }

    public ApiAbuseGuardFilter(int maxMutationsPerWindow, long windowMillis) {
        this.maxMutationsPerWindow = Math.max(1, maxMutationsPerWindow);
        this.windowMillis = Math.max(1_000L, windowMillis);
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request,
                                    HttpServletResponse response,
                                    FilterChain filterChain) throws ServletException, IOException {
        applyBaselineSecurityHeaders(response);

        String path = resolveNormalizedPath(request);
        if (isSparedRequest(request.getMethod(), path)) {
            filterChain.doFilter(request, response);
            return;
        }

        long now = System.currentTimeMillis();
        if (counters.size() > PRUNE_THRESHOLD) {
            pruneExpiredWindows(now);
        }

        String clientIp = resolveClientIp(request);
        if (!counters.containsKey(clientIp) && counters.size() >= MAX_TRACKED_IPS) {
            pruneExpiredWindows(now);
            if (counters.size() >= MAX_TRACKED_IPS) {
                counters.clear();
            }
        }

        IpWindowCounter counter = counters.computeIfAbsent(clientIp, k -> new IpWindowCounter(now));
        RateDecision decision = counter.recordAndCheck(now, maxMutationsPerWindow, windowMillis);

        if (!decision.allowed()) {
            long retryAfterSeconds = Math.max(1L, (decision.resetAtMillis() - now + 999L) / 1000L);
            response.setStatus(HttpStatus.TOO_MANY_REQUESTS.value());
            response.setHeader("Retry-After", String.valueOf(retryAfterSeconds));
            response.setContentType("application/json");
            response.getWriter().write("{\"timestamp\":\"" + Instant.now()
                    + "\",\"status\":429"
                    + ",\"error\":\"Too Many Requests\""
                    + ",\"message\":\"Rate limit exceeded for mutating requests. Please try again shortly.\""
                    + ",\"path\":\"" + escapeJson(request.getRequestURI()) + "\"}");
            return;
        }

        filterChain.doFilter(request, response);
    }

    /**
     * Returns true when a request is exempt from mutation rate limiting.
     * Explicitly spares /api/v1/auth/** and all non-mutating HTTP methods (GET, HEAD, OPTIONS).
     */
    public static boolean isSparedRequest(String method, String rawPath) {
        if (method == null) {
            return true;
        }
        String normalizedMethod = method.trim().toUpperCase(Locale.ROOT);
        if (!MUTATING_METHODS.contains(normalizedMethod)) {
            return true;
        }
        String normalizedPath = collapseSlashes(rawPath);
        return "/api/v1/auth".equals(normalizedPath) || normalizedPath.startsWith("/api/v1/auth/");
    }

    public void resetCounters() {
        counters.clear();
    }

    public static void applyBaselineSecurityHeaders(HttpServletResponse response) {
        if (response == null) {
            return;
        }
        setHeaderIfAbsent(response, "X-Content-Type-Options", "nosniff");
        setHeaderIfAbsent(response, "X-Frame-Options", "SAMEORIGIN");
        setHeaderIfAbsent(response, "Referrer-Policy", "strict-origin-when-cross-origin");
        setHeaderIfAbsent(response, "Permissions-Policy", "geolocation=(), microphone=(), camera=()");
    }

    private static void setHeaderIfAbsent(HttpServletResponse response, String name, String value) {
        if (response.getHeader(name) == null) {
            response.setHeader(name, value);
        }
    }

    private static String resolveNormalizedPath(HttpServletRequest request) {
        if (request == null) {
            return "";
        }
        String uri = request.getRequestURI();
        String contextPath = request.getContextPath();
        if (uri != null && contextPath != null && !contextPath.isEmpty() && uri.startsWith(contextPath)) {
            uri = uri.substring(contextPath.length());
        }
        if (uri == null || uri.isEmpty()) {
            uri = request.getServletPath();
        }
        return collapseSlashes(uri);
    }

    private static String collapseSlashes(String rawPath) {
        if (rawPath == null || rawPath.isEmpty()) {
            return "";
        }
        int queryIdx = rawPath.indexOf('?');
        String clean = queryIdx >= 0 ? rawPath.substring(0, queryIdx) : rawPath;
        StringBuilder sb = new StringBuilder(clean.length());
        boolean prevSlash = false;
        for (int i = 0; i < clean.length(); i++) {
            char c = clean.charAt(i);
            if (c == '/') {
                if (!prevSlash) {
                    sb.append(c);
                }
                prevSlash = true;
            } else {
                sb.append(c);
                prevSlash = false;
            }
        }
        return sb.toString();
    }

    private static String resolveClientIp(HttpServletRequest request) {
        String remoteAddr = request.getRemoteAddr();
        if (isTrustedProxyOrLocalAddress(remoteAddr)) {
            String xff = request.getHeader("X-Forwarded-For");
            if (xff != null && !xff.isBlank()) {
                String[] hops = xff.split(",");
                String rightmostHop = null;
                for (int i = hops.length - 1; i >= 0; i--) {
                    String hop = hops[i].trim();
                    if (hop.isEmpty()) {
                        continue;
                    }
                    if (rightmostHop == null) {
                        rightmostHop = hop;
                    }
                    if (!isTrustedProxyOrLocalAddress(hop)) {
                        return hop;
                    }
                }
                if (rightmostHop != null) {
                    return rightmostHop;
                }
            }
            String realIp = request.getHeader("X-Real-IP");
            if (realIp != null && !realIp.isBlank()) {
                return realIp.trim();
            }
        }
        return (remoteAddr == null || remoteAddr.isBlank()) ? "unknown" : remoteAddr.trim();
    }

    private static boolean isTrustedProxyOrLocalAddress(String ip) {
        if (ip == null || ip.isBlank()) {
            return true;
        }
        String trimmed = ip.trim();
        if ("127.0.0.1".equals(trimmed)
                || trimmed.startsWith("127.")
                || "::1".equals(trimmed)
                || "0:0:0:0:0:0:0:1".equals(trimmed)
                || trimmed.startsWith("10.")
                || trimmed.startsWith("192.168.")) {
            return true;
        }
        if (trimmed.startsWith("172.")) {
            int secondDot = trimmed.indexOf('.', 4);
            if (secondDot > 4) {
                try {
                    int secondOctet = Integer.parseInt(trimmed.substring(4, secondDot));
                    return secondOctet >= 16 && secondOctet <= 31;
                } catch (NumberFormatException ignored) {
                    return false;
                }
            }
        }
        return false;
    }

    private void pruneExpiredWindows(long now) {
        for (Map.Entry<String, IpWindowCounter> entry : counters.entrySet()) {
            if (entry.getValue().isExpired(now, windowMillis)) {
                counters.remove(entry.getKey(), entry.getValue());
            }
        }
    }

    static String escapeJson(String input) {
        if (input == null) {
            return "";
        }
        StringBuilder sb = new StringBuilder(input.length() + 8);
        for (int i = 0; i < input.length(); i++) {
            char c = input.charAt(i);
            switch (c) {
                case '"' -> sb.append("\\\"");
                case '\\' -> sb.append("\\\\");
                case '<' -> sb.append("\\u003c");
                case '>' -> sb.append("\\u003e");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case '\t' -> sb.append("\\t");
                default -> {
                    if (c >= 0x20 && c != 0x7F) {
                        sb.append(c);
                    }
                }
            }
        }
        return sb.toString();
    }

    private record RateDecision(boolean allowed, int currentCount, long resetAtMillis) {
    }

    private static final class IpWindowCounter {
        private long windowStartMillis;
        private int count;

        IpWindowCounter(long now) {
            this.windowStartMillis = now;
            this.count = 0;
        }

        synchronized RateDecision recordAndCheck(long now, int limit, long windowMillis) {
            if (now - windowStartMillis >= windowMillis) {
                windowStartMillis = now;
                count = 0;
            }
            count++;
            return new RateDecision(count <= limit, count, windowStartMillis + windowMillis);
        }

        synchronized boolean isExpired(long now, long windowMillis) {
            return now - windowStartMillis >= windowMillis;
        }
    }
}
