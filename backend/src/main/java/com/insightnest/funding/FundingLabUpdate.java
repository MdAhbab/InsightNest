package com.insightnest.funding;

import com.insightnest.common.BaseEntity;
import com.insightnest.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "funding_lab_updates")
public class FundingLabUpdate extends BaseEntity {

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "campaign_id", nullable = false)
    private FundingCampaign campaign;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "author_id", nullable = false)
    private User author;

    @Column(nullable = false)
    private String title;

    @Column(columnDefinition = "TEXT", nullable = false)
    private String whatWeDid;

    @Column(columnDefinition = "TEXT")
    private String findings;

    @Column(length = 500)
    private String spendSummary;

    @Column(length = 500)
    private String nextMilestone;

    public FundingCampaign getCampaign() {
        return campaign;
    }

    public void setCampaign(FundingCampaign campaign) {
        this.campaign = campaign;
    }

    public User getAuthor() {
        return author;
    }

    public void setAuthor(User author) {
        this.author = author;
    }

    public String getTitle() {
        return title;
    }

    public void setTitle(String title) {
        this.title = title;
    }

    public String getWhatWeDid() {
        return whatWeDid;
    }

    public void setWhatWeDid(String whatWeDid) {
        this.whatWeDid = whatWeDid;
    }

    public String getFindings() {
        return findings;
    }

    public void setFindings(String findings) {
        this.findings = findings;
    }

    public String getSpendSummary() {
        return spendSummary;
    }

    public void setSpendSummary(String spendSummary) {
        this.spendSummary = spendSummary;
    }

    public String getNextMilestone() {
        return nextMilestone;
    }

    public void setNextMilestone(String nextMilestone) {
        this.nextMilestone = nextMilestone;
    }
}
