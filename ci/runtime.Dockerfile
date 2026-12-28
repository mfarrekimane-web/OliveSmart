FROM eclipse-temurin:21-jre
WORKDIR /app
ARG JAR
COPY ${JAR}.jar app.jar
USER 10001
ENTRYPOINT ["java", "-jar", "app.jar"]
