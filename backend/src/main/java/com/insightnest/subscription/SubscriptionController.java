package com.insightnest.subscription;

import com.insightnest.subscription.dto.ActivateSubscriptionRequest;
import com.insightnest.subscription.dto.SubscriptionPerksDto;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/subscriptions")
public class SubscriptionController {

    private final SubscriptionService subscriptionService;

    public SubscriptionController(SubscriptionService subscriptionService) {
        this.subscriptionService = subscriptionService;
    }

    @GetMapping("/me")
    public SubscriptionPerksDto getMySubscription() {
        return subscriptionService.getMySubscription();
    }

    @PostMapping("/activate")
    public SubscriptionPerksDto activate(@RequestBody(required = false) ActivateSubscriptionRequest request) {
        return subscriptionService.activate(request);
    }

    @PostMapping("/cancel")
    public SubscriptionPerksDto cancel() {
        return subscriptionService.cancel();
    }
}
