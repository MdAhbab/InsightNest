package com.insightnest.forum;

import com.insightnest.common.BaseEntity;
import com.insightnest.exception.ApiException;
import com.insightnest.forum.dto.ThreadRequest;
import com.insightnest.forum.dto.ThreadResponse;
import com.insightnest.forum.dto.UpvoteResponse;
import com.insightnest.user.Role;
import com.insightnest.user.User;
import com.insightnest.user.UserService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;

import java.lang.reflect.Field;
import java.time.Instant;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class ForumQaServiceTest {
    @Mock
    private ForumThreadRepository threadRepository;
    @Mock
    private ForumCommentRepository commentRepository;
    @Mock
    private ForumThreadUpvoteRepository upvoteRepository;
    @Mock
    private UserService userService;

    @InjectMocks
    private ForumQaService forumQaService;

    private static <T extends BaseEntity> T withId(T entity, Long id) {
        try {
            Field idField = BaseEntity.class.getDeclaredField("id");
            idField.setAccessible(true);
            idField.set(entity, id);
            return entity;
        } catch (ReflectiveOperationException e) {
            throw new IllegalStateException(e);
        }
    }

    private User user(Long id, String name, Role role) {
        User u = withId(new User(), id);
        u.setFullName(name);
        u.setEmail(name.toLowerCase().replace(" ", ".") + "@insightnest.com");
        u.setRoles(Set.of(role));
        return u;
    }

    private ForumThread thread(Long id, User author) {
        ForumThread t = withId(new ForumThread(), id);
        t.setTitle("How to design an ablation study for climate sensors?");
        t.setBody("Looking for methodology guidance.");
        t.setCategory("Research");
        t.setTags("Machine Learning, Climate");
        t.setAuthor(author);
        return t;
    }

    private ForumComment comment(Long id, ForumThread thread, User author) {
        ForumComment c = withId(new ForumComment(), id);
        c.setThread(thread);
        c.setAuthor(author);
        c.setBody("Hold out one feature group at a time and report confidence intervals.");
        return c;
    }

    @Test
    void toggleUpvoteAddsUpvoteWhenAbsent() {
        User voter = user(10L, "Nusrat Jahan", Role.LEARNER);
        ForumThread t = thread(1L, voter);
        t.setUpvoteCount(2);

        when(userService.getCurrentUser()).thenReturn(voter);
        when(threadRepository.findById(1L)).thenReturn(Optional.of(t));
        when(upvoteRepository.findByThreadIdAndUserId(1L, 10L)).thenReturn(Optional.empty());
        when(threadRepository.save(any(ForumThread.class))).thenAnswer(inv -> inv.getArgument(0));

        UpvoteResponse res = forumQaService.toggleUpvote(1L);

        assertTrue(res.upvoted());
        assertEquals(3, res.upvoteCount());
        verify(upvoteRepository).save(any(ForumThreadUpvote.class));
        verify(threadRepository).save(t);
    }

    @Test
    void toggleUpvoteRemovesUpvoteWhenAlreadyUpvoted() {
        User voter = user(10L, "Nusrat Jahan", Role.LEARNER);
        ForumThread t = thread(1L, voter);
        t.setUpvoteCount(1);
        ForumThreadUpvote existing = withId(new ForumThreadUpvote(t, voter), 55L);

        when(userService.getCurrentUser()).thenReturn(voter);
        when(threadRepository.findById(1L)).thenReturn(Optional.of(t));
        when(upvoteRepository.findByThreadIdAndUserId(1L, 10L)).thenReturn(Optional.of(existing));
        when(threadRepository.save(any(ForumThread.class))).thenAnswer(inv -> inv.getArgument(0));

        UpvoteResponse res = forumQaService.toggleUpvote(1L);

        assertFalse(res.upvoted());
        assertEquals(0, res.upvoteCount());
        verify(upvoteRepository).delete(existing);
        verify(threadRepository).save(t);
    }

    @Test
    void toggleUpvoteThrowsNotFoundWhenThreadMissing() {
        User voter = user(10L, "Nusrat Jahan", Role.LEARNER);
        when(userService.getCurrentUser()).thenReturn(voter);
        when(threadRepository.findById(999L)).thenReturn(Optional.empty());

        ApiException ex = assertThrows(ApiException.class, () -> forumQaService.toggleUpvote(999L));
        assertEquals(HttpStatus.NOT_FOUND, ex.getStatus());
    }

    @Test
    void toggleAcceptedAnswerAllowsThreadAuthorAndTogglesOffOnSecondCall() {
        User author = user(10L, "Nusrat Jahan", Role.LEARNER);
        User replier = user(20L, "Dr. Farhan", Role.FACULTY);
        ForumThread t = thread(1L, author);
        ForumComment c = comment(42L, t, replier);

        when(userService.getCurrentUser()).thenReturn(author);
        when(threadRepository.findById(1L)).thenReturn(Optional.of(t));
        when(commentRepository.findById(42L)).thenReturn(Optional.of(c));
        when(threadRepository.save(any(ForumThread.class))).thenAnswer(inv -> inv.getArgument(0));
        when(commentRepository.countByThreadId(1L)).thenReturn(1L);
        when(commentRepository.findLastReplyAt(1L)).thenReturn(Instant.now());
        when(upvoteRepository.existsByThreadIdAndUserId(1L, 10L)).thenReturn(false);

        ThreadResponse accepted = forumQaService.toggleAcceptedAnswer(1L, 42L);
        assertEquals(42L, accepted.acceptedCommentId());

        ThreadResponse unaccepted = forumQaService.toggleAcceptedAnswer(1L, 42L);
        assertNull(unaccepted.acceptedCommentId());
    }

    @Test
    void toggleAcceptedAnswerAllowsFacultyAndAdminNonAuthors() {
        User author = user(10L, "Nusrat Jahan", Role.LEARNER);
        User faculty = user(20L, "Dr. Farhan", Role.FACULTY);
        User admin = user(1L, "Admin", Role.ADMIN);
        ForumThread t = thread(1L, author);
        ForumComment c = comment(42L, t, faculty);

        when(threadRepository.findById(1L)).thenReturn(Optional.of(t));
        when(commentRepository.findById(42L)).thenReturn(Optional.of(c));
        when(threadRepository.save(any(ForumThread.class))).thenAnswer(inv -> inv.getArgument(0));
        when(commentRepository.countByThreadId(1L)).thenReturn(1L);
        when(commentRepository.findLastReplyAt(1L)).thenReturn(Instant.now());
        when(upvoteRepository.existsByThreadIdAndUserId(1L, 20L)).thenReturn(true);
        when(upvoteRepository.existsByThreadIdAndUserId(1L, 1L)).thenReturn(false);

        when(userService.getCurrentUser()).thenReturn(faculty);
        ThreadResponse byFaculty = forumQaService.toggleAcceptedAnswer(1L, 42L);
        assertEquals(42L, byFaculty.acceptedCommentId());
        assertTrue(byFaculty.upvotedByMe());

        when(userService.getCurrentUser()).thenReturn(admin);
        ThreadResponse byAdmin = forumQaService.toggleAcceptedAnswer(1L, 42L);
        assertNull(byAdmin.acceptedCommentId());
    }

    @Test
    void toggleAcceptedAnswerRejectsUnauthorizedLearnerOrFunder() {
        User author = user(10L, "Nusrat Jahan", Role.LEARNER);
        User otherLearner = user(11L, "Rafiul Islam", Role.LEARNER);
        User funder = user(30L, "Dr. Arif Chowdhury", Role.FUNDER);
        ForumThread t = thread(1L, author);

        when(threadRepository.findById(1L)).thenReturn(Optional.of(t));

        when(userService.getCurrentUser()).thenReturn(otherLearner);
        ApiException learnerEx = assertThrows(ApiException.class,
                () -> forumQaService.toggleAcceptedAnswer(1L, 42L));
        assertEquals(HttpStatus.FORBIDDEN, learnerEx.getStatus());

        when(userService.getCurrentUser()).thenReturn(funder);
        ApiException funderEx = assertThrows(ApiException.class,
                () -> forumQaService.toggleAcceptedAnswer(1L, 42L));
        assertEquals(HttpStatus.FORBIDDEN, funderEx.getStatus());

        verify(threadRepository, never()).save(any());
    }

    @Test
    void toggleAcceptedAnswerRejectsCommentBelongingToAnotherThread() {
        User author = user(10L, "Nusrat Jahan", Role.LEARNER);
        ForumThread thread1 = thread(1L, author);
        ForumThread thread2 = thread(2L, author);
        ForumComment foreignComment = comment(77L, thread2, author);

        when(userService.getCurrentUser()).thenReturn(author);
        when(threadRepository.findById(1L)).thenReturn(Optional.of(thread1));
        when(commentRepository.findById(77L)).thenReturn(Optional.of(foreignComment));

        ApiException ex = assertThrows(ApiException.class,
                () -> forumQaService.toggleAcceptedAnswer(1L, 77L));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatus());
        verify(threadRepository, never()).save(any());
    }

    @Test
    void createThreadNormalizesTagsAndDefaultsUpvoteCount() {
        User author = user(10L, "Nusrat Jahan", Role.LEARNER);
        ThreadRequest req = new ThreadRequest();
        req.setTitle("  Reproducible Benchmarks  ");
        req.setBody("  How should seeds be documented? ");
        req.setCategory(" Methodology ");
        req.setTags(" #ML , climate , ml , , Reproducibility ");

        when(userService.getCurrentUser()).thenReturn(author);
        when(threadRepository.save(any(ForumThread.class))).thenAnswer(inv -> withId(inv.getArgument(0), 5L));

        ThreadResponse res = forumQaService.createThread(req);

        assertEquals(5L, res.id());
        assertEquals("Reproducible Benchmarks", res.title());
        assertEquals("ML, climate, Reproducibility", res.tags());
        assertEquals(0, res.upvoteCount());
        assertNull(res.acceptedCommentId());
        assertFalse(res.upvotedByMe());
    }

    @Test
    void getThreadReflectsUpvotedByMeForSignedInUserAndAnonymous() {
        User author = user(10L, "Nusrat Jahan", Role.LEARNER);
        ForumThread t = thread(1L, author);
        t.setUpvoteCount(4);

        when(threadRepository.findById(1L)).thenReturn(Optional.of(t));
        when(commentRepository.countByThreadId(1L)).thenReturn(2L);
        when(commentRepository.findLastReplyAt(1L)).thenReturn(null);

        when(userService.findCurrentUser()).thenReturn(Optional.of(author));
        when(upvoteRepository.existsByThreadIdAndUserId(1L, 10L)).thenReturn(true);
        ThreadResponse signedInRes = forumQaService.getThread(1L);
        assertTrue(signedInRes.upvotedByMe());
        assertEquals(4, signedInRes.upvoteCount());

        when(userService.findCurrentUser()).thenReturn(Optional.empty());
        ThreadResponse anonRes = forumQaService.getThread(1L);
        assertFalse(anonRes.upvotedByMe());
    }
}
