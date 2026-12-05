package com.mircroservice.payment_service.api.controllers;

import java.net.URI;
import java.util.Map;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.util.MultiValueMap;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriComponentsBuilder;

import com.mircroservice.payment_service.api.PaymentRoute;
import com.mircroservice.payment_service.infrastructure.config.VnpayProperties;
import com.mircroservice.payment_service.application.use_cases.ProcessPayment;
import com.mircroservice.payment_service.application.use_cases.ProcessPayment.VnpayIpnResult;
import com.mircroservice.payment_service.application.use_cases.ProcessPayment.PaymentReturnStatus;

@RestController
@RequestMapping(PaymentRoute.PAYMENTS)
public class VnpayController {
    private static final Logger log = LoggerFactory.getLogger(VnpayController.class);

    private final ProcessPayment paymentService;
    private final VnpayProperties properties;

    public VnpayController(ProcessPayment paymentService, VnpayProperties properties) {
        this.paymentService = paymentService;
        this.properties = properties;
    }

    @GetMapping(PaymentRoute.VNPAY_IPN)
    public Map<String, String> ipn(@RequestParam MultiValueMap<String, String> query) {
        Map<String, String> parameters = query.toSingleValueMap();
        log.info("Received VNPay IPN callback at /{}{} (transaction reference present: {})",
                PaymentRoute.PAYMENTS, PaymentRoute.VNPAY_IPN, parameters.containsKey("vnp_TxnRef"));
        VnpayIpnResult result = paymentService.processIpn(parameters);
        if ("00".equals(result.responseCode()) || "02".equals(result.responseCode())) {
            log.info("VNPay IPN callback processed with response code {}", result.responseCode());
        } else {
            log.warn("VNPay IPN callback rejected with response code {}: {}",
                    result.responseCode(), result.message());
        }
        return Map.of("RspCode", result.responseCode(), "Message", result.message());
    }

    @GetMapping(PaymentRoute.VNPAY_RETURN)
    public ResponseEntity<Void> paymentReturn(@RequestParam MultiValueMap<String, String> query) {
        Map<String, String> parameters = query.toSingleValueMap();
        log.info("Received VNPay browser return at /{}{} (transaction reference present: {})",
                PaymentRoute.PAYMENTS, PaymentRoute.VNPAY_RETURN, parameters.containsKey("vnp_TxnRef"));
        VnpayIpnResult ipnResult = paymentService.processIpn(parameters);
        PaymentReturnStatus result = paymentService.getReturnStatus(parameters);
        if ("processing".equals(result.status())
                && !"00".equals(ipnResult.responseCode())
                && !"02".equals(ipnResult.responseCode())) {
            result = new PaymentReturnStatus(result.tripId(), "invalid_response");
        }
        if (properties.getWebReturnUrl() == null || properties.getWebReturnUrl().isBlank()) {
            log.error("VNPay browser return cannot redirect because the web return URL is not configured");
            throw new ResponseStatusException(HttpStatus.INTERNAL_SERVER_ERROR, "Web return URL is not configured");
        }
        log.info("VNPay browser return handled with payment status {} and IPN response code {}",
                result.status(), ipnResult.responseCode());
        String redirectUrl = UriComponentsBuilder.fromUriString(properties.getWebReturnUrl())
                .queryParam("status", result.status())
                .queryParamIfPresent("tripId", java.util.Optional.ofNullable(result.tripId()))
                .queryParam("attemptId", parameters.getOrDefault("vnp_TxnRef", ""))
                .build()
                .encode()
                .toUriString();
        return ResponseEntity.status(HttpStatus.FOUND).location(URI.create(redirectUrl)).build();
    }
}
