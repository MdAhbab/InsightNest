package com.insightnest.user.dto;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.insightnest.profile.dto.FacultyProfileRequest;
import com.insightnest.profile.dto.LearnerProfileRequest;

@JsonIgnoreProperties(ignoreUnknown = true)
public class UpdateAccountSettingsRequest {
    private String fullName;
    private ScholarlyProfilePatch scholarlyProfile;
    private LearnerProfileRequest learnerProfile;
    private FacultyProfileRequest facultyProfile;
    private UserPreferencesPatch preferences;

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public ScholarlyProfilePatch getScholarlyProfile() {
        return scholarlyProfile;
    }

    public void setScholarlyProfile(ScholarlyProfilePatch scholarlyProfile) {
        this.scholarlyProfile = scholarlyProfile;
    }

    public LearnerProfileRequest getLearnerProfile() {
        return learnerProfile;
    }

    public void setLearnerProfile(LearnerProfileRequest learnerProfile) {
        this.learnerProfile = learnerProfile;
    }

    public FacultyProfileRequest getFacultyProfile() {
        return facultyProfile;
    }

    public void setFacultyProfile(FacultyProfileRequest facultyProfile) {
        this.facultyProfile = facultyProfile;
    }

    public UserPreferencesPatch getPreferences() {
        return preferences;
    }

