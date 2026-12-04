package com.insightnest.subscription.dto;

import com.insightnest.subscription.BillingCycle;

public class ActivateSubscriptionRequest {

    private BillingCycle billingCycle;

    public ActivateSubscriptionRequest() {
    }

    public ActivateSubscriptionRequest(BillingCycle billingCycle) {
        this.billingCycle = billingCycle;
    }

    public BillingCycle getBillingCycle() {
        return billingCycle;
    }

    public void setBillingCycle(BillingCycle billingCycle) {
        this.billingCycle = billingCycle;
    }
}
