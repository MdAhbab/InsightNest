package com.insightnest.profile;

import com.insightnest.common.BaseEntity;
import com.insightnest.user.User;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.OneToOne;
import jakarta.persistence.Table;

@Entity
@Table(name = "user_profiles")
public class UserProfile extends BaseEntity {

    @OneToOne(optional = false)
    @JoinColumn(name = "user_id", unique = true, nullable = false)
    private User user;

    @Column(length = 120)
    private String academicTitle;

    @Column(length = 255)
    private String institution;

    @Column(length = 255)
    private String department;

    @Column(length = 40)
    private String orcidId;

    @Column(length = 500)
    private String googleScholarUrl;

    @Column(length = 500)
    private String githubUrl;

    @Column(length = 500)
    private String websiteUrl;

    @Column(length = 500)
    private String linkedInUrl;

    private boolean acceptingStudents = false;

    @Column(length = 500)
    private String intakeNote;

    @Column(length = 255)
    private String officeHours;

    private Integer hIndex;

    private Integer citationsCount;

    @Column(length = 255)
    private String funderOrganization;

    @Column(columnDefinition = "TEXT")
    private String funderFocusAreas;

    @Column(length = 120)
    private String funderTicketRange;

    @Column(columnDefinition = "TEXT")
    private String bio;

    @Column(columnDefinition = "TEXT")
    private String preferencesJson;

    public User getUser() {
        return user;
    }

    public void setUser(User user) {
        this.user = user;
    }

    public String getAcademicTitle() {
        return academicTitle;
    }

    public void setAcademicTitle(String academicTitle) {
        this.academicTitle = academicTitle;
    }

    public String getInstitution() {
        return institution;
    }

    public void setInstitution(String institution) {
        this.institution = institution;
    }

    public String getDepartment() {
        return department;
    }

    public void setDepartment(String department) {
        this.department = department;
    }

    public String getOrcidId() {
        return orcidId;
    }

    public void setOrcidId(String orcidId) {
        this.orcidId = orcidId;
    }

    public String getGoogleScholarUrl() {
        return googleScholarUrl;
    }

    public void setGoogleScholarUrl(String googleScholarUrl) {
        this.googleScholarUrl = googleScholarUrl;
    }

    public String getGithubUrl() {
        return githubUrl;
    }

    public void setGithubUrl(String githubUrl) {
        this.githubUrl = githubUrl;
    }

    public String getWebsiteUrl() {
        return websiteUrl;
    }

    public void setWebsiteUrl(String websiteUrl) {
        this.websiteUrl = websiteUrl;
    }

    public String getLinkedInUrl() {
        return linkedInUrl;
    }

    public void setLinkedInUrl(String linkedInUrl) {
        this.linkedInUrl = linkedInUrl;
    }

    public boolean isAcceptingStudents() {
        return acceptingStudents;
    }

    public void setAcceptingStudents(boolean acceptingStudents) {
        this.acceptingStudents = acceptingStudents;
    }

    public String getIntakeNote() {
        return intakeNote;
    }

    public void setIntakeNote(String intakeNote) {
        this.intakeNote = intakeNote;
    }

    public String getOfficeHours() {
        return officeHours;
    }

    public void setOfficeHours(String officeHours) {
        this.officeHours = officeHours;
    }

    public Integer getHIndex() {
        return hIndex;
    }

    public void setHIndex(Integer hIndex) {
        this.hIndex = hIndex;
    }

    public Integer getCitationsCount() {
        return citationsCount;
    }

    public void setCitationsCount(Integer citationsCount) {
        this.citationsCount = citationsCount;
    }

    public String getFunderOrganization() {
        return funderOrganization;
    }

    public void setFunderOrganization(String funderOrganization) {
        this.funderOrganization = funderOrganization;
    }

    public String getFunderFocusAreas() {
        return funderFocusAreas;
    }

    public void setFunderFocusAreas(String funderFocusAreas) {
        this.funderFocusAreas = funderFocusAreas;
    }

    public String getFunderTicketRange() {
        return funderTicketRange;
    }

    public void setFunderTicketRange(String funderTicketRange) {
        this.funderTicketRange = funderTicketRange;
    }

    public String getBio() {
        return bio;
    }

    public void setBio(String bio) {
        this.bio = bio;
    }

    public String getPreferencesJson() {
        return preferencesJson;
    }

    public void setPreferencesJson(String preferencesJson) {
        this.preferencesJson = preferencesJson;
    }
}
