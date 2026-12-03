package com.insightnest.forum;

import com.insightnest.common.BaseEntity;
import com.insightnest.user.User;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

@Entity
@Table(
        name = "forum_thread_upvotes",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_forum_thread_upvote_user",
                columnNames = {"thread_id", "user_id"}
        )
)
public class ForumThreadUpvote extends BaseEntity {
    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "thread_id", nullable = false)
    private ForumThread thread;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "user_id", nullable = false)
    private User user;

    public ForumThreadUpvote() {
    }

    public ForumThreadUpvote(ForumThread thread, User user) {
        this.thread = thread;
        this.user = user;
    }

    public ForumThread getThread() {
        return thread;
    }

    public void setThread(ForumThread thread) {
        this.thread = thread;
    }

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
    }
}
