package com.gateway.api_gateway;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.net.InetSocketAddress;

import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.cloud.gateway.route.RouteLocator;
import org.springframework.cloud.gateway.route.builder.RouteLocatorBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpHeaders;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.reactive.server.WebTestClient;

@SpringBootTest(
	webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
	properties = "jwt.secret-base64=MDEyMzQ1Njc4OWFiY2RlZjAxMjM0NTY3ODlhYmNkZWY="
)
@Import(ApiGatewayApplicationTests.CorsTestRouteConfiguration.class)
class ApiGatewayApplicationTests {
	private static final HttpServer upstream = startUpstream();

	@Autowired
	private RouteLocator routeLocator;

	@Value("${local.server.port}")
	private int port;

	@DynamicPropertySource
	static void corsTestProperties(DynamicPropertyRegistry registry) {
		registry.add("cors-test.upstream-uri", () -> "http://127.0.0.1:" + upstream.getAddress().getPort());
	}

	@AfterAll
	static void stopUpstream() {
		upstream.stop(0);
	}

	@Test
	void contextLoads() {
	}

	@Test
	void configuresRoutesForAllServiceApis() {
		var routeIds = routeLocator.getRoutes()
			.map(route -> route.getId())
			.collectList()
			.block();

		assertThat(routeIds).contains(
			"matching-service",
			"matching-service-api",
			"matching-auth",
			"matching-users",
			"matching-drivers",
			"matching-active-drivers",
			"trip-service",
			"payment-service"
		);
	}

	@Test
	void includesCorsHeadersOnSecurityRejections() {
		var origin = "https://swift-ride-driver.vercel.app";
		var client = WebTestClient.bindToServer()
			.baseUrl("http://localhost:" + port)
			.build();

		client.options()
			.uri("/trips/me/offers/wait")
			.header(HttpHeaders.ORIGIN, origin)
			.header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "GET")
			.exchange()
			.expectStatus().isOk()
			.expectHeader().valueEquals(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, origin);

		client.get()
			.uri("/trips/me/offers/wait")
			.header(HttpHeaders.ORIGIN, origin)
			.exchange()
			.expectStatus().isUnauthorized()
			.expectHeader().valueEquals(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, origin);
	}

	@Test
	void includesCorsHeadersOnSuccessfulProxiedResponses() {
		var origin = "https://swift-ride-driver.vercel.app";

		WebTestClient.bindToServer()
			.baseUrl("http://localhost:" + port)
			.build()
			.get()
			.uri("/payments/vnpay/cors-test")
			.header(HttpHeaders.ORIGIN, origin)
			.exchange()
			.expectStatus().isOk()
			.expectHeader().valueEquals(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, origin);
	}

	private static HttpServer startUpstream() {
		try {
			var server = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
			server.createContext("/", exchange -> {
				var response = "ok".getBytes(UTF_8);
				exchange.sendResponseHeaders(200, response.length);
				try (var body = exchange.getResponseBody()) {
					body.write(response);
				}
			});
			server.start();
			return server;
		} catch (IOException failure) {
			throw new ExceptionInInitializerError(failure);
		}
	}

	@TestConfiguration(proxyBeanMethods = false)
	static class CorsTestRouteConfiguration {
		@Bean
		RouteLocator corsTestRouteLocator(
			RouteLocatorBuilder builder,
			@Value("${cors-test.upstream-uri}") String upstreamUri
		) {
			return builder.routes()
				.route("cors-test-upstream", route -> route
					.order(-1)
					.path("/payments/vnpay/cors-test")
					.uri(upstreamUri))
				.build();
		}
	}

}
