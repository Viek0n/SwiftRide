package com.mircroservice.trip_service.infrastructure.clients;

import org.springframework.cloud.client.loadbalancer.LoadBalanced;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Primary;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.web.client.RestClient;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

@Configuration
public class MatchingServiceClientConfiguration {

    @Bean
    @LoadBalanced
    RestClient.Builder matchingServiceRestClientBuilder() {
        return RestClient.builder()
            .requestInterceptor((request, body, execution) -> {
                Authentication authentication = SecurityContextHolder.getContext().getAuthentication();
                if (authentication instanceof JwtAuthenticationToken jwtAuthentication) {
                    request.getHeaders().setBearerAuth(jwtAuthentication.getToken().getTokenValue());
                }
                return execution.execute(request, body);
            });
    }

    // For normal HTTP requests, without service discovery
    @Bean
    @Primary
    RestClient.Builder normalRestClientBuilder() {
        return RestClient.builder();
    }
}