    public void setPreferences(UserPreferencesPatch preferences) {
        this.preferences = preferences;
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class ScholarlyProfilePatch {
        private String academicTitle;
        private String institution;
        private String department;
        private String orcidId;
        private String googleScholarUrl;
        private String githubUrl;
        private String websiteUrl;
        private String linkedInUrl;
        private Boolean acceptingStudents;
        private String intakeNote;
        private String officeHours;
        @JsonProperty("hIndex")
        private Integer hIndex;
        private Integer citationsCount;
        private String funderOrganization;
        private String funderFocusAreas;
        private String funderTicketRange;
        private String bio;

        public String getAcademicTitle() { return academicTitle; }
        public void setAcademicTitle(String academicTitle) { this.academicTitle = academicTitle; }
        public String getInstitution() { return institution; }
        public void setInstitution(String institution) { this.institution = institution; }
        public String getDepartment() { return department; }
        public void setDepartment(String department) { this.department = department; }
        public String getOrcidId() { return orcidId; }
        public void setOrcidId(String orcidId) { this.orcidId = orcidId; }
        public String getGoogleScholarUrl() { return googleScholarUrl; }
        public void setGoogleScholarUrl(String googleScholarUrl) { this.googleScholarUrl = googleScholarUrl; }
        public String getGithubUrl() { return githubUrl; }
        public void setGithubUrl(String githubUrl) { this.githubUrl = githubUrl; }
        public String getWebsiteUrl() { return websiteUrl; }
        public void setWebsiteUrl(String websiteUrl) { this.websiteUrl = websiteUrl; }
        public String getLinkedInUrl() { return linkedInUrl; }
        public void setLinkedInUrl(String linkedInUrl) { this.linkedInUrl = linkedInUrl; }
        public Boolean getAcceptingStudents() { return acceptingStudents; }
        public void setAcceptingStudents(Boolean acceptingStudents) { this.acceptingStudents = acceptingStudents; }
        public String getIntakeNote() { return intakeNote; }
        public void setIntakeNote(String intakeNote) { this.intakeNote = intakeNote; }
        public String getOfficeHours() { return officeHours; }
        public void setOfficeHours(String officeHours) { this.officeHours = officeHours; }
        @JsonProperty("hIndex")
        public Integer getHIndex() { return hIndex; }
        @JsonProperty("hIndex")
        public void setHIndex(Integer hIndex) { this.hIndex = hIndex; }
        public Integer getCitationsCount() { return citationsCount; }
        public void setCitationsCount(Integer citationsCount) { this.citationsCount = citationsCount; }
        public String getFunderOrganization() { return funderOrganization; }
        public void setFunderOrganization(String funderOrganization) { this.funderOrganization = funderOrganization; }
        public String getFunderFocusAreas() { return funderFocusAreas; }
        public void setFunderFocusAreas(String funderFocusAreas) { this.funderFocusAreas = funderFocusAreas; }
        public String getFunderTicketRange() { return funderTicketRange; }
        public void setFunderTicketRange(String funderTicketRange) { this.funderTicketRange = funderTicketRange; }
        public String getBio() { return bio; }
        public void setBio(String bio) { this.bio = bio; }
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public static class UserPreferencesPatch {
        private Boolean inAppNotifications;
        private Boolean sentinelEnabled;
        private Integer sentinelHorizonDays;
        private String digestCadence;
        private Boolean notifyDirectMessages;
        private Boolean notifyApplicationUpdates;
        private Boolean notifyCommunityActivity;
        private String profileVisibility;
        private Boolean showInCommunityDirectory;
        private String allowDirectMessages;
        private Boolean autoFillApplications;
        private String defaultStatementTemplate;
        private String counsellorStyle;
        private Boolean defaultAnonymousPledge;

        public Boolean getInAppNotifications() { return inAppNotifications; }
        public void setInAppNotifications(Boolean inAppNotifications) { this.inAppNotifications = inAppNotifications; }
        public Boolean getSentinelEnabled() { return sentinelEnabled; }
        public void setSentinelEnabled(Boolean sentinelEnabled) { this.sentinelEnabled = sentinelEnabled; }
        public Integer getSentinelHorizonDays() { return sentinelHorizonDays; }
        public void setSentinelHorizonDays(Integer sentinelHorizonDays) { this.sentinelHorizonDays = sentinelHorizonDays; }
        public String getDigestCadence() { return digestCadence; }
        public void setDigestCadence(String digestCadence) { this.digestCadence = digestCadence; }
        public Boolean getNotifyDirectMessages() { return notifyDirectMessages; }
        public void setNotifyDirectMessages(Boolean notifyDirectMessages) { this.notifyDirectMessages = notifyDirectMessages; }
        public Boolean getNotifyApplicationUpdates() { return notifyApplicationUpdates; }
        public void setNotifyApplicationUpdates(Boolean notifyApplicationUpdates) { this.notifyApplicationUpdates = notifyApplicationUpdates; }
        public Boolean getNotifyCommunityActivity() { return notifyCommunityActivity; }
        public void setNotifyCommunityActivity(Boolean notifyCommunityActivity) { this.notifyCommunityActivity = notifyCommunityActivity; }
        public String getProfileVisibility() { return profileVisibility; }
        public void setProfileVisibility(String profileVisibility) { this.profileVisibility = profileVisibility; }
        public Boolean getShowInCommunityDirectory() { return showInCommunityDirectory; }
        public void setShowInCommunityDirectory(Boolean showInCommunityDirectory) { this.showInCommunityDirectory = showInCommunityDirectory; }
        public String getAllowDirectMessages() { return allowDirectMessages; }
        public void setAllowDirectMessages(String allowDirectMessages) { this.allowDirectMessages = allowDirectMessages; }
        public Boolean getAutoFillApplications() { return autoFillApplications; }
        public void setAutoFillApplications(Boolean autoFillApplications) { this.autoFillApplications = autoFillApplications; }
        public String getDefaultStatementTemplate() { return defaultStatementTemplate; }
        public void setDefaultStatementTemplate(String defaultStatementTemplate) { this.defaultStatementTemplate = defaultStatementTemplate; }
        public String getCounsellorStyle() { return counsellorStyle; }
        public void setCounsellorStyle(String counsellorStyle) { this.counsellorStyle = counsellorStyle; }
        public Boolean getDefaultAnonymousPledge() { return defaultAnonymousPledge; }
        public void setDefaultAnonymousPledge(Boolean defaultAnonymousPledge) { this.defaultAnonymousPledge = defaultAnonymousPledge; }
    }
}
