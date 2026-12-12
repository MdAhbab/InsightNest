package com.insightnest.user;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.sql.Timestamp;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

/**
 * Safely deletes a user (or batch of stale E2E test accounts) across all child tables
 * in foreign-key dependency order.
 */
@Service
public class UserCleanupService {
    private static final Logger log = LoggerFactory.getLogger(UserCleanupService.class);

    private final JdbcTemplate jdbcTemplate;

    public UserCleanupService(JdbcTemplate jdbcTemplate) {
        this.jdbcTemplate = jdbcTemplate;
    }

    @Transactional
    public int purgeTestUsers(int minAgeMinutes) {
        List<Long> ids;
        try {
            if (minAgeMinutes > 0) {
                Timestamp cutoff = Timestamp.from(Instant.now().minus(minAgeMinutes, ChronoUnit.MINUTES));
                ids = jdbcTemplate.queryForList(
                        "SELECT id FROM users WHERE (LOWER(email) LIKE 'e2e.%@insightnest.com' OR full_name LIKE 'E2E %') " +
                                "AND (created_at IS NULL OR created_at < ?)",
                        Long.class,
                        cutoff
                );
            } else {
                ids = jdbcTemplate.queryForList(
                        "SELECT id FROM users WHERE LOWER(email) LIKE 'e2e.%@insightnest.com' OR full_name LIKE 'E2E %'",
                        Long.class
                );
            }
        } catch (Exception ex) {
            log.warn("Could not query E2E test accounts for purge: {}", ex.getMessage());
            return 0;
        }

        int deleted = 0;
        for (Long userId : ids) {
            if (deleteUserCascade(userId)) {
                deleted++;
            }
        }
        if (deleted > 0) {
            log.info("Purged {} E2E test account(s) (minAgeMinutes={})", deleted, minAgeMinutes);
        }
        return deleted;
    }

    @Transactional
    public boolean deleteUserCascade(Long userId) {
        if (userId == null) {
            return false;
        }
        execSafe("UPDATE audit_logs SET actor_id = NULL WHERE actor_id = ?", userId);
        execSafe("DELETE FROM faculty_interview_turns WHERE session_id IN (SELECT id FROM faculty_interview_sessions WHERE candidate_id = ? OR faculty_id = ?)", userId, userId);
        execSafe("DELETE FROM faculty_interview_sessions WHERE candidate_id = ? OR faculty_id = ?", userId, userId);
        execSafe("DELETE FROM faculty_material_reads WHERE reader_id = ? OR material_id IN (SELECT id FROM faculty_materials WHERE faculty_id = ?)", userId, userId);
        execSafe("DELETE FROM faculty_materials WHERE faculty_id = ?", userId);
        execSafe("DELETE FROM conversation_messages WHERE sender_id = ? OR conversation_id IN (SELECT id FROM conversations WHERE initiator_id = ? OR recipient_id = ?)", userId, userId, userId);
        execSafe("DELETE FROM conversations WHERE initiator_id = ? OR recipient_id = ?", userId, userId);
        execSafe("DELETE FROM blog_comments WHERE author_id = ? OR post_id IN (SELECT id FROM blog_posts WHERE author_id = ?)", userId, userId);
        execSafe("DELETE FROM blog_likes WHERE user_id = ? OR post_id IN (SELECT id FROM blog_posts WHERE author_id = ?)", userId, userId);
        execSafe("DELETE FROM blog_posts WHERE author_id = ?", userId);
        execSafe("DELETE FROM user_follows WHERE follower_id = ? OR target_id = ?", userId, userId);
        execSafe("DELETE FROM forum_thread_upvotes WHERE user_id = ? OR thread_id IN (SELECT id FROM forum_threads WHERE author_id = ?)", userId, userId);
        execSafe("UPDATE forum_threads SET accepted_comment_id = NULL WHERE accepted_comment_id IN (SELECT id FROM forum_comments WHERE author_id = ?)", userId);
        execSafe("DELETE FROM forum_comments WHERE author_id = ? OR thread_id IN (SELECT id FROM forum_threads WHERE author_id = ?)", userId, userId);
        execSafe("DELETE FROM forum_threads WHERE author_id = ?", userId);
        execSafe("DELETE FROM funding_lab_updates WHERE author_id = ? OR campaign_id IN (SELECT id FROM funding_campaigns WHERE researcher_id = ?)", userId, userId);
        execSafe("DELETE FROM funding_nda_access WHERE user_id = ? OR campaign_id IN (SELECT id FROM funding_campaigns WHERE researcher_id = ?)", userId, userId);
        execSafe("DELETE FROM funding_pledges WHERE funder_id = ? OR campaign_id IN (SELECT id FROM funding_campaigns WHERE researcher_id = ?)", userId, userId);
        execSafe("DELETE FROM funding_campaigns WHERE researcher_id = ?", userId);
        execSafe("DELETE FROM research_join_requests WHERE requester_id = ? OR project_id IN (SELECT id FROM research_projects WHERE created_by_id = ?)", userId, userId);
        execSafe("UPDATE funding_campaigns SET linked_project_id = NULL WHERE linked_project_id IN (SELECT id FROM research_projects WHERE created_by_id = ?)", userId);
        execSafe("DELETE FROM research_projects WHERE created_by_id = ?", userId);
        execSafe("DELETE FROM webinar_registrations WHERE user_id = ? OR webinar_id IN (SELECT id FROM webinars WHERE host_id = ?)", userId, userId);
        execSafe("DELETE FROM webinars WHERE host_id = ?", userId);
        execSafe("DELETE FROM program_applications WHERE learner_id = ?", userId);
        execSafe("DELETE FROM scholarship_applications WHERE learner_id = ?", userId);
        execSafe("DELETE FROM submission_plans WHERE user_id = ?", userId);
        execSafe("DELETE FROM saved_items WHERE user_id = ?", userId);
        execSafe("DELETE FROM notifications WHERE user_id = ?", userId);
        execSafe("DELETE FROM resources WHERE uploader_id = ?", userId);
        execSafe("DELETE FROM refresh_tokens WHERE user_id = ?", userId);
        execSafe("DELETE FROM user_subscriptions WHERE user_id = ?", userId);
        execSafe("DELETE FROM learner_profiles WHERE user_id = ?", userId);
        execSafe("DELETE FROM faculty_profiles WHERE user_id = ?", userId);
        execSafe("DELETE FROM user_profiles WHERE user_id = ?", userId);
        execSafe("DELETE FROM user_roles WHERE user_id = ?", userId);
        int rows = jdbcTemplate.update("DELETE FROM users WHERE id = ?", userId);
        return rows > 0;
    }

    private void execSafe(String sql, Object... args) {
        try {
            jdbcTemplate.update(sql, args);
        } catch (Exception ex) {
            log.debug("Ignoring child-table cleanup statement [{}]: {}", sql, ex.getMessage());
        }
    }
}
