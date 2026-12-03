package com.insightnest.contact.dto;

import com.insightnest.contact.ContactStatus;
import jakarta.validation.constraints.NotNull;

public class ContactStatusRequest {
    @NotNull
    private ContactStatus status;

    public ContactStatus getStatus() {
        return status;
    }

    public void setStatus(ContactStatus status) {
        this.status = status;
    }
}
