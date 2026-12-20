package org.olivesmart.inventory;

import io.minio.MinioClient;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class InventoryApplication {
    public static void main(String[] args) {
        SpringApplication.run(InventoryApplication.class, args);
    }

    @Bean
    MinioClient minio(
            @Value("${OLIVESMART_MINIO_ENDPOINT:http://minio:9000}") String endpoint,
            @Value("${OLIVESMART_MINIO_USERNAME:olivesmart}") String username,
            @Value("${OLIVESMART_MINIO_PASSWORD:olivesmart-dev-password}") String password) {
        return MinioClient.builder().endpoint(endpoint).credentials(username, password).build();
    }
}
