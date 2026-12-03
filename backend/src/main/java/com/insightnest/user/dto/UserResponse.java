package com.insightnest.user.dto;

import com.insightnest.university.University;
import com.insightnest.user.Role;
import com.insightnest.user.User;

import java.time.Instant;
import java.util.Set;

public class UserResponse {
    private Long id;
    private String fullName;
    private String email;
    private Set<Role> roles;
    private boolean enabled;
    private boolean suspended;
    private Instant createdAt;
    private Long representedUniversityId;
    private String representedUniversityName;

    public static UserResponse from(User user) {
        if (user == null) {
            return null;
        }
        UserResponse response = new UserResponse();
        response.setId(user.getId());
        response.setFullName(user.getFullName());
        response.setEmail(user.getEmail());
        response.setRoles(user.getRoles());
        response.setEnabled(user.isEnabled());
        response.setSuspended(user.isSuspended());
        response.setCreatedAt(user.getCreatedAt());
        University repUni = user.getRepresentedUniversity();
        if (repUni != null) {
            response.setRepresentedUniversityId(repUni.getId());
            response.setRepresentedUniversityName(repUni.getName());
        }
        return response;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getFullName() {
        return fullName;
    }

    public void setFullName(String fullName) {
        this.fullName = fullName;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public Set<Role> getRoles() {
        return roles;
    }

    public void setRoles(Set<Role> roles) {
        this.roles = roles;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public boolean isSuspended() {
        return suspended;
    }

    public void setSuspended(boolean suspended) {
        this.suspended = suspended;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(Instant createdAt) {
        this.createdAt = createdAt;
    }

    public Long getRepresentedUniversityId() {
        return representedUniversityId;
    }

    public void setRepresentedUniversityId(Long representedUniversityId) {
        this.representedUniversityId = representedUniversityId;
    }

    public String getRepresentedUniversityName() {
        return representedUniversityName;
    }

    public void setRepresentedUniversityName(String representedUniversityName) {
        this.representedUniversityName = representedUniversityName;
    }
}
