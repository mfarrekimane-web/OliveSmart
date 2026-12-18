package org.olivesmart.detection;

import io.grpc.ManagedChannel;
import io.grpc.ManagedChannelBuilder;
import io.minio.MinioClient;
import org.olivesmart.counting.v1.CountingServiceGrpc;
import org.springframework.amqp.core.Queue;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;

@SpringBootApplication
public class DetectionApplication {
    static final String JOB_QUEUE = "olivesmart.detection.jobs";

    public static void main(String[] args) {
        SpringApplication.run(DetectionApplication.class, args);
    }

    @Bean
    Queue detectionQueue() {
        return new Queue(JOB_QUEUE, true);
    }

    @Bean(destroyMethod = "shutdownNow")
    ManagedChannel workerChannel(@Value("${olivesmart.worker}") String target) {
        return ManagedChannelBuilder.forTarget(target).usePlaintext().build();
    }

    @Bean
    CountingServiceGrpc.CountingServiceBlockingStub countingWorker(ManagedChannel workerChannel) {
        return CountingServiceGrpc.newBlockingStub(workerChannel);
    }

    @Bean
    MinioClient minioClient(
            @Value("${olivesmart.minio.endpoint}") String endpoint,
            @Value("${olivesmart.minio.username}") String username,
            @Value("${olivesmart.minio.password}") String password) {
        return MinioClient.builder().endpoint(endpoint).credentials(username, password).build();
    }
}
