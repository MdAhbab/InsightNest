package com.insightnest.subscription;

import com.insightnest.common.BaseEntity;
import com.insightnest.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

import java.time.Instant;

@Entity
@Table(name = "user_subscriptions")
public class UserSubscription extends BaseEntity {

    @OneToOne(optional = false)
    @JoinColumn(name = "user_id", unique = true, nullable = false)
    private User user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private SubscriptionPlan plan = SubscriptionPlan.FREE_SCHOLAR;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    private BillingCycle billingCycle = BillingCycle.MONTHLY;

    private boolean active = true;

    private int aiCreditsUsed = 0;

    @Column(length = 16)
    private String usageMonthKey;

    private Instant activatedAt;

    private Instant renewsAt;

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
    }

    public SubscriptionPlan getPlan() {
        return plan;
    }

    public void setPlan(SubscriptionPlan plan) {
        this.plan = plan;
    }

    public BillingCycle getBillingCycle() {
        return billingCycle;
    }

    public void setBillingCycle(BillingCycle billingCycle) {
        this.billingCycle = billingCycle;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public int getAiCreditsUsed() {
        return aiCreditsUsed;
    }

    public void setAiCreditsUsed(int aiCreditsUsed) {
        this.aiCreditsUsed = aiCreditsUsed;
    }

    public String getUsageMonthKey() {
        return usageMonthKey;
    }

    public void setUsageMonthKey(String usageMonthKey) {
        this.usageMonthKey = usageMonthKey;
    }

    public Instant getActivatedAt() {
        return activatedAt;
    }

    public void setActivatedAt(Instant activatedAt) {
        this.activatedAt = activatedAt;
    }

    public Instant getRenewsAt() {
        return renewsAt;
    }

    public void setRenewsAt(Instant renewsAt) {
        this.renewsAt = renewsAt;
    }
}
