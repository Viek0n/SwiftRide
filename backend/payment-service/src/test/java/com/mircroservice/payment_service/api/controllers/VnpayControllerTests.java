package com.mircroservice.payment_service.api.controllers;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.Mockito.inOrder;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

import java.net.URI;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.util.LinkedMultiValueMap;

import com.mircroservice.payment_service.application.use_cases.ProcessPayment;
import com.mircroservice.payment_service.application.use_cases.ProcessPayment.PaymentReturnStatus;
import com.mircroservice.payment_service.application.use_cases.ProcessPayment.VnpayIpnResult;
import com.mircroservice.payment_service.infrastructure.config.VnpayProperties;

class VnpayControllerTests {
    @Test
    void returnProcessesCallbackBeforeRedirectingToRider() {
        ProcessPayment paymentService = mock(ProcessPayment.class);
        VnpayProperties properties = new VnpayProperties();
        properties.setWebReturnUrl("https://swift-ride-rider.vercel.app/payment-result");
        VnpayController controller = new VnpayController(paymentService, properties);
        var query = new LinkedMultiValueMap<String, String>();
        query.add("vnp_TxnRef", "attempt-1");
        Map<String, String> parameters = Map.of("vnp_TxnRef", "attempt-1");

        when(paymentService.processIpn(parameters))
                .thenReturn(new VnpayIpnResult("00", "Confirm Success"));
        when(paymentService.getReturnStatus(parameters))
                .thenReturn(new PaymentReturnStatus("trip-1", "success"));

        var response = controller.paymentReturn(query);

        InOrder calls = inOrder(paymentService);
        calls.verify(paymentService).processIpn(parameters);
        calls.verify(paymentService).getReturnStatus(parameters);
        assertEquals(URI.create(
                "https://swift-ride-rider.vercel.app/payment-result?status=success&tripId=trip-1&attemptId=attempt-1"),
                response.getHeaders().getLocation());
    }

    @Test
    void unsuccessfulCallbackDoesNotRedirectAsProcessing() {
        ProcessPayment paymentService = mock(ProcessPayment.class);
        VnpayProperties properties = new VnpayProperties();
        properties.setWebReturnUrl("https://swift-ride-rider.vercel.app/payment-result");
        VnpayController controller = new VnpayController(paymentService, properties);
        var query = new LinkedMultiValueMap<String, String>();
        query.add("vnp_TxnRef", "attempt-1");
        Map<String, String> parameters = Map.of("vnp_TxnRef", "attempt-1");

        when(paymentService.processIpn(parameters))
                .thenReturn(new VnpayIpnResult("99", "Transaction reference missing"));
        when(paymentService.getReturnStatus(parameters))
                .thenReturn(new PaymentReturnStatus("trip-1", "processing"));

        var response = controller.paymentReturn(query);

        assertEquals(URI.create(
                "https://swift-ride-rider.vercel.app/payment-result?status=invalid_response&tripId=trip-1&attemptId=attempt-1"),
                response.getHeaders().getLocation());
    }
}